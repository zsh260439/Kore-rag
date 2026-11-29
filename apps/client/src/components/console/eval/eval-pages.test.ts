import { describe, expect, it } from 'vitest'
import { EVAL_PAGES } from './eval-nav'
import { PAGE_META, pageMeta } from './eval-pages'

describe('EVAL-PAGES-001 页面元数据覆盖', () => {
  it('13 个页面均有元数据，且标题与导航标签一致', () => {
    expect(Object.keys(PAGE_META)).toHaveLength(13)
    for (const page of EVAL_PAGES) {
      expect(pageMeta(page.id).title).toBe(page.label)
    }
  })

  it('页面标题按基准取值', () => {
    expect(pageMeta('dash').title).toBe('概览')
    expect(pageMeta('activity').title).toBe('活动')
    expect(pageMeta('todo').title).toBe('待办')
    expect(pageMeta('tasks').title).toBe('任务队列')
    expect(pageMeta('report').title).toBe('报告')
    expect(pageMeta('case').title).toBe('Case 审查')
    expect(pageMeta('config').title).toBe('配置版本')
    expect(pageMeta('index').title).toBe('索引版本')
    expect(pageMeta('prompt').title).toBe('Prompt 管理')
    expect(pageMeta('dataset').title).toBe('数据集')
    expect(pageMeta('docs').title).toBe('文档库')
    expect(pageMeta('cost').title).toBe('用量与账单')
    expect(pageMeta('price').title).toBe('单价表')
  })
})

describe('EVAL-PAGES-002 页头动作与真实数据声明', () => {
  it('每个页面至多一个主按钮，且动作文案非空', () => {
    for (const page of EVAL_PAGES) {
      const actions = pageMeta(page.id).actions
      expect(actions.filter((action) => action.kind === 'primary').length).toBeLessThanOrEqual(1)
      for (const action of actions) expect(action.label.trim()).not.toBe('')
    }
  })

  it('只有接真实知识域端点的 文档库/索引版本 声明为真实数据源', () => {
    const live = EVAL_PAGES.filter((page) => pageMeta(page.id).source === 'knowledge')
    expect(live.map((page) => page.id)).toEqual(['index', 'docs'])
    for (const page of EVAL_PAGES) {
      const source = pageMeta(page.id).source
      expect(source === 'knowledge' || source === 'pending').toBe(true)
    }
  })

  it('无真实端点的页面给出诚实空态标题与说明', () => {
    for (const page of EVAL_PAGES) {
      const meta = pageMeta(page.id)
      if (meta.source === 'pending') {
        expect(meta.emptyTitle.trim()).not.toBe('')
        expect(meta.emptyDescription.trim()).not.toBe('')
      }
    }
  })
})
