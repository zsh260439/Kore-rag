import { describe, expect, it } from 'vitest'
import {
  DEFAULT_RUNTIME_SETTINGS,
  RUNTIME_SETTING_FIELDS,
  RUNTIME_SETTING_FIELD_MAP,
  RUNTIME_SETTING_GROUPS,
  candidateLimitOf,
  contextBudgetOf,
  countRuntimeOverrides,
  mergeRuntimeSettings,
  normalizeFieldValue,
  normalizeRuntimeOverrides,
  normalizeRuntimeSettings
} from '@kore/share-type'
import { toRetrievalConfig } from '../src/modules/settings/internal/to-retrieval-config.js'
import { RetrievalService } from '../src/modules/retrieval/retrieval.service.js'
import { RagRunExecutor } from '../src/modules/runs/rag-run-executor.js'
import { createFixedPlan } from '../src/modules/query/fixed-plan.js'
import { rewriteOnce } from '../src/modules/query/rewrite.service.js'
import { createPort } from './fixtures/retrieval-port.js'
import { CORPUS } from './fixtures/corpus.js'
import { createGenerator } from './fixtures/generator.js'
import { createClock } from './fixtures/clock.js'
import { makeSnapshot } from './fixtures/snapshot.js'

describe('SETTINGS-SCHEMA-001 v4 四组 21 项字段', () => {
  it('分组顺序与字段数量对齐 v4 §4.2：5 / 6 / 6 / 4', () => {
    expect(RUNTIME_SETTING_GROUPS.map((group) => group.id)).toEqual([
      'retrieval',
      'chunking',
      'provider',
      'agent'
    ])
    expect(RUNTIME_SETTING_GROUPS.map((group) => group.fields.length)).toEqual([5, 6, 6, 4])
    expect(RUNTIME_SETTING_FIELDS).toHaveLength(21)
  })

  it('不包含 Demo 原型 stream.* 参数，也不含已删除的死旋钮', () => {
    const keys = RUNTIME_SETTING_FIELDS.map((field) => field.key)
    expect(keys.some((key) => key.startsWith('stream.'))).toBe(false)
    expect(keys).not.toContain('answer.temperature')
    expect(keys).not.toContain('retrieval.candidateMultiplier')
    expect(keys).not.toContain('retrieval.minCandidateLimit')
    expect(keys).not.toContain('retrieval.maxCandidateLimit')
    expect(keys).not.toContain('agent.stepTimeout')
    expect(keys).not.toContain('agent.candidateSelectionLimit')
    expect(keys).not.toContain('agent.evidenceContextLimit')
  })

  it('字段键唯一，且每个键都在字段索引中', () => {
    const keys = RUNTIME_SETTING_FIELDS.map((field) => field.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const key of keys) {
      expect(RUNTIME_SETTING_FIELD_MAP[key]?.key).toBe(key)
    }
  })

  it('默认值与 v4 §4.2 一致', () => {
    expect(DEFAULT_RUNTIME_SETTINGS).toMatchObject({
      'retrieval.workspaceTopK': 4,
      'retrieval.previewTopK': 20,
      'retrieval.queryAnalysisEnabled': true,
      'retrieval.bm25Weight': 1,
      'retrieval.vectorWeight': 1,
      'chunk.targetChars': 1400,
      'chunk.maxChars': 1800,
      'chunk.minChars': 600,
      'chunk.overlapChars': 0,
      'chunk.parser': 'markdown',
      'ocr.enabled': false,
      'llm.baseUrl': '',
      'llm.model': '',
      'ocr.baseUrl': '',
      'ocr.model': '',
      'documents.autoSync': true,
      'documents.syncIntervalHours': 1,
      'agent.maxAttemptsKb': 3,
      'agent.maxAttemptsWeb': 2,
      'agent.maxToolCallsKb': 1,
      'agent.maxToolCallsWeb': 2
    })
  })
})

describe('SETTINGS-VALIDATE-002 字段范围与类型', () => {
  it('整数取整并夹在 min/max 内，越界报错', () => {
    const field = RUNTIME_SETTING_FIELD_MAP['retrieval.workspaceTopK']
    expect(normalizeFieldValue(field, 5.6)).toBe(6)
    expect(() => normalizeFieldValue(field, 0)).toThrow('不能小于 1')
    expect(() => normalizeFieldValue(field, 13)).toThrow('不能大于 12')
  })

  it('浮点按 step 精度收敛，越界报错', () => {
    const field = RUNTIME_SETTING_FIELD_MAP['retrieval.bm25Weight']
    expect(normalizeFieldValue(field, 1.234)).toBe(1.2)
    expect(() => normalizeFieldValue(field, 0.1)).toThrow('不能小于 0.2')
    expect(() => normalizeFieldValue(field, 3.1)).toThrow('不能大于 3')
  })

  it('枚举只接受声明值，布尔与文本拒绝错误类型', () => {
    const parser = RUNTIME_SETTING_FIELD_MAP['chunk.parser']
    expect(normalizeFieldValue(parser, 'pdf')).toBe('pdf')
    expect(() => normalizeFieldValue(parser, 'html')).toThrow('只能是 markdown / pdf / docx')

    const ocr = RUNTIME_SETTING_FIELD_MAP['ocr.enabled']
    expect(() => normalizeFieldValue(ocr, 'true')).toThrow('必须是布尔值')

    const model = RUNTIME_SETTING_FIELD_MAP['llm.model']
    expect(normalizeFieldValue(model, '  deepseek-chat  ')).toBe('deepseek-chat')
    expect(() => normalizeFieldValue(model, 42)).toThrow('必须是字符串')
  })

  it('归一化未知键被丢弃，缺省字段回落默认值', () => {
    const values = normalizeRuntimeSettings({
      'retrieval.workspaceTopK': 6,
      'unknown.field': 'x'
    })
    expect(values['retrieval.workspaceTopK']).toBe(6)
    expect(values['retrieval.previewTopK']).toBe(20)
    expect(values['unknown.field']).toBeUndefined()
  })
})

