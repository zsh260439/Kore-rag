// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import {
  api,
  document,
  firstPage,
  mountSheet,
  sheetSource,
  resetApi
} from './DocumentDetailSheet.test-harness'
import DocumentDetailSheet from './DocumentDetailSheet.vue'

describe('DOCCHUNK-001 文档详情分块 · 原文档与预览', () => {
  beforeEach(resetApi)

  it('原文档页签展示文件信息与解析文本', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    const wrapper = mountSheet()
    await flushPromises()

    const tabs = wrapper.findAll('button[role="tab"]')
    await tabs[1].trigger('click')

    expect(wrapper.text()).toContain('文件名称')
    expect(wrapper.text()).toContain('冷链规范.md')
    expect(wrapper.text()).toContain('内容指纹')
    expect(wrapper.text()).toContain('abc123')
    expect(wrapper.text()).toContain('来源')
    expect(wrapper.text()).toContain('所属')
    expect(wrapper.text()).toContain('召回冒烟集 · 40 份文档')
    expect(wrapper.find('iframe').exists()).toBe(true)
  })

  it('文件大小按 KB 展示，无字节来源显示「—」', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      documentFacts: { ...firstPage.documentFacts, fileSizeBytes: 245235 },
    })
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[1].trigger('click')
    expect(wrapper.get('.facts').text()).toContain('239.5 KB')

    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      documentFacts: { ...firstPage.documentFacts, fileSizeBytes: null },
    })
    const empty = mountSheet()
    await flushPromises()
    await empty.findAll('button[role="tab"]')[1].trigger('click')
    expect(empty.get('.facts').text()).toContain('文件大小—')
  })

  it('原文档在加载失败时显示失败原因，不误报未落盘', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ok: false,
      status: 500,
      code: 'INTERNAL',
      message: '内部错误',
    })
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[1].trigger('click')
    expect(wrapper.text()).toContain('原文档加载失败')
    expect(wrapper.text()).toContain('内部错误')
  })

  it('原文件未落盘时用解析文本兜底预览，并明确标注不是原文件', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      documentFacts: { ...firstPage.documentFacts, fileAvailable: false, contentHash: null },
    })
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[1].trigger('click')
    expect(wrapper.text()).toContain('原文件未落盘')
    expect(wrapper.text()).toContain('冷藏车厢保持 2-8 摄氏度')
    expect(wrapper.find('iframe').exists()).toBe(false)
    expect(wrapper.find('.dl').exists()).toBe(false)
  })

  it('docx 原文档按文件类型走 docx 渲染器，不落到 iframe', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      document: { ...document, name: '联调大纲.docx', ext: 'docx' },
      documentFacts: { ...firstPage.documentFacts, fileName: '联调大纲.docx', fileType: 'docx' },
    })
    const wrapper = mount(DocumentDetailSheet, {
      props: { kbId: 'kb1', document: { ...document, name: '联调大纲.docx', ext: 'docx' } },
    })
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[1].trigger('click')
    expect(wrapper.find('.docx-shell').exists()).toBe(true)
    expect(wrapper.find('iframe').exists()).toBe(false)
  })

  it('docx 页面按容器宽度重排：不横向溢出，A4 页左右都不被裁', () => {
    const source = sheetSource()
    const shellRule = source.match(/\.docx-shell \{[\s\S]*?\}/)?.[0] ?? ''
    // 真正决定「不被裁」的是页宽规则：让页面按容器宽度重排，而不是溢出后靠滚动补救
    expect(shellRule).not.toContain('overflow-x: auto')
    expect(shellRule).toContain('overflow: auto')
    // 库把页宽写成内联 595.3pt；没有 !important 时容器窄于 A4 就会被居中裁掉两侧
    const pageRule = source.match(/\.docx-shell :deep\(\.docx-wrapper > section\.docx\) \{[\s\S]*?\}/)?.[0] ?? ''
    expect(pageRule).toContain('width: 100% !important')
  })

  it('docx 解析失败时给出可读提示，而不是留一块白板', async () => {
    const docxDocument = { ...document, name: '联调大纲.docx', ext: 'docx' }
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      document: docxDocument,
      documentFacts: { ...firstPage.documentFacts, fileName: '联调大纲.docx', fileType: 'docx' },
    })
    const wrapper = mount(DocumentDetailSheet, { props: { kbId: 'kb1', document: docxDocument } })
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[1].trigger('click')
    // 库只 emit error 不抛异常；不接就是静默白块，用户会以为「不支持 docx」
    wrapper.getComponent({ name: 'VueOfficeDocx' }).vm.$emit('error', new Error('bad zip'))
    await flushPromises()
    expect(wrapper.text()).toContain('DOCX 解析失败')
  })

  it('docx 切走再切回原文档时常驻挂载，不重建实例', async () => {
    api.fetchDocumentChunks.mockResolvedValue({
      ...firstPage,
      document: { ...document, name: '联调大纲.docx', ext: 'docx' },
      documentFacts: { ...firstPage.documentFacts, fileName: '联调大纲.docx', fileType: 'docx' },
    })
    const wrapper = mount(DocumentDetailSheet, {
      props: { kbId: 'kb1', document: { ...document, name: '联调大纲.docx', ext: 'docx' } },
    })
    await flushPromises()

    const tabs = wrapper.findAll('button[role="tab"]')
    await tabs[1].trigger('click')
    await flushPromises()
    expect(wrapper.find('.docx-shell').exists()).toBe(true)

    await tabs[0].trigger('click')
    await tabs[1].trigger('click')
    // 原文档常驻挂载：切走再切回仍是同一个节点，不重建、不重新请求
    expect(wrapper.find('.docx-shell').exists()).toBe(true)
    expect(wrapper.findAllComponents({ name: 'VueOfficeDocx' })).toHaveLength(1)
  })

  it('docx 直接按真实版面渲染，不叠加「正在排版」遮罩造成切换闪动', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce({
      ...firstPage,
      document: { ...document, name: '联调大纲.docx', ext: 'docx' },
      documentFacts: { ...firstPage.documentFacts, fileName: '联调大纲.docx', fileType: 'docx' },
    })
    const wrapper = mount(DocumentDetailSheet, {
      props: { kbId: 'kb1', document: { ...document, name: '联调大纲.docx', ext: 'docx' } },
    })
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[1].trigger('click')
    expect(wrapper.find('.docx-shell').exists()).toBe(true)
    expect(wrapper.find('.docx-pending').exists()).toBe(false)
    const source = sheetSource()
    expect(source).not.toContain('docx-pending')
    expect(source).not.toContain("'is-ready'")
  })
})
