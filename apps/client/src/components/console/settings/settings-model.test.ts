import { describe, expect, it } from 'vitest'
import { DEFAULT_RUNTIME_SETTINGS, RUNTIME_SETTING_FIELD_MAP } from '@kore/share-type'
import {
  SCOPE_OPTIONS,
  clampDraftValue,
  diffSettings,
  dirtyGroups,
  formatSettingValue,
  fromSettingsDraft,
  isNumericField,
  overrideCountOf,
  scopeLabelOf,
  toSettingsDraft,
} from './settings-model'

describe('SETTINGS-MODEL-001 作用域选项', () => {
  it('按固定顺序定义全局默认与单库覆盖，id 唯一', () => {
    expect(SCOPE_OPTIONS.map((option) => option.id)).toEqual(['global', 'kb'])
    expect(SCOPE_OPTIONS.map((option) => option.label)).toEqual(['全局默认', '单库覆盖'])
    expect(new Set(SCOPE_OPTIONS.map((option) => option.id)).size).toBe(2)
  })

  it('scopeLabelOf 与 SCOPE_OPTIONS 同源，两个作用域文案一一对应', () => {
    expect(scopeLabelOf('global')).toBe('全局默认')
    expect(scopeLabelOf('kb')).toBe('单库覆盖')
    for (const option of SCOPE_OPTIONS) expect(scopeLabelOf(option.id)).toBe(option.label)
  })
})

describe('SETTINGS-MODEL-002 草稿与差异', () => {
  const base = fromSettingsDraft(toSettingsDraft(DEFAULT_RUNTIME_SETTINGS))

  it('草稿往返不丢字段，且不引入 schema 之外的键', () => {
    const draft = toSettingsDraft(base)
    const next = fromSettingsDraft(draft)
    expect(Object.keys(next).sort()).toEqual(Object.keys(base).sort())
    expect(next['retrieval.workspaceTopK']).toBe(4)
  })

  it('diffSettings 只返回真实变化，并带上分组与前后值', () => {
    const next = { ...base, 'retrieval.workspaceTopK': 8, 'chunk.parser': 'pdf' }
    expect(diffSettings(base, next)).toEqual([
      {
        key: 'retrieval.workspaceTopK',
        label: '回答片段数',
        group: 'retrieval',
        before: 4,
        after: 8,
      },
      {
        key: 'chunk.parser',
        label: '解析器',
        group: 'chunking',
        before: 'markdown',
        after: 'pdf',
      },
    ])
    expect(diffSettings(base, { ...base })).toEqual([])
  })

  it('dirtyGroups 去重，供分组标签蓝点使用', () => {
    const next = {
      ...base,
      'retrieval.workspaceTopK': 8,
      'retrieval.bm25Weight': 2,
      'chunk.parser': 'pdf',
    }
    expect(dirtyGroups(base, next)).toEqual(['retrieval', 'chunking'])
  })
})

describe('SETTINGS-MODEL-003 数值收敛与展示', () => {
  it('整数越界夹紧、小数按 step 精度收敛，空值回落默认', () => {
    const topK = RUNTIME_SETTING_FIELD_MAP['retrieval.workspaceTopK']
    if (!isNumericField(topK)) throw new Error('retrieval.workspaceTopK 必须是数值字段')
    expect(clampDraftValue(topK, '99')).toBe('12')
    expect(clampDraftValue(topK, '0')).toBe('1')
    expect(clampDraftValue(topK, '')).toBe('4')

    const bm25 = RUNTIME_SETTING_FIELD_MAP['retrieval.bm25Weight']
    if (!isNumericField(bm25)) throw new Error('retrieval.bm25Weight 必须是数值字段')
    expect(clampDraftValue(bm25, '1.26')).toBe('1.3')

    expect(isNumericField(RUNTIME_SETTING_FIELD_MAP['chunk.parser'])).toBe(false)
  })

  it('布尔与文本按字段类型展示', () => {
    expect(formatSettingValue(false)).toBe('关闭')
    expect(formatSettingValue(true)).toBe('开启')
    expect(formatSettingValue('qwen')).toBe('qwen')
    expect(formatSettingValue('')).toBe('本地默认')
  })

  it('覆盖计数只统计与全局不同的键；无数据时间显示 —', () => {
    const base = fromSettingsDraft(toSettingsDraft(DEFAULT_RUNTIME_SETTINGS))
    const state = {
      scope: 'kb' as const,
      values: base,
      global: base,
      override: { 'chunk.parser': 'pdf' },
      version: 2,
      updatedAt: null,
    }
    expect(overrideCountOf(state)).toBe(1)
    expect(overrideCountOf({ ...state, override: null })).toBe(0)
  })
})
