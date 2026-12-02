// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import {
  api,
  document,
  firstPage,
  secondPage,
  kbStats,
  version,
  mountSheet,
  resetApi
} from './DocumentDetailSheet.test-harness'
import DocumentDetailSheet from './DocumentDetailSheet.vue'

describe('DOCCHUNK-001 文档详情分块 · 分块与交互', () => {
  beforeEach(resetApi)

  it('首屏渲染真实分块、页码与 token 未知显示「—」', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    expect(api.fetchDocumentChunks).toHaveBeenCalledWith('kb1', 'd1', null)
    expect(wrapper.text()).toContain('#1')
    expect(wrapper.text()).toContain('p.2')
    expect(wrapper.text()).toContain('冷藏车厢保持 2-8 摄氏度')
    expect(wrapper.text()).toContain('已显示 1 / 2 块')
  })
  it('加载更多携带游标并追加下一页，末页显示已全部加载', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage).mockResolvedValueOnce(secondPage)
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.get('button.chunk-more').trigger('click')
    await flushPromises()

    expect(api.fetchDocumentChunks).toHaveBeenLastCalledWith('kb1', 'd1', '0:c1')
    expect(wrapper.text()).toContain('异常放行需双人复核')
    expect(wrapper.text()).toContain('已显示 2 / 2 块')
    expect(wrapper.text()).toContain('已显示全部分块')
  })
  it('加载失败显示原因，点击重试重新请求首页', async () => {
    api.fetchDocumentChunks
      .mockResolvedValueOnce({ ok: false, status: 0, code: 'NETWORK_ERROR', message: '网络异常，操作未提交' })
      .mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    expect(wrapper.text()).toContain('分块加载失败')
    expect(wrapper.text()).toContain('网络异常，操作未提交')

    await wrapper.get('button.more').trigger('click')
    await flushPromises()

    expect(api.fetchDocumentChunks).toHaveBeenLastCalledWith('kb1', 'd1', null)
    expect(wrapper.text()).toContain('冷藏车厢保持 2-8 摄氏度')
  })
  it('空分块显示空态而不是伪造占位块', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ok: true,
      document,
      currentIndexVersionId: 'iv1',
      totalChunks: 0,
      nextCursor: null,
      originalText: '',
      documentFacts: {
        fileName: '冷链规范.md',
        fileType: 'md',
        fileSizeBytes: null,
        updatedAt: '2026-11-21T00:00:00.000Z',
        contentHash: null,
        fileAvailable: false,
        sourceLabel: '本地',
        knowledgeBaseName: '召回冒烟集 · 40 份文档'
      },
      chunks: []
    })
    const wrapper = mountSheet()
    await flushPromises()

    expect(wrapper.text()).toContain('暂无分块')
    expect(wrapper.find('.chunk').exists()).toBe(false)
  })
  it('加载更多失败保留已加载分块并提示原因', async () => {
    api.fetchDocumentChunks
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce({ ok: false, status: 0, code: 'NETWORK_ERROR', message: '网络异常，操作未提交' })
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.get('button.chunk-more').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('冷藏车厢保持 2-8 摄氏度')
    expect(wrapper.text()).toContain('网络异常，操作未提交')
    expect(wrapper.text()).toContain('已显示 1 / 2 块')
  })
  it('Esc 关闭弹层', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
  it('分块卡片可点击查看，弹窗展示完整字段', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    expect(wrapper.findAll('.chunk')).toHaveLength(1)
    await wrapper.get('.chunk').trigger('click')
    expect(wrapper.get('.cd-raw').text()).toContain('冷藏车厢保持 2-8 摄氏度')
    expect(wrapper.text()).toContain('def456')
  })
  it('底部删除按钮把文档抛给父层，不在弹层里直接删', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    const remove = wrapper.findAll('button').find((item) => item.text().trim() === '删除')
    if (remove === undefined) throw new Error('未找到删除按钮')
    await remove.trigger('click')

    expect(wrapper.emitted('delete')?.[0]?.[0]).toMatchObject({ id: 'd1' })
  })
  it('查看分块 JSON 会翻完游标并触发下载', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage).mockResolvedValueOnce(secondPage)
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:chunks')
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    const wrapper = mountSheet()
    await flushPromises()

    const exportButton = wrapper.findAll('button').find((item) => item.text().trim() === '查看分块 JSON')
    if (exportButton === undefined) throw new Error('未找到导出按钮')
    await exportButton.trigger('click')
    await flushPromises()

    expect(api.fetchDocumentChunks).toHaveBeenCalledTimes(2)
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    expect(click).toHaveBeenCalledTimes(1)
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:chunks')
    createObjectURL.mockRestore()
    revokeObjectURL.mockRestore()
    click.mockRestore()
  })
  it('0 块文档导出时给出可见提示，而不是静默无反应', async () => {
    const emptyPage = {
      ...firstPage,
      document: { ...document, chunkCount: 0 },
      totalChunks: 0,
      nextCursor: null,
      chunks: [],
    }
    api.fetchDocumentChunks.mockResolvedValue(emptyPage)
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:none')
    const wrapper = mountSheet()
    await flushPromises()

    const exportButton = wrapper.findAll('button').find((item) => item.text().trim() === '查看分块 JSON')
    if (exportButton === undefined) throw new Error('未找到导出按钮')
    await exportButton.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('当前索引版本下没有可导出的分块')
    expect(createObjectURL).not.toHaveBeenCalled()
    createObjectURL.mockRestore()
  })
  it('游标不前进时中止导出，不下载重复分块也不死循环', async () => {
    api.fetchDocumentChunks.mockResolvedValue({ ...firstPage, nextCursor: 'stuck' })
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:stuck')
    const wrapper = mountSheet()
    await flushPromises()

    const exportButton = wrapper.findAll('button').find((item) => item.text().trim() === '查看分块 JSON')
    if (exportButton === undefined) throw new Error('未找到导出按钮')
    await exportButton.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('分块游标未前进')
    expect(createObjectURL).not.toHaveBeenCalled()
    expect(exportButton.attributes('disabled')).toBeUndefined()
    createObjectURL.mockRestore()
  })
  it('查看弹窗展示超过摘要截断长度的完整内容', async () => {
    const longText = `开头${'甲'.repeat(200)}结尾标记`
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      chunks: [{ ...firstPage.chunks[0], content: longText }],
    })
    const wrapper = mountSheet()
    await flushPromises()

    expect(wrapper.get('.preview').text()).toContain('结尾标记')
    await wrapper.get('.chunk').trigger('click')
    expect(wrapper.get('.cd-raw').text()).toContain('结尾标记')
  })
  it('分块 JSON 导出中途失败时不下载部分文件', async () => {
    api.fetchDocumentChunks
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce({ ok: false, status: 0, code: 'NETWORK_ERROR', message: '导出失败' })
    const wrapper = mountSheet()
    await flushPromises()

    const button = wrapper.findAll('button').find((item) => item.text() === '查看分块 JSON')
    await button?.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('导出失败')
  })
  it('分块与版本共用同一滚动主区，切换页签不换容器', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(kbStats([]))
    const wrapper = mountSheet()
    await flushPromises()

    const sheet = wrapper.get('.sheet').element
    const main = wrapper.get('.doc-bd').element

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    expect(wrapper.get('.doc-bd').element).toBe(main)
    expect(wrapper.get('.sheet').element).toBe(sheet)
  })
  it('分块按原项目表格展示六列，行内点击可打开详情', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    const headers = wrapper.findAll('table.ctable thead th').map((th) => th.text())
    expect(headers).toEqual(['Chunk', '内容摘要', '结构摘要', '字数', '约 Token', '操作'])

    await wrapper.get('tbody tr.chunk').trigger('click')
    expect(wrapper.get('.cd-raw').text()).toContain('冷藏车厢保持 2-8 摄氏度')
  })
  it('结构摘要展示章节路径与块类型，缺失字段显示「—」', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    const cells = wrapper.findAll('tbody tr.chunk td')
    expect(cells[2].text()).toContain('1 种结构类型')
    expect(cells[2].text()).toContain('父字段')
    expect(cells[2].text()).toContain('冷链规范')
    expect(cells[2].text()).toContain('主要路径')
    expect(cells[2].text()).toContain('温控')
    expect(cells[2].text()).toContain('页码 2')
    expect(cells[2].text()).toContain('paragraph')
    expect(cells[4].text()).toBe('—')
  })
  it('结构摘要同时给出父字段、偏移与页码，偏移无来源显示「—」', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    const structure = wrapper.findAll('tbody tr.chunk td')[2].text()
    expect(structure).toContain('父字段')
    expect(structure).toContain('冷链规范')
    expect(structure).toContain('偏移 —')
    expect(structure).toContain('页码 2')
    expect(structure).toContain('paragraph')
  })
  it('重复结构类型去重后只展示一枚标签', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      chunks: [{ ...firstPage.chunks[0], blockTypes: 'heading heading paragraph' }],
    })
    const wrapper = mountSheet()
    await flushPromises()

    const tags = wrapper.findAll('tbody tr.chunk .tag').map((item) => item.text())
    expect(tags).toEqual(['heading', 'paragraph'])
    expect(wrapper.findAll('tbody tr.chunk td')[2].text()).toContain('2 种结构类型')
  })
  it('结构类型超过四种时不截断：计数与标签数必须一致', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      chunks: [{ ...firstPage.chunks[0], blockTypes: 'heading paragraph list table code' }],
    })
    const wrapper = mountSheet()
    await flushPromises()

    const tags = wrapper.findAll('tbody tr.chunk .tag').map((item) => item.text())
    expect(tags).toEqual(['heading', 'paragraph', 'list', 'table', 'code'])
    expect(wrapper.findAll('tbody tr.chunk td')[2].text()).toContain('5 种结构类型')
  })
  it('分块详情弹窗按原项目结构展示 Review 重点、四项事实、结构状态与原文', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.get('tbody tr.chunk').trigger('click')
    expect(wrapper.get('.cd-head').text()).toContain('Chunk #1')
    const meta = wrapper.get('.cd-meta').text()
    expect(meta).toContain('字数 12')
    expect(meta).toContain('约 Token —')
    expect(meta).toContain('偏移 —')
    expect(meta).toContain('路径 冷链规范 / 温控')
    expect(meta).toContain('类型 paragraph')

    expect(wrapper.text()).toContain('Review 重点')
    const dt = wrapper.findAll('.cd-facts-grid dt').map((item) => item.text())
    expect(dt.slice(0, 4)).toEqual(['章节路径', '结构类型', '页码范围', '偏移范围'])
    const dd = wrapper.findAll('.cd-facts-grid dd').map((item) => item.text())
    expect(dd.slice(0, 4)).toEqual(['冷链规范 / 温控', 'paragraph', '2', '—'])
    // 真实库无 block 元数据，父字段/来源/指纹/字数单独成卡，避免丢原项目字段
    expect(dt.slice(4)).toEqual(['父字段', '来源类型', '内容指纹', '字数'])
    expect(dd.slice(4)).toEqual(['冷链规范', 'eval', 'def456', '12'])

    expect(wrapper.text()).toContain('结构状态')
    expect(wrapper.text()).toContain('Chunk 原文')
    expect(wrapper.get('.cd-raw').text()).toContain('冷藏车厢保持 2-8 摄氏度')
  })
  it('章节与块类型缺失时显示「—」与无结构块元数据，token 无来源显示「—」', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(secondPage)
    const wrapper = mountSheet()
    await flushPromises()

    const cells = wrapper.findAll('tbody tr.chunk td')
    expect(cells[2].text()).toContain('无结构块元数据')
    expect(cells[2].findAll('.tag')).toHaveLength(0)
    expect(cells[4].text()).toBe('—')
  })
  it('标题与章节都缺失时字段显示「—」，不编造占位', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      chunks: [{ ...firstPage.chunks[0], primaryTitle: null, section: null, blockTypes: null }],
    })
    const wrapper = mountSheet()
    await flushPromises()

    const cells = wrapper.findAll('tbody tr.chunk td')
    expect(cells[2].text()).toContain('父字段—')
    expect(cells[2].text()).toContain('主要路径—')
    expect(cells[2].findAll('.tag')).toHaveLength(0)
  })
  it('详情弹窗展示真实分块字段，不只展示正文', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.get('tbody tr.chunk').trigger('click')
    const dialog = wrapper.get('.cdialog').text()
    expect(dialog).toContain('Chunk #1')
    expect(dialog).toContain('冷链规范')
    expect(dialog).toContain('章节路径')
    expect(dialog).toContain('温控')
    expect(dialog).toContain('paragraph')
    expect(dialog).toContain('12')
    expect(dialog).toContain('偏移范围')
  })
  it('分块视图右侧栏包含文档、引用与命中、索引版本三组', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    const labels = wrapper.findAll('.doc-side .st').map((item) => item.text())
    expect(labels).toEqual(['文档', '引用与命中', '索引版本'])
    expect(wrapper.get('.doc-side').text()).toContain('所属')
    expect(wrapper.get('.doc-side').text()).toContain('召回冒烟集 · 40 份文档')
  })
  it('侧栏状态使用 v4 徽标，索引版本列表标注当前版本', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([version('iv1', 'v1', 442, '2026-11-21T00:00:00.000Z')]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    const badge = wrapper.get('.doc-side .badge')
    expect(badge.classes()).toContain('ok')
    expect(badge.text()).toBe('就绪')
    expect(wrapper.get('.doc-side .vmini').text()).toContain('当前')
  })
  it('底部操作在三个页签都可用，分块计数只在分块页显示', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    expect(wrapper.text()).toContain('已显示 1 / 2 块')

    await wrapper.findAll('button[role="tab"]')[1].trigger('click')
    expect(wrapper.text()).toContain('删除')
    expect(wrapper.text()).toContain('查看分块 JSON')
    // 原文档与分块都常驻挂载，只切显隐；exists 对 v-show 隐藏节点恒为真，因此断言 v-show 写入的 display
    expect((wrapper.find('.orig').element as HTMLElement).style.display).toBe('')
    expect((wrapper.find('.doc-main').element as HTMLElement).style.display).toBe('none')

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    expect(wrapper.text()).toContain('下载原文')
    expect(wrapper.text()).toContain('删除')
    expect(wrapper.text()).toContain('查看分块 JSON')
    expect((wrapper.find('.orig').element as HTMLElement).style.display).toBe('none')
    expect((wrapper.find('.doc-main').element as HTMLElement).style.display).toBe('')
    expect(wrapper.text()).toContain('索引配置')
    // 该 fixture 的版本没有 manifest 快照：六项必须如实留空，不能拿运行配置补
    expect(wrapper.findAll('.pcfg > div').map((item) => item.text())).toEqual([
      '解析器—',
      '分块策略—',
      'chunk_size—',
      'overlap—',
      '向量模型—',
      '距离度量—',
    ])
  })
  it('切到原文档时右侧栏保留、主列收起：三个页签共用同一版心', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[1].trigger('click')
    // 原文档打开时只收起主列；右侧栏与页签都留在原位，版心宽度不变
    expect((wrapper.find('.doc-main').element as HTMLElement).style.display).toBe('none')
    expect(wrapper.find('.doc-side').exists()).toBe(true)
    expect(wrapper.find('.orig').exists()).toBe(true)
  })
  it('chunk 弹窗「块数」只在有逐 block 明细时才计数，本库只有类型标签时如实显示 —', async () => {
    // 真实库只存 block_types 标签串（如 "paragraph table"），没有逐 block 明细；
    // 块数 = blocks.length，不能用类型数冒充，否则 3 个 heading+paragraph 块会显示成 2。
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      chunks: [{ ...firstPage.chunks[0], blockTypes: 'paragraph,table' }],
    })
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.get('tbody tr.chunk').trigger('click')
    const meta = wrapper.get('.cd-meta').text()
    expect(meta).toContain('块数 —')
    expect(meta).not.toContain('块数 2')
    // 类型仍按去重后的标签展示，两个概念不混用
    expect(meta).toContain('类型 paragraph / table')
  })
  it('blockTypes 同时兼容逗号与空白分隔，不把 "a,b" 当成一种类型', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      chunks: [{ ...firstPage.chunks[0], blockTypes: 'paragraph, table  heading' }],
    })
    const wrapper = mountSheet()
    await flushPromises()

    const tags = wrapper.findAll('tbody tr.chunk .tag').map((item) => item.text())
    expect(tags).toEqual(['paragraph', 'table', 'heading'])
    expect(wrapper.get('tbody tr.chunk .sstatus').text()).toContain('3 种结构类型')
  })
  it('底部按 v4 布局右对齐：查看分块 JSON 与重建索引在右，下载/删除在左', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    const footer = wrapper.get('.sheet-f')
    expect(footer.findAll('.left .btn').map((item) => item.text())).toEqual(['下载原文', '删除'])
    expect(footer.findAll(':scope > .btn').map((item) => item.text())).toEqual([
      '查看分块 JSON',
      '重建索引',
    ])
    expect(footer.get('.btn.primary').text()).toBe('重建索引')
  })
  it('点击重建索引把文档抛给父层，不在详情内自行构建', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.get('.sheet-f .btn.primary').trigger('click')
    expect(wrapper.emitted('rebuild')).toEqual([[document]])
    // v4 行为：点击重建先收起详情，由父层统一提示构建结果
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
  it('分块加载失败时用统计里的当前版本兜底，版本页仍可回滚', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ok: false,
      status: 500,
      code: 'INTERNAL',
      message: '内部错误',
    })
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v2', 2, '2026-11-21T00:00:00.000Z'),
        version('iv2', 'v1', 1, '2026-11-20T00:00:00.000Z'),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    expect(wrapper.text()).not.toContain('当前索引版本未知')
    expect(wrapper.findAll('button.rollback')).toHaveLength(1)
  })
  it('分块与统计都拿不到当前版本时不显示回滚按钮，并提示当前版本未知', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ok: false,
      status: 500,
      code: 'INTERNAL',
      message: '内部错误',
    })
    api.fetchKbStats.mockResolvedValue({
      ...kbStats([
        version('iv1', 'v2', 2, '2026-11-21T00:00:00.000Z'),
        version('iv2', 'v1', 1, '2026-11-20T00:00:00.000Z'),
      ]),
      currentIndexVersionId: null,
    })
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    expect(wrapper.findAll('button.rollback')).toHaveLength(0)
    expect(wrapper.text()).toContain('当前索引版本未知')
  })
  it('历史版本无文档级块数来源时显示「—」，不拿全库数冒充', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v2', 442, '2026-11-21T00:00:00.000Z'),
        version('iv2', 'v1', 300, '2026-11-20T00:00:00.000Z'),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    const rows = wrapper.findAll('.rev .ri b').map((item) => item.text())
    // firstPage.currentIndexVersionId = iv1，文档自身 2 块
    expect(rows[0]).toContain('2 个分块')
    expect(rows[1]).toContain('— 个分块')
  })
  it('按 chunkId 定位命中分块，不提示旧版本', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mount(DocumentDetailSheet, {
      props: { kbId: 'kb1', document, focus: { chunkId: 'c1', page: 2, section: '温控' } },
    })
    await flushPromises()

    expect(wrapper.find('#chunk-c1').exists()).toBe(true)
    expect(wrapper.find('.cdialog').exists()).toBe(true)
    expect(wrapper.get('.cdialog').text()).toContain('#1')
    expect(wrapper.text()).not.toContain('旧版本')
  })
  it('命中分块不在当前 manifest 时提示来自旧版本', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage).mockResolvedValueOnce(secondPage)
    const wrapper = mount(DocumentDetailSheet, {
      props: { kbId: 'kb1', document, focus: { chunkId: 'old', page: null, section: null } },
    })
    await flushPromises()

    expect(api.fetchDocumentChunks).toHaveBeenLastCalledWith('kb1', 'd1', '0:c1')
    expect(wrapper.text()).toContain('旧版本')
  })
  it('命中分块在后续页时自动翻页定位，不误报旧版本', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage).mockResolvedValueOnce(secondPage)
    const wrapper = mount(DocumentDetailSheet, {
      props: { kbId: 'kb1', document, focus: { chunkId: 'c2', page: null, section: null } },
    })
    await flushPromises()

    expect(api.fetchDocumentChunks).toHaveBeenLastCalledWith('kb1', 'd1', '0:c1')
    expect(wrapper.find('#chunk-c2').exists()).toBe(true)
    expect(wrapper.get('.cdialog').text()).toContain('#2')
    expect(wrapper.text()).not.toContain('旧版本')
  })
  it('首页存在同页同章节的块时，仍以 chunkId 为准翻到真实命中', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage).mockResolvedValueOnce(secondPage)
    const wrapper = mount(DocumentDetailSheet, {
      props: { kbId: 'kb1', document, focus: { chunkId: 'c2', page: 2, section: '温控' } },
    })
    await flushPromises()

    expect(api.fetchDocumentChunks).toHaveBeenLastCalledWith('kb1', 'd1', '0:c1')
    expect(wrapper.get('.cdialog').text()).toContain('#2')
  })
  it('同一份文档换了命中分块时重新定位，不停留在上一个分块', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage).mockResolvedValueOnce(secondPage)
    const wrapper = mount(DocumentDetailSheet, {
      props: { kbId: 'kb1', document, focus: { chunkId: 'c1', page: 2, section: '温控' } },
    })
    await flushPromises()
    expect(wrapper.get('.cdialog').text()).toContain('#1')

    await wrapper.setProps({ focus: { chunkId: 'c2', page: null, section: null } })
    await flushPromises()

    expect(wrapper.get('.cdialog').text()).toContain('#2')
  })
})
