import { describe, expect, it } from 'vitest'
import {
  EVAL_GROUPS,
  EVAL_PAGES,
  groupOf,
  pageById,
  pagesOfGroup,
  type EvalGroupId,
  type EvalPageId,
} from './eval-nav'

describe('EVAL-NAV-001 两级导航结构', () => {
  it('左侧一级导航按基准顺序为 总览/评测/配置/数据集/成本', () => {
    expect(EVAL_GROUPS.map((group) => group.label)).toEqual(['总览', '评测', '配置', '数据集', '成本'])
  })

  it('一级导航 id 唯一，且每组的子页至少一项', () => {
    const ids = EVAL_GROUPS.map((group) => group.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const group of EVAL_GROUPS) {
      expect(pagesOfGroup(group.id).length).toBeGreaterThan(0)
    }
  })

  it('二级页签按基准顺序铺开 13 个页面', () => {
    expect(pagesOfGroup('dash').map((page) => page.label)).toEqual(['概览', '活动', '待办'])
    expect(pagesOfGroup('tasks').map((page) => page.label)).toEqual(['任务队列', '报告', 'Case 审查'])
    expect(pagesOfGroup('config').map((page) => page.label)).toEqual([
      '配置版本',
      '索引版本',
      'Prompt 管理',
    ])
    expect(pagesOfGroup('dataset').map((page) => page.label)).toEqual(['数据集', '文档库'])
    expect(pagesOfGroup('cost').map((page) => page.label)).toEqual(['用量与账单', '单价表'])
  })

  it('每个页面归属唯一的组，且 groupOf/pageById 互相一致', () => {
    const ids = EVAL_PAGES.map((page) => page.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.length).toBe(13)
    for (const page of EVAL_PAGES) {
      expect(groupOf(page.id)).toBe(page.group)
      expect(pageById(page.id)).toBe(page)
    }
  })

  it('页面 id 联合类型覆盖全部页面，未知 id 无兜底分支', () => {
    const typed: EvalPageId[] = EVAL_PAGES.map((page) => page.id)
    expect(typed).toHaveLength(13)
    const groups: EvalGroupId[] = EVAL_GROUPS.map((group) => group.id)
    expect(groups).toHaveLength(5)
  })
})
