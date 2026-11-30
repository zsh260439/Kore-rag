/**
 * 负责：锁定模型输出进入系统的唯一解析口——JSON 截取、兜底解析与字段级规范化。
 * 不负责：LLM 请求本身（见 knowledge-query-analysis.service）与计划装配（见 query-engine）。
 * 被谁调用：`pnpm test`（vitest run）。
 *
 * 移植说明：基准无独立用例，模型输出解析失败会静默返回 null，故补边界回归锁。
 */

import assert from 'node:assert/strict'
import { test } from 'vitest'

import {
  extractJsonText,
  normalizeStringArray,
  safeJsonParse
} from '../../src/modules/retrieval/pipeline/internal/llm-json.js'
import {
  parseAnalysisResult,
  sanitizeRequestedFields
} from '../../src/modules/retrieval/pipeline/query-understanding/knowledge-query-analysis.parse.js'
import { KnowledgeQueryAnalysisService } from '../../src/modules/retrieval/pipeline/query-understanding/knowledge-query-analysis.service.js'

test('extractJsonText unwraps fenced json and surrounding prose', () => {
  assert.equal(
    extractJsonText('好的，结果如下：\n```json\n{"intent":"precise"}\n```\n以上。'),
    '{"intent":"precise"}'
  )
  assert.equal(extractJsonText('```\n{"intent":"hybrid"}\n```'), '{"intent":"hybrid"}')
})

test('extractJsonText returns null when there is no json object', () => {
  assert.equal(extractJsonText('没有 JSON'), null)
  assert.equal(extractJsonText('{ 只有左括号'), null)
  assert.equal(extractJsonText('} 只有右括号'), null)
})

test('safeJsonParse degrades to null instead of throwing', () => {
  assert.deepEqual(safeJsonParse('{"a":1}'), { a: 1 })
  assert.equal(safeJsonParse('{oops'), null)
})

test('normalizeStringArray trims, drops blanks, dedupes case-insensitively and truncates', () => {
  assert.deepEqual(
    normalizeStringArray([' 预警 ', '预警', '', '   ', '阈值', 'A', 'B'], 3),
    ['预警', '阈值', 'A']
  )
  assert.deepEqual(normalizeStringArray('not-an-array', 3), [])
})

test('parseAnalysisResult returns null for non-json and empty payloads', () => {
  assert.equal(parseAnalysisResult('抱歉我无法回答'), null)
  assert.equal(parseAnalysisResult('{"intent":"precise"}'), null)
})

test('parseAnalysisResult normalizes a valid analysis payload', () => {
  const analysis = parseAnalysisResult(JSON.stringify({
    intent: 'precise',
    task: 'fact_lookup',
    requestedFields: [' 主控制阈值 '],
    intentReason: '用户要一个具体数值',
    searchPhrases: ['主控制阈值'],
    semanticQueries: ['主控制阈值是多少'],
    requiredTerms: ['主控制阈值'],
    entities: [{ kind: 'identifier', surface: 'md-ene-01' }],
    constraints: [{ operator: 'must_equal', value: '50%' }]
  }))

  assert.equal(analysis?.intent, 'precise')
  assert.equal(analysis?.task, 'fact_lookup')
  assert.deepEqual(analysis?.requestedFields, ['主控制阈值'])
  assert.deepEqual(analysis?.entities, [
    { kind: 'identifier', surface: 'md-ene-01', canonicalForm: 'md-ene-01' }
  ])
  assert.deepEqual(analysis?.constraints, [{ operator: 'must_equal', value: '50%' }])
})

test('parseAnalysisResult infers task from legacy intent fields', () => {
  const procedure = parseAnalysisResult(JSON.stringify({
    intent: 'constrained',
    needsProcedure: true,
    searchPhrases: ['怎么启动']
  }))
  assert.equal(procedure?.task, 'procedure')

  const lookup = parseAnalysisResult(JSON.stringify({
    intent: 'precise',
    searchPhrases: ['阈值']
  }))
  assert.equal(lookup?.task, 'fact_lookup')
})

test('sanitizeRequestedFields drops fields that just repeat the query', () => {
  const analysis = parseAnalysisResult(JSON.stringify({
    requestedFields: ['主控制阈值', '主控制阈值为多少？', '额定压力'],
    searchPhrases: ['q']
  }))

  const sanitized = sanitizeRequestedFields(analysis, '主控制阈值为多少')

  assert.deepEqual(sanitized?.requestedFields, ['主控制阈值', '额定压力'])
})

const ANALYSIS_INPUT = {
  originalQuery: 'MD-ENE-01 的主控制阈值是多少',
  normalizedQuery: 'md-ene-01 的主控制阈值是多少',
  ruleSignal: {
    suggestedRetrievalMode: 'hybrid' as const,
    confidence: 'low' as const,
    reasons: [],
    exactTerms: [],
    shortQuery: false,
    procedureLike: false
  }
}

test('analyze degrades to null when the model call throws', async () => {
  // 基准：分析失败只降级到规则信号，不让整轮规划失败。
  const service = new KnowledgeQueryAnalysisService(async () => {
    throw new Error('provider 502')
  })

  assert.equal(await service.analyze(ANALYSIS_INPUT), null)
})

test('analyze returns null for an empty model response', async () => {
  const service = new KnowledgeQueryAnalysisService(async () => '')

  assert.equal(await service.analyze(ANALYSIS_INPUT), null)
})

test('analyze parses and sanitizes a real model response', async () => {
  const service = new KnowledgeQueryAnalysisService(async () => JSON.stringify({
    intent: 'precise',
    task: 'fact_lookup',
    requestedFields: ['主控制阈值'],
    searchPhrases: ['主控制阈值']
  }))

  const analysis = await service.analyze(ANALYSIS_INPUT)

  assert.equal(analysis?.intent, 'precise')
  assert.deepEqual(analysis?.requestedFields, ['主控制阈值'])
})
