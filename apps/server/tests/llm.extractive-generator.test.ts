import { describe, expect, it } from 'vitest'
import type { AnswerGenerator, GenerateInput } from '../src/modules/runs/rag-run-executor.js'
import type { Candidate, EvidenceItem } from '../src/modules/retrieval/retrieval.types.js'
import { ExtractiveGenerator, describeEvidenceRefs } from '../src/modules/llm/generator/extractive-generator.js'
import { createFixtureGenerator } from '../src/modules/llm/generator/fixture-generator.js'
import { createNullEmbeddingPort } from '../src/modules/llm/embedding/embedding.port.js'

function makeCandidate(overrides: Partial<Candidate> = {}): Candidate {
  return {
    chunkId: 'chunk-1',
    documentId: 'doc-1',
    revisionId: 'rev-1',
    indexVersionId: 'idx-7',
    knowledgeBaseId: 'kb-1',
    documentName: '冷链规范.md',
    ext: 'md',
    page: 3,
    section: '运输温度',
    content: '冷链药品运输温度应保持在 2-8 摄氏度。',
    documentRole: null,
    tags: [],
    bm25Score: 0.5,
    vectorScore: 0.5,
    rrfScore: 0.01,
    matchedBy: ['bm25'],
    ceScore: null,
    evidenceScore: 0,
    kept: true,
    drop: null,
    ...overrides
  }
}

function makeEvidence(index: number, candidate: Candidate): EvidenceItem {
  return {
    evidenceId: `ev-${index}`,
    citationIndex: index,
    candidate
  }
}

async function runGenerate(generator: AnswerGenerator, evidence: EvidenceItem[], signal = new AbortController().signal) {
  const deltas: string[] = []
  const input: GenerateInput = {
    question: '冷链药品运输温度要求',
    evidence,
    grounded: true,
    signal,
    onDelta: (text) => deltas.push(text)
  }
  const result = await generator.generate(input)
  return { result, deltas }
}