describe('SETTINGS-SCOPE-003 全局 / 单库覆盖', () => {
  const global = normalizeRuntimeSettings({})

  it('KB 只保存显式 override，有效值继承全局', () => {
    const override = normalizeRuntimeSettings({ 'retrieval.workspaceTopK': 8 })
    expect(mergeRuntimeSettings(global, override)['retrieval.workspaceTopK']).toBe(8)
    expect(mergeRuntimeSettings(global, override)['retrieval.previewTopK']).toBe(20)
  })

  it('覆盖计数只统计与全局不同的键', () => {
    expect(countRuntimeOverrides(global, null)).toBe(0)
    expect(countRuntimeOverrides(global, normalizeRuntimeSettings({}))).toBe(0)
    expect(
      countRuntimeOverrides(
        global,
        normalizeRuntimeSettings({ 'retrieval.workspaceTopK': 8, 'chunk.parser': 'pdf' })
      )
    ).toBe(2)
  })

  it('单库 override 归一化只保留显式键，不把默认值灌进来', () => {
    const override = normalizeRuntimeOverrides({ 'chunk.parser': 'pdf' })
    expect(override).toEqual({ 'chunk.parser': 'pdf' })
    expect(mergeRuntimeSettings(global, override)['retrieval.workspaceTopK']).toBe(4)
  })
})

describe('SETTINGS-PREVIEW-004 联动预览', () => {
  it('候选数与服务端常量同公式：clamp(topK × 6, 20, 120)', () => {
    expect(candidateLimitOf(normalizeRuntimeSettings({}))).toBe(24)
    expect(candidateLimitOf(normalizeRuntimeSettings({ 'retrieval.workspaceTopK': 1 }))).toBe(20)
    expect(candidateLimitOf(normalizeRuntimeSettings({ 'retrieval.workspaceTopK': 12 }))).toBe(72)
  })

  it('上下文预算 = topK × 目标分块，token 标为估算', () => {
    expect(contextBudgetOf(normalizeRuntimeSettings({}))).toEqual({
      chars: 5600,
      estimatedTokens: 3733
    })
  })
})

describe('SETTINGS-RUNTIME-005 设置映射到检索执行', () => {
  it('workspaceTopK / targetChars / 权重 / 查询分析映射到 RetrievalConfig', () => {
    const config = toRetrievalConfig(
      normalizeRuntimeSettings({
        'retrieval.workspaceTopK': 7,
        'retrieval.bm25Weight': 2.5,
        'retrieval.vectorWeight': 0.5,
        'retrieval.queryAnalysisEnabled': false,
        'chunk.targetChars': 900
      })
    )
    expect(config.finalK).toBe(7)
    expect(config.targetChars).toBe(900)
    expect(config.bm25Weight).toBe(2.5)
    expect(config.vectorWeight).toBe(0.5)
    expect(config.queryAnalysisEnabled).toBe(false)
  })

  it('候选上限仍受硬上限约束，不因设置越界', () => {
    const config = toRetrievalConfig(
      normalizeRuntimeSettings({ 'retrieval.workspaceTopK': 12 })
    )
    expect(config.finalK).toBe(12)
    expect(config.maxCandidateLimit).toBeLessThanOrEqual(120)
  })

  it('CFG-04：预览候选数与真实 run 的 candidateLimit 一致', async () => {
    for (const topK of [1, 4, 12]) {
      const values = normalizeRuntimeSettings({ 'retrieval.workspaceTopK': topK })
      const clock = createClock()
      const executor = new RagRunExecutor({
        retrieval: new RetrievalService(createPort(CORPUS), { nowMs: () => clock.nowMs() }),
        generator: createGenerator(['ok[1]']),
        planner: (input, rewritten) => createFixedPlan(input, rewritten),
        rewrite: rewriteOnce,
        config: toRetrievalConfig(values),
        now: () => clock.now(),
        nowMs: () => clock.nowMs()
      })

      const execution = await executor.execute(makeSnapshot(), new AbortController().signal)
      expect(execution.payload.retrieval.candidateLimit).toBe(candidateLimitOf(values))
    }
  })
})
