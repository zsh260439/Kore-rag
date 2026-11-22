import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { RunSnapshot } from '@kore/share-type'
import { NARRATIVE_VERSION } from '@kore/share-type'
import { DEFAULT_RETRIEVAL_CONFIG } from '../apps/server/src/modules/retrieval/retrieval.constants.js'
import { RetrievalService } from '../apps/server/src/modules/retrieval/retrieval.service.js'
import type { ChunkRow, KnowledgeSearchQuery } from '../apps/server/src/modules/retrieval/retrieval.types.js'
import { createFixedPlan } from '../apps/server/src/modules/query/fixed-plan.js'
import { rewriteOnce } from '../apps/server/src/modules/query/rewrite.service.js'
import { RagRunExecutor } from '../apps/server/src/modules/runs/rag-run-executor.js'
import type { AnswerGenerator } from '../apps/server/src/modules/runs/rag-run-executor.js'
import { projectProcess } from '../apps/server/src/modules/runs/process-narrative.js'
import type { RunEvent } from '../apps/server/src/modules/runs/run-event-writer.js'

const outputDir = fileURLToPath(new URL('../docs/evidence/smoke/', import.meta.url))

const corpus: ChunkRow[] = [
  {
    chunkId: 'c1',
    documentId: 'd1',
    revisionId: 'r1',
    indexVersionId: 'idx-7',
    knowledgeBaseId: 'kb-1',
    documentName: '冷链药品储运规范.md',
    ext: 'md',
    page: null,
    section: '2.1 温度要求',
    content: '冷链药品运输温度必须保持在 2-8 摄氏度，超温需立即隔离并记录。',
    documentRole: 'spec',
    tags: ['temperature'],
    bm25Score: 0.92,
    vectorDistance: 0.55,
    deletedAt: null
  },
  {
    chunkId: 'c2',
    documentId: 'd1',
    revisionId: 'r1',
    indexVersionId: 'idx-7',
    knowledgeBaseId: 'kb-1',
    documentName: '冷链药品储运规范.md',
    ext: 'md',
    page: null,
    section: '2.2 运输时长',
    content: '运输时长超过 24 小时需复核箱内温度记录并留存。',
    documentRole: 'spec',
    tags: ['duration'],
    bm25Score: 0.44,
    vectorDistance: 0.3,
    deletedAt: null
  },
  {
    chunkId: 'c3',
    documentId: 'd2',
    revisionId: 'r2',
    indexVersionId: 'idx-7',
    knowledgeBaseId: 'kb-1',
    documentName: '冷藏车作业指导.md',
    ext: 'md',
    page: null,
    section: '1 预冷',
    content: '冷藏车装车前必须预冷至规定温度区间，未预冷不得装货。',
    documentRole: null,
    tags: [],
    bm25Score: 0.2,
    vectorDistance: 0.05,
    deletedAt: null
  }
]

const port = {
  async bm25(query: KnowledgeSearchQuery): Promise<ChunkRow[]> {
    return corpus
      .filter((row) => scopeMatch(row, query))
      .sort((left, right) => (right.bm25Score ?? 0) - (left.bm25Score ?? 0))
      .slice(0, query.limit)
  },
  async vector(query: KnowledgeSearchQuery): Promise<ChunkRow[]> {
    return corpus
      .filter((row) => scopeMatch(row, query))
      .sort((left, right) => (left.vectorDistance ?? 1) - (right.vectorDistance ?? 1))
      .slice(0, query.limit)
  }
}

function scopeMatch(row: ChunkRow, query: KnowledgeSearchQuery): boolean {
  return (
    row.deletedAt === null &&
    query.kbIds.includes(row.knowledgeBaseId) &&
    query.indexVersions.includes(row.indexVersionId) &&
    (query.documentIds.length === 0 || query.documentIds.includes(row.documentId))
  )
}

function createGenerator(chunks: string[], afterDelta?: (index: number) => void): AnswerGenerator {
  return {
    async generate(input) {
      let text = ''
      let output = 0

      for (const [index, chunk] of chunks.entries()) {
        if (input.signal.aborted) {
          return {
            text,
            model: 'smoke-llm',
            usage: { input: 120, output, total: null, source: 'provider' },
            ttftMs: 12,
            chunks: output / 5,
            genMs: 40,
            aborted: true
          }
        }
        input.onDelta(chunk)
        text += chunk
        output += 5
        afterDelta?.(index)
      }

      return {
        text,
        model: 'smoke-llm',
        usage: { input: 120, output, total: 120 + output, source: 'provider' },
        ttftMs: 12,
        chunks: chunks.length,
        genMs: 40,
        aborted: false
      }
    }
  }
}

