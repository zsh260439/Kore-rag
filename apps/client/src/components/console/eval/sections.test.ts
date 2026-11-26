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

describe('EVAL-SECTIONS-002 页头动作与副标题', () => {
  it('每个 section 的动作按钮文案非空，且至多一个主按钮', () => {
    for (const section of EVAL_SECTIONS) {
      const primaries = section.actions.filter((action) => action.kind === 'primary')
      expect(primaries.length).toBeLessThanOrEqual(1)
      for (const action of section.actions) {
        expect(action.label.trim()).not.toBe('')
      }
    }
  })

  it('总览仅主按钮；评测与配置含次要+主按钮；数据集仅次要按钮', () => {
    const kinds = (id: EvalSection) => sectionById(id).actions.map((action) => action.kind)
    expect(kinds('dash')).toEqual(['primary'])
    expect(kinds('tasks')).toEqual(['outline', 'primary'])
    expect(kinds('config')).toEqual(['outline', 'primary'])
    expect(kinds('dataset')).toEqual(['outline'])
  })

  it('评测与配置页头带副标题，总览与数据集不带', () => {
    expect(sectionById('dash').sub).toBeUndefined()
    expect(sectionById('tasks').sub?.trim()).not.toBe('')
    expect(sectionById('config').sub?.trim()).not.toBe('')
    expect(sectionById('dataset').sub).toBeUndefined()
  })
})

describe('EVAL-SECTIONS-003 任务筛选 chips', () => {
  it('仅评测页定义筛选 chips，顺序为全部/运行中/成功/失败/已停止', () => {
    expect(sectionById('tasks').chips).toEqual(['全部', '运行中', '成功', '失败', '已停止'])
    expect(sectionById('dash').chips).toBeUndefined()
    expect(sectionById('config').chips).toBeUndefined()
    expect(sectionById('dataset').chips).toBeUndefined()
  })
})