describe('S2 ExtractiveGenerator 抽取式生成', () => {
  it('答案由真实证据片段逐行组织，并带接地标注', async () => {
    const evidence = [
      makeEvidence(1, makeCandidate()),
      makeEvidence(2, makeCandidate({ chunkId: 'chunk-2', section: '超温处理', content: '超温药品需隔离并记录。' }))
    ]

    const { result, deltas } = await runGenerate(new ExtractiveGenerator(), evidence)

    expect(result.text).toContain('基于检索片段抽取生成')
    expect(result.text).toContain('冷链药品运输温度应保持在 2-8 摄氏度。')
    expect(result.text).toContain('超温药品需隔离并记录。')
    expect(deltas.length).toBe(result.chunks)
    expect(result.aborted).toBe(false)
  })

  it('引用编号与 evidence.citationIndex 一一对应，不重排编号，标记为双方括号 [[n]]', async () => {
    const evidence = [
      makeEvidence(3, makeCandidate({ chunkId: 'chunk-a' })),
      makeEvidence(5, makeCandidate({ chunkId: 'chunk-b', content: '另一条命中片段。' }))
    ]

    const { result } = await runGenerate(new ExtractiveGenerator(), evidence)

    expect(result.text).toContain('[[3]]')
    expect(result.text).toContain('[[5]]')
    expect(result.text).not.toContain('[[1]]')
    expect(result.text).not.toContain('[[2]]')
  })

  it('引用元数据只取候选真实字段（文档名/章节/页码/chunkId），不编造', async () => {
    const evidence = [
      makeEvidence(1, makeCandidate({ documentName: '入库规程.pdf', section: '第三章 验收', page: 7, chunkId: 'chunk-x' }))
    ]

    const refs = describeEvidenceRefs(evidence)

    expect(refs).toEqual([
      { n: 1, chunkId: 'chunk-x', documentName: '入库规程.pdf', section: '第三章 验收', page: 7 }
    ])
  })

  it('文档名缺失时归一为 null，答案行不补造《》标题', async () => {
    const evidence = [
      makeEvidence(1, makeCandidate({ documentName: '', section: null, chunkId: 'chunk-no-doc', content: '无文档名片段。' }))
    ]

    const refs = describeEvidenceRefs(evidence)
    const { result } = await runGenerate(new ExtractiveGenerator(), evidence)

    expect(refs[0].documentName).toBeNull()
    expect(result.text).toContain('无文档名片段。[[1]]')
    expect(result.text).not.toContain('《》')
    expect(result.text).not.toContain('null')
  })

  it('同一 chunkId 重复出现只保留首次片段', async () => {
    const evidence = [
      makeEvidence(1, makeCandidate({ chunkId: 'dup', content: '首次片段。' })),
      makeEvidence(2, makeCandidate({ chunkId: 'dup', content: '重复片段。' }))
    ]

    const { result } = await runGenerate(new ExtractiveGenerator(), evidence)

    expect(result.text).toContain('首次片段。')
    expect(result.text).not.toContain('重复片段。')
    expect(result.text).toContain('[[1]]')
    expect(result.text).not.toContain('[[2]]')
  })

  it('超长片段按上限截断并加省略号', async () => {
    const longContent = '字'.repeat(350)
    const evidence = [makeEvidence(1, makeCandidate({ content: longContent }))]

    const { result } = await runGenerate(new ExtractiveGenerator({ maxChunkChars: 100 }), evidence)

    expect(result.text).toContain('…')
    expect(result.text).not.toContain(longContent)
  })

  it('无证据时如实输出缺失文案，不产生任何引用标记', async () => {
    const { result, deltas } = await runGenerate(new ExtractiveGenerator(), [])

    expect(result.text).toBe('未检索到与问题相关的内容，无法给出有依据的回答。')
    expect(result.text).not.toMatch(/\[\[\d+\]\]/)
    expect(deltas).toHaveLength(1)
    expect(result.aborted).toBe(false)
  })

  it('model 标识为 extractive-evidence；无 tokenizer 时 usage 全 null，耗时取真实测量值', async () => {
    const evidence = [makeEvidence(1, makeCandidate())]

    const { result } = await runGenerate(new ExtractiveGenerator(), evidence)

    expect(result.model).toBe('extractive-evidence')
    expect(result.usage).toEqual({ input: null, output: null, total: null, source: 'unknown' })
    expect(result.genMs).not.toBeNull()
    expect(result.ttftMs).not.toBeNull()
    expect(result.chunks).toBeGreaterThan(0)
  })

  it('生成中途中止时返回 aborted=true 且保留已输出文本', async () => {
    const controller = new AbortController()
    const evidence = [
      makeEvidence(1, makeCandidate({ chunkId: 'c-1' })),
      makeEvidence(2, makeCandidate({ chunkId: 'c-2' })),
      makeEvidence(3, makeCandidate({ chunkId: 'c-3' }))
    ]
    const generator = new ExtractiveGenerator()
    const deltas: string[] = []

    const result = await generator.generate({
      question: '测试问题',
      evidence,
      grounded: true,
      signal: controller.signal,
      onDelta: (text) => {
        deltas.push(text)
        controller.abort()
      }
    })

    expect(result.aborted).toBe(true)
    expect(deltas.length).toBe(result.chunks)
    expect(result.text).not.toContain('[[3]]')
  })

  it('fixture 生成器保持原导出与脚本行为（回退路径，单方括号脚本标记不变）', async () => {
    const generator = createFixtureGenerator()
    const { result } = await runGenerate(generator, [])

    expect(result.model).toBe('fixture-llm')
    expect(result.text).toContain('[1]')
  })

  it('null embedding 端口不编造向量，embed 返回 null', async () => {
    const port = createNullEmbeddingPort()

    await expect(port.embed('任意文本')).resolves.toBeNull()
  })
})
