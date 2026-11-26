import { describe, expect, it } from 'vitest'
import { EVAL_SECTIONS, sectionById, type EvalSection } from './sections'

const EXPECTED: Array<[EvalSection, string]> = [
  ['dash', '总览'],
  ['tasks', '评测'],
  ['config', '配置'],
  ['dataset', '数据集']
]

describe('EVAL-SECTIONS-001 导航元数据', () => {
  it('按固定顺序定义四个 section，id 与标签一一对应', () => {
    expect(EVAL_SECTIONS.map((section) => section.id)).toEqual(EXPECTED.map(([id]) => id))
    expect(EVAL_SECTIONS.map((section) => section.label)).toEqual(EXPECTED.map(([, label]) => label))
  })

  it('section id 唯一，空态标题与说明均为非空文案', () => {
    const ids = EVAL_SECTIONS.map((section) => section.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const section of EVAL_SECTIONS) {
      expect(section.emptyTitle.trim()).not.toBe('')
      expect(section.emptyDescription.trim()).not.toBe('')
    }
  })

  it('sectionById 按 id 回查到对应元数据', () => {
    for (const [id, label] of EXPECTED) {
      expect(sectionById(id).id).toBe(id)
      expect(sectionById(id).label).toBe(label)
    }
  })
})
