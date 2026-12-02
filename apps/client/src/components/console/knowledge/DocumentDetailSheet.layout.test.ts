// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import {
  api,
  firstPage,
  mountSheet,
  sheetSource,
  resetApi
} from './DocumentDetailSheet.test-harness'

describe('DOCCHUNK-001 文档详情分块 · 布局守卫', () => {
  beforeEach(resetApi)

  it('分块表头不吸顶：滚动时表头随内容滚走，避免与行错位', () => {
    const source = sheetSource()
    const headRule = source.match(/\.ctable thead th \{[\s\S]*?\}/)?.[0] ?? ''
    expect(headRule).not.toBe('')
    expect(headRule).not.toContain('sticky')
  })
  it('页签只占主列、侧栏跨页签行：右侧栏顶部与页签齐平，不被整行页签压到下面', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    // 页签必须与右侧栏同属一个网格容器，才能被 CSS 放进第 1 列第 1 行
    expect(wrapper.find('.sheet-b > .dtabs').exists()).toBe(true)
    // 主列与侧栏是 sheet-b 的直接网格项；中间不能再套一层容器，否则侧栏无法跨行
    expect(wrapper.find('.sheet-b > .doc-main').exists()).toBe(true)
    expect(wrapper.find('.sheet-b > .doc-side').exists()).toBe(true)

    const source = sheetSource()
    const bodyRule = source.match(/\.sheet-b \{[\s\S]*?\}/)?.[0] ?? ''
    expect(bodyRule).toContain('grid-template-columns')
    const sideRule = source.match(/\.doc-side \{[\s\S]*?\}/)?.[0] ?? ''
    expect(sideRule).toContain('grid-row: 1 / span 2')
    // v4 的原文档页同样保留右侧栏：与分块/版本同占第 1 列第 2 行，切页签版心不跳
    const origRule = source.match(/\.orig \{[\s\S]*?\}/)?.[0] ?? ''
    expect(origRule).toContain('grid-column: 1;')
    expect(origRule).not.toContain('1 / -1')
  })
  it('分块弹窗高度按视口收口、原文区不再被 300px 硬上限截断', () => {
    const source = sheetSource()
    const dialogRule = source.match(/\.cdialog \{[\s\S]*?\}/)?.[0] ?? ''
    expect(dialogRule).toContain('calc(100vh - 48px)')
    // 锁住「移除硬上限」这个意图：max-height 必须按视口算，不能退回写死的 760px
    const maxHeight = dialogRule.match(/max-height:[^;]+;/)?.[0] ?? ''
    expect(maxHeight).toContain('calc(100vh - 48px)')
    expect(maxHeight).not.toContain('760px')
    const rawRule = source.match(/\.cd-raw \{[\s\S]*?\}/)?.[0] ?? ''
    expect(rawRule).not.toContain('max-height: 300px')
  })
  it('分块弹窗字段值不截断：长指纹与长章节路径换行完整显示', () => {
    const source = sheetSource()
    const ddRule = source.match(/\.cd-facts-grid dd \{[\s\S]*?\}/)?.[0] ?? ''
    expect(ddRule).not.toBe('')
    expect(ddRule).not.toContain('text-overflow: ellipsis')
    expect(ddRule).not.toContain('white-space: nowrap')
  })
})
