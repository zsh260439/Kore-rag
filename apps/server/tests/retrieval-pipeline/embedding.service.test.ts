/**
 * 负责：锁定 embedding 批量契约——输出与输入等长同序，空白切块用占位串而不是被过滤。
 * 不负责：真实供应商调用与向量质量。
 * 被谁调用：`pnpm test`（vitest run）。
 *
 * 移植说明：基准没有该单测；这里按用户要求补批量等长同序的回归锁。
 */

import assert from 'node:assert/strict'
import { test } from 'vitest'

import {
  EmbeddingService,
  normalizeEmbeddingInputs
} from '../../src/modules/retrieval/pipeline/candidate-retrieval/embedding.service.js'

test('normalizeEmbeddingInputs keeps positions and replaces blank chunks with a placeholder', () => {
  const normalized = normalizeEmbeddingInputs(['  a  ', '   ', 'b'])

  assert.deepEqual(normalized, ['a', '（空内容）', 'b'])
})

test('embedChunks returns one vector per input, in the same order', async () => {
  const service = new EmbeddingService()
  const received: string[][] = []
  // 用 stub 替换真实网络调用，只验证位置契约。
  ;(service as unknown as { client: { embedDocuments: (texts: string[]) => Promise<number[][]> } }).client = {
    embedDocuments: async (texts: string[]) => {
      received.push(texts)
      return texts.map((_, index) => [index])
    }
  }

  const vectors = await service.embedChunks(['first', '   ', 'third'])

  assert.deepEqual(received, [['first', '（空内容）', 'third']])
  assert.deepEqual(vectors, [[0], [1], [2]])
})

test('embedChunks on empty input returns an empty array without calling the client', async () => {
  const service = new EmbeddingService()
  let called = 0
  ;(service as unknown as { client: { embedDocuments: (texts: string[]) => Promise<number[][]> } }).client = {
    embedDocuments: async () => {
      called += 1
      return []
    }
  }

  const vectors = await service.embedChunks([])

  assert.deepEqual(vectors, [])
  assert.equal(called, 0)
})