function makeSnapshot(overrides: Partial<RunSnapshot> & { think: boolean }): RunSnapshot {
  return {
    runId: 'run-smoke',
    conversationId: 'conv-smoke',
    clientMessageId: 'msg-smoke',
    mode: 'rag',
    web: false,
    rewrite: false,
    kbIds: ['kb-1'],
    documentIds: [],
    query: '冷链药品运输温度要求',
    attachments: [],
    configVersion: 1,
    indexVersions: ['idx-7'],
    promptVersion: 'prompt-v1',
    ...overrides,
    think: overrides.think,
    narrativeVersion: overrides.think ? NARRATIVE_VERSION : null
  }
}

function createExecutor(generator: AnswerGenerator, tick: () => number) {
  const clock = { nowMs: tick }
  return new RagRunExecutor({
    retrieval: new RetrievalService(port, clock),
    generator,
    planner: (input, rewrittenQuery) => createFixedPlan(input, rewrittenQuery),
    rewrite: rewriteOnce,
    config: DEFAULT_RETRIEVAL_CONFIG,
    now: () => new Date(clock.nowMs()).toISOString(),
    nowMs: () => clock.nowMs()
  })
}

function advanceClock(): () => number {
  let current = Date.parse('2026-11-23T00:00:00.000Z')

  return () => {
    current += 3
    return current
  }
}

async function main(): Promise<void> {
  mkdirSync(outputDir, { recursive: true })
  const summary: string[] = ['# RAG 纵向闭环 smoke 证据', '', `运行时间：${new Date().toISOString()}`, '']

  interface SmokeCase {
    name: string
    think: boolean
    chunks: string[]
    stopAfter?: number
  }

  const cases: SmokeCase[] = [
    { name: 'run-dots', think: false, chunks: ['按规范，冷链药品运输温度应保持在 2-8 摄氏度[1]。', '超温需隔离并记录[2]。'] },
    { name: 'run-template', think: true, chunks: ['按规范，冷链药品运输温度应保持在 2-8 摄氏度[1]。'] },
    { name: 'run-stopped', think: true, chunks: ['第一段。', '第二段。', '第三段。'], stopAfter: 0 }
  ]

  for (const item of cases) {
    const tick = advanceClock()
    const controller = new AbortController()
    const stopAfter = item.stopAfter
    const generator = createGenerator(item.chunks, stopAfter === undefined ? undefined : (index) => {
      if (index === stopAfter) controller.abort()
    })
    const executor = createExecutor(generator, tick)
    const snapshot = makeSnapshot({ think: item.think, runId: `run-${item.name}` })
    const execution = await executor.execute(snapshot, controller.signal)

    writeFileSync(join(outputDir, `${item.name}.ndjson`), execution.events.map((event) => JSON.stringify(event)).join('\n') + '\n')
    writeFileSync(join(outputDir, `${item.name}.payload.json`), JSON.stringify(execution.payload, null, 2))

    const view = projectProcess(execution.events, execution.payload.processKind)
    summary.push(
      `- ${item.name}：status=${execution.payload.trace.status} processKind=${execution.payload.processKind} ` +
        `attempts=${execution.payload.trace.executionMetrics.retrievalAttempts} cites=${execution.payload.trace.cites} ` +
        `kept=${execution.payload.trace.kept} dots=${view.showDots} phase=${view.phase}`
    )
  }

  const templateEvents = readFileSync(join(outputDir, 'run-template.ndjson'), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as RunEvent)
  const replayed = projectProcess(templateEvents, 'template')
  const livePayload = JSON.parse(readFileSync(join(outputDir, 'run-template.payload.json'), 'utf8')) as {
    trace: { ans: string }
  }

  writeFileSync(
    join(outputDir, 'replay.json'),
    JSON.stringify(
      {
        replayedPhase: replayed.phase,
        replayedAnswerEqualsPersisted: replayed.answerText === livePayload.trace.ans,
        narrativeText: replayed.narrativeText
      },
      null,
      2
    )
  )

  summary.push('', `历史回放一致：${replayed.answerText === livePayload.trace.ans ? '是' : '否'}`)
  writeFileSync(join(outputDir, 'SUMMARY.md'), `${summary.join('\n')}\n`)
  console.log(summary.join('\n'))
}

await main()
