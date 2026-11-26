import { describe, expect, it } from 'vitest'
import {
  ASIDE_CARDS,
  SCOPE_OPTIONS,
  SETTINGS_EMPTY,
  scopeLabelOf,
  type SettingsScope,
} from './settings-model'

describe('SETTINGS-MODEL-001 作用域选项', () => {
  it('按固定顺序定义全局默认与单库覆盖，id 唯一', () => {
    expect(SCOPE_OPTIONS.map((option) => option.id)).toEqual(['global', 'kb'])
    expect(SCOPE_OPTIONS.map((option) => option.label)).toEqual(['全局默认', '单库覆盖'])
    const ids = SCOPE_OPTIONS.map((option) => option.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('scopeLabelOf 映射两个作用域文案，未知值回退全局默认，不编造标签', () => {
    expect(scopeLabelOf('global')).toBe('全局默认')
    expect(scopeLabelOf('kb')).toBe('单库覆盖')
    expect(scopeLabelOf('unknown' as SettingsScope)).toBe('全局默认')
  })
})

describe('SETTINGS-MODEL-002 空态与侧栏卡片元数据', () => {
  it('空态标题与说明均为非空诚实文案', () => {
    expect(SETTINGS_EMPTY.title.trim()).not.toBe('')
    expect(SETTINGS_EMPTY.description.trim()).not.toBe('')
  })

  it('侧栏三张卡片 id 唯一、标题非空；预览与改动卡片带空态文案，生效范围卡片走真实行', () => {
    const ids = ASIDE_CARDS.map((card) => card.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const card of ASIDE_CARDS) {
      expect(card.title.trim()).not.toBe('')
    }
    const preview = ASIDE_CARDS.find((card) => card.id === 'preview')
    const changes = ASIDE_CARDS.find((card) => card.id === 'changes')
    const scope = ASIDE_CARDS.find((card) => card.id === 'scope')
    expect(preview?.empty?.trim()).not.toBe('')
    expect(changes?.empty?.trim()).not.toBe('')
    expect(scope?.empty).toBeNull()
  })
})
