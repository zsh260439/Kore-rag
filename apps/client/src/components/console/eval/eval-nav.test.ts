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
  it('一级分区按工作流收敛为 评测/资产/成本/更多', () => {
    expect(EVAL_GROUPS.map((group) => group.label)).toEqual(['评测', '资产', '成本', '更多'])
  })

  it('一级导航 id 唯一，且每组的子页至少一项', () => {
    const ids = EVAL_GROUPS.map((group) => group.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const group of EVAL_GROUPS) {
      expect(pagesOfGroup(group.id).length).toBeGreaterThan(0)
    }
  })

  it('二级页签按工作流铺开 13 个页面', () => {
    expect(pagesOfGroup('tasks').map((page) => page.label)).toEqual([
      '概览',
      '任务队列',
      '报告',
      'Case 审查'
    ])
    expect(pagesOfGroup('assets').map((page) => page.label)).toEqual([
      '配置版本',
      '索引版本',
      'Prompt 管理',
      '数据集',
      '文档库'
    ])
    expect(pagesOfGroup('cost').map((page) => page.label)).toEqual(['用量与账单', '单价表'])
    expect(pagesOfGroup('more').map((page) => page.label)).toEqual(['活动', '待办'])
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
    expect(groups).toHaveLength(4)
  })
})
