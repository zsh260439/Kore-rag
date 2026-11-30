/**
 * 负责：锁定 Cross-Encoder 的两条硬约束——分数只用于排序（不删候选）、部分打分可用（不全量作废）。
 * 不负责：召回与门禁判定。
 * 被谁调用：vitest。
 *
 * 为什么这两条必须锁：此前按 topScore×0.15 做相对地板过滤，
 * 模型给分保守时会把真正含答案的块整条删掉，用户看到「证据不足」；
 * 又因为「一批返回数量不等于输入数量就返回 null」，一次抖动就让整轮 CE 白跑。
 *
 * 移植说明：逐字移植自基准 test/knowledge/retrieval/knowledge-ce-ranker.test.ts，仅改 import 路径。
 */

import assert from 'node:assert/strict'
import { test } from 'vitest'

import type { KnowledgeSearchHit } from '../../src/modules/retrieval/pipeline/contracts.js'

import {
  fetchCeRerankScores
} from '../../src/modules/retrieval/pipeline/candidate-retrieval/knowledge-ce-ranker.js'

const hit = (chunkId: string, content = chunkId) =>
  ({ chunkId, documentName: `${chunkId}.md`, content, score: 1 }) as KnowledgeSearchHit

test('partial CE results are kept instead of invalidating the whole batch', async () => {
  const originalFetch = globalThis.fetch
  const originalBaseUrl = process.env.RERANK_BASE_URL
  const originalApiKey = process.env.RERANK_API_KEY
  const originalModel = process.env.RERANK_MODEL
  process.env.RERANK_BASE_URL = 'https://rerank.test/v1/rerank'
  process.env.RERANK_API_KEY = 'test-key'
  process.env.RERANK_MODEL = 'test-model'
  globalThis.fetch = (async () => new Response(JSON.stringify({
    results: [{ index: 0, relevance_score: 0.9 }]
  }), {
    status: 200,
    headers: { 'content-type': 'application/json' }
  })) as typeof fetch

  try {
    const scores = await fetchCeRerankScores([hit('core'), hit('noise')], 'query')

    assert.equal(scores?.size, 1, '只拿到一条分数时也要保留，不能整批丢弃')
    assert.equal(scores?.get('core'), 0.9)
  } finally {
    globalThis.fetch = originalFetch
    restoreEnv('RERANK_BASE_URL', originalBaseUrl)
    restoreEnv('RERANK_API_KEY', originalApiKey)
    restoreEnv('RERANK_MODEL', originalModel)
  }
})

test('a response without any usable score leaves CE disabled', async () => {
  const originalFetch = globalThis.fetch
  const originalBaseUrl = process.env.RERANK_BASE_URL
  const originalApiKey = process.env.RERANK_API_KEY
  const originalModel = process.env.RERANK_MODEL
  process.env.RERANK_BASE_URL = 'https://rerank.test/v1/rerank'
  process.env.RERANK_API_KEY = 'test-key'
  process.env.RERANK_MODEL = 'test-model'
  globalThis.fetch = (async () => new Response(JSON.stringify({ results: [] }), {
    status: 200,
    headers: { 'content-type': 'application/json' }
  })) as typeof fetch

  try {
    assert.equal(await fetchCeRerankScores([hit('core')], 'query'), null)
  } finally {
    globalThis.fetch = originalFetch
    restoreEnv('RERANK_BASE_URL', originalBaseUrl)
    restoreEnv('RERANK_API_KEY', originalApiKey)
    restoreEnv('RERANK_MODEL', originalModel)
  }
})

test('CE is unavailable without provider configuration', async () => {
  const originalBaseUrl = process.env.RERANK_BASE_URL
  delete process.env.RERANK_BASE_URL

  try {
    assert.equal(await fetchCeRerankScores([hit('core')], 'query'), null)
  } finally {
    restoreEnv('RERANK_BASE_URL', originalBaseUrl)
  }
})

test('a failed CE request degrades to null instead of throwing', async () => {
  const originalFetch = globalThis.fetch
  const originalBaseUrl = process.env.RERANK_BASE_URL
  const originalApiKey = process.env.RERANK_API_KEY
  const originalModel = process.env.RERANK_MODEL
  process.env.RERANK_BASE_URL = 'https://rerank.test/v1/rerank'
  process.env.RERANK_API_KEY = 'test-key'
  process.env.RERANK_MODEL = 'test-model'
  globalThis.fetch = (async () => {
    throw new Error('network down')
  }) as typeof fetch

  try {
    assert.equal(await fetchCeRerankScores([hit('core')], 'query'), null)
  } finally {
    globalThis.fetch = originalFetch
    restoreEnv('RERANK_BASE_URL', originalBaseUrl)
    restoreEnv('RERANK_API_KEY', originalApiKey)
    restoreEnv('RERANK_MODEL', originalModel)
  }
})

test('a failed later batch keeps the scores already returned by earlier batches', async () => {
  const originalFetch = globalThis.fetch
  const originalBaseUrl = process.env.RERANK_BASE_URL
  const originalApiKey = process.env.RERANK_API_KEY
  const originalModel = process.env.RERANK_MODEL
  process.env.RERANK_BASE_URL = 'https://rerank.test/v1/rerank'
  process.env.RERANK_API_KEY = 'test-key'
  process.env.RERANK_MODEL = 'test-model'

  let call = 0
  globalThis.fetch = (async () => {
    call += 1
    if (call === 2) {
      throw new Error('network down on second batch')
    }
    return new Response(JSON.stringify({ results: [{ index: 0, relevance_score: 0.7 }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    })
  }) as typeof fetch

  try {
    const hits = Array.from({ length: 81 }, (_, index) => hit(`chunk-${index}`))
    const scores = await fetchCeRerankScores(hits, 'query')

    assert.equal(scores?.size, 1, '第二批失败不应作废第一批已拿到的分数')
    assert.equal(scores?.get('chunk-0'), 0.7)
  } finally {
    globalThis.fetch = originalFetch
    restoreEnv('RERANK_BASE_URL', originalBaseUrl)
    restoreEnv('RERANK_API_KEY', originalApiKey)
    restoreEnv('RERANK_MODEL', originalModel)
  }
})

function restoreEnv(name: string, value: string | undefined): void {
  if (value === undefined) {
    delete process.env[name]
  } else {
    process.env[name] = value
  }
}
