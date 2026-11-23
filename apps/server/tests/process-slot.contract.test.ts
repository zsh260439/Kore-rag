import { describe, expect, it } from 'vitest'
import { resolveProcessSlot } from '@kore/share-type'

describe('PROC-SLOT 三态内核唯一事实源', () => {
  it('dots 仅在运行中且无 answer delta 时显示', () => {
    expect(resolveProcessSlot({ processKind: 'dots', running: true, hasAnswerDelta: false, hasNarrative: false })).toBe('dots')
    expect(resolveProcessSlot({ processKind: 'dots', running: false, hasAnswerDelta: false, hasNarrative: false })).toBe('hidden')
    expect(resolveProcessSlot({ processKind: 'dots', running: true, hasAnswerDelta: true, hasNarrative: false })).toBe('hidden')
  })

  it('template 有真实叙述才显示，无叙述不造假', () => {
    expect(resolveProcessSlot({ processKind: 'template', running: true, hasAnswerDelta: false, hasNarrative: true })).toBe('template')
    expect(resolveProcessSlot({ processKind: 'template', running: true, hasAnswerDelta: false, hasNarrative: false })).toBe('hidden')
  })

  it('reasoning 未接真实记录前恒 hidden，与运行状态无关', () => {
    expect(resolveProcessSlot({ processKind: 'reasoning', running: true, hasAnswerDelta: false, hasNarrative: true })).toBe('hidden')
    expect(resolveProcessSlot({ processKind: 'reasoning', running: false, hasAnswerDelta: true, hasNarrative: false })).toBe('hidden')
  })
})