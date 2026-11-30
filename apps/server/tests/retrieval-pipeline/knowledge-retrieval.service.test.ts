/**
 * 负责：移植基准 retrieval.service 测试中与门禁 / 规则 / 选段相关的用例。
 * 不负责：改写重检、补证轮次、Agent 兜底等恢复链路用例（当前项目未移植 recovery/agent，见报告缺口）。
 * 被谁调用：`pnpm test`（vitest run）。
 *
 * 移植说明：逐字移植自基准 test/knowledge/retrieval/knowledge-retrieval.service.test.ts，
 * 只改 import 路径；被删掉的用例都是 recovery.stage / agent-candidates 链路的集成断言，
 * 不在本次移植范围（用户明确不迁移）。
 */

import assert from 'node:assert/strict'
import { test } from 'vitest'

import { KnowledgeQueryEngineService } from '../../src/modules/retrieval/pipeline/query-understanding/knowledge-query-engine.service.js'
import { selectDiverseContextHits } from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.context-select.js'
import { shouldUseReferenceRecall } from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-retrieval.reference-evidence.js'
import type { KnowledgeQueryPlan } from '../../src/modules/retrieval/pipeline/query-understanding/knowledge-query-plan.types.js'
import type { KnowledgeSearchHit } from '../../src/modules/retrieval/pipeline/contracts.js'

const TEST_RUNTIME_CONFIG = {
  retrieval: {
    previewTopK: 20,
    workspaceTopK: 4,
    candidateMultiplier: 4,
    minCandidateLimit: 20,
    maxCandidateLimit: 80,
    bm25Weight: 1,
    vectorWeight: 1,
    queryAnalysisEnabled: true,
    queryAnalysisTemperature: 0
  },
  answer: {
    temperature: 0
  }
}

test('final context removes duplicate chunks and keeps distinct evidence from seeded documents', () => {
  const hits: KnowledgeSearchHit[] = [
    { chunkId: 'a-1', documentId: 'a', documentName: 'a.md', content: 'same', score: 100 },
    { chunkId: 'a-2', documentId: 'a', documentName: 'a.md', content: 'same', score: 99 },
    { chunkId: 'b-1', documentId: 'b', documentName: 'b.md', content: 'b first', score: 98 },
    { chunkId: 'b-2', documentId: 'b', documentName: 'b.md', content: 'b second', score: 97 },
    { chunkId: 'a-3', documentId: 'a', documentName: 'a.md', content: 'a conclusion', score: 96 },
    { chunkId: 'c-1', documentId: 'c', documentName: 'c.md', content: 'c first', score: 95 }
  ]

  assert.deepEqual(
    selectDiverseContextHits(hits, 4).map((hit) => hit.chunkId),
    ['a-1', 'b-1', 'c-1', 'a-3']
  )
})

test('explicit scope keeps reference recall enabled even when evidence profile is weak', () => {
  const plan = {
    evidencePlan: {
      needsReference: false
    },
    scope: {
      objects: [
        {
          value: 'DOCX-ENE-01',
          kind: 'identifier',
          source: 'explicit'
        }
      ]
    }
  } as unknown as KnowledgeQueryPlan

  assert.equal(shouldUseReferenceRecall(plan), true)
})

test('memory-only scope does not turn on reference recall by itself', () => {
  const plan = {
    evidencePlan: {
      needsReference: false
    },
    scope: {
      objects: [
        {
          value: 'DOCX-ENE-01',
          kind: 'identifier',
          source: 'memory'
        }
      ]
    }
  } as unknown as KnowledgeQueryPlan

  assert.equal(shouldUseReferenceRecall(plan), false)
})

test('reference-required evidence plan still enables reference recall', () => {
  const plan = {
    evidencePlan: {
      needsReference: true
    },
    scope: {
      objects: []
    }
  } as unknown as KnowledgeQueryPlan

  assert.equal(shouldUseReferenceRecall(plan), true)
})

test('blocked explicit-scope regressions stay anchored on the requested document or filename', async () => {
  const service = new KnowledgeQueryEngineService({} as never)
  const queries = [
    '这份 DOCX-ENE-01 的附件看板里，预警线和动作码分别是多少',
    '这份 MD-RTL-01 的附件看板里，预警线和动作码分别是多少',
    'TXT-ENE-03 触发以后多久内要处理完',
    '这份 TXT-RTL-01 的附件看板里，预警线和动作码分别是多少',
    '我只看 TXT-RTL-03，主阈值是多少，归谁确认'
  ]

  for (const query of queries) {
    const plan = await service.buildPlan(query, {
      enableAnalysis: false,
      runtimeConfig: TEST_RUNTIME_CONFIG,
      requestedTopK: 4
    })

    assert.ok(plan.scope.objects.length > 0, query)
    assert.equal(plan.scope.mode.startsWith('explicit'), true, query)
    assert.equal(shouldUseReferenceRecall(plan), true, query)
  }
})
