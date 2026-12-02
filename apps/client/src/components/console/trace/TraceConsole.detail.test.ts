// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi, afterEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import {
  api,
  run,
  payload,
  payloadWithSubs,
  hit,
  payloadWithHits,
  mountConsole
} from './TraceConsole.test-harness'

describe('TRACE 列表交互/时间线/证据', () => {
describe('TRACE-UI-006 列表加载与搜索交互', () => {
  beforeEach(() => {
    api.fetchRuns.mockResolvedValue({
      ok: true,
      runs: [run('run-1', '第一问'), run('run-2', '第二问')],
      dropped: 0,
    })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payload('run-1') })
  })

  afterEach(() => {
    vi.clearAllMocks()
    document.body.innerHTML = ''
  })

  it('首屏显示加载中，数据到达后移除', async () => {
    const wrapper = mountConsole()
    expect(wrapper.text()).toContain('加载中…')

    await flushPromises()

    expect(wrapper.text()).not.toContain('加载中…')
    expect(wrapper.find('[data-run-id="run-1"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('筛选无结果时显示「没有匹配的运行」，不残留旧行', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    await wrapper.find('aside[aria-label="运行列表"] input').setValue('库里没有的词')

    expect(wrapper.text()).toContain('没有匹配的运行')
    expect(wrapper.findAll('[data-run-id]')).toHaveLength(0)
    wrapper.unmount()
  })

  it('Esc 清空搜索并恢复全部结果', async () => {
    const wrapper = mountConsole()
    await flushPromises()
    const input = wrapper.find('aside[aria-label="运行列表"] input')
    await input.setValue('库里没有的词')
    expect(wrapper.findAll('[data-run-id]')).toHaveLength(0)

    await input.trigger('keydown', { key: 'Escape' })

    expect((input.element as HTMLInputElement).value).toBe('')
    expect(wrapper.findAll('[data-run-id]')).toHaveLength(2)
    wrapper.unmount()
  })

  it('回车打开当前筛选结果的第一条，而不是列表全局第一条', async () => {
    const wrapper = mountConsole()
    await flushPromises()
    api.fetchRunDetail.mockClear()

    const input = wrapper.find('aside[aria-label="运行列表"] input')
    await input.setValue('第二问')
    await input.trigger('keydown', { key: 'Enter' })
    await flushPromises()

    expect(api.fetchRunDetail).toHaveBeenCalledWith('run-2')
    expect(wrapper.find('[data-run-id="run-2"]').attributes('aria-current')).toBe('true')
    wrapper.unmount()
  })

  it('列表按开始时间倒序，默认选中最新一条', async () => {
    api.fetchRuns.mockResolvedValue({
      ok: true,
      runs: [
        { ...run('run-old', '旧问题'), startedAt: '2026-11-26T09:00:00.000Z' },
        { ...run('run-new', '新问题'), startedAt: '2026-11-26T11:00:00.000Z' },
      ],
      dropped: 0,
    })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payload('run-new') })

    const wrapper = mountConsole()
    await flushPromises()

    expect(wrapper.findAll('[data-run-id]')[0].attributes('data-run-id')).toBe('run-new')
    expect(api.fetchRunDetail).toHaveBeenCalledWith('run-new')
    wrapper.unmount()
  })
})

describe('TRACE-UI-007 时间线键盘导航', () => {
  beforeEach(() => {
    api.fetchRuns.mockResolvedValue({ ok: true, runs: [run('run-1', '第一问')], dropped: 0 })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payloadWithSubs('run-1') })
  })

  afterEach(() => {
    vi.clearAllMocks()
    document.body.innerHTML = ''
  })

  const selected = (wrapper: ReturnType<typeof mountConsole>) =>
    wrapper.find('.tl-row.bg-soft, .tl-sub.bg-soft').attributes('data-span-key')

  const focusRow = async (wrapper: ReturnType<typeof mountConsole>, key: string) => {
    const row = wrapper.find(`[data-span-key="${key}"]`)
    ;(row.element as HTMLElement).focus()
    await flushPromises()
    return row
  }

  it('Enter / Space 选中当前聚焦行', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    await wrapper.find('[data-span-key="1"]').trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(selected(wrapper)).toBe('1')

    await wrapper.find('[data-span-key="0"]').trigger('keydown', { key: ' ' })
    await flushPromises()
    expect(selected(wrapper)).toBe('0')
    wrapper.unmount()
  })

  it('上下键在阶段与子步骤之间移动并接管焦点', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    const first = await focusRow(wrapper, '0')
    await first.trigger('keydown', { key: 'ArrowDown' })
    await flushPromises()
    expect(selected(wrapper)).toBe('0.0')
    expect(document.activeElement).toBe(wrapper.find('[data-span-key="0.0"]').element)

    const sub = await focusRow(wrapper, '0.0')
    await sub.trigger('keydown', { key: 'ArrowDown' })
    await flushPromises()
    expect(selected(wrapper)).toBe('1')
    expect(document.activeElement).toBe(wrapper.find('[data-span-key="1"]').element)

    const last = await focusRow(wrapper, '1')
    await last.trigger('keydown', { key: 'ArrowUp' })
    await flushPromises()
    expect(selected(wrapper)).toBe('0.0')
    expect(document.activeElement).toBe(wrapper.find('[data-span-key="0.0"]').element)
    wrapper.unmount()
  })

  it('右键进子步骤，左键回父阶段', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    const parent = await focusRow(wrapper, '0')
    await parent.trigger('keydown', { key: 'ArrowRight' })
    await flushPromises()
    expect(selected(wrapper)).toBe('0.0')
    expect(document.activeElement).toBe(wrapper.find('[data-span-key="0.0"]').element)

    const sub = await focusRow(wrapper, '0.0')
    await sub.trigger('keydown', { key: 'ArrowLeft' })
    await flushPromises()
    expect(selected(wrapper)).toBe('0')
    expect(document.activeElement).toBe(wrapper.find('[data-span-key="0"]').element)
    wrapper.unmount()
  })

  it('越界的上下左右不移动选中，也不夺走焦点', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    const first = await focusRow(wrapper, '0')
    await first.trigger('keydown', { key: 'ArrowUp' })
    await flushPromises()
    expect(selected(wrapper)).toBe('0')
    expect(document.activeElement).toBe(first.element)

    const last = await focusRow(wrapper, '1')
    await last.trigger('keydown', { key: 'ArrowDown' })
    await flushPromises()
    expect(selected(wrapper)).toBe('0')
    expect(document.activeElement).toBe(last.element)

    const sub = await focusRow(wrapper, '0.0')
    await sub.trigger('keydown', { key: 'ArrowRight' })
    await flushPromises()
    expect(selected(wrapper)).toBe('0')
    expect(document.activeElement).toBe(sub.element)

    const parent = await focusRow(wrapper, '0')
    await parent.trigger('keydown', { key: 'ArrowLeft' })
    await flushPromises()
    expect(selected(wrapper)).toBe('0')
    expect(document.activeElement).toBe(parent.element)
    wrapper.unmount()
  })
})

describe('TRACE-UI-008 减弱动效', () => {
  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('prefers-reduced-motion 时不启动指标滚动，直接显示真实值', async () => {
    api.fetchRuns.mockResolvedValue({ ok: true, runs: [run('run-1', '第一问')], dropped: 0 })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payload('run-1') })
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.push(callback)
      return frames.length
    })
    vi.stubGlobal('cancelAnimationFrame', () => undefined)
    const matchMedia = vi.fn(() => ({ matches: true }))
    vi.stubGlobal('matchMedia', matchMedia)

    const wrapper = mountConsole()
    await flushPromises()

    const settled = wrapper.findAll('.mx-i .v').map((node) => node.text())
    expect(settled[0]).toBe('0.12s')
    expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)')

    // 虚拟列表自身也用 rAF；在动画中段推进所有帧。若 reduced-motion 分支失效，
    // 指标会被改成中间值（约 20%），这里就会失败。
    for (const frame of frames.splice(0)) frame(performance.now() + 100)
    await flushPromises()

    expect(wrapper.findAll('.mx-i .v').map((node) => node.text())).toEqual(settled)
    wrapper.unmount()
  })
})

describe('TRACE-UI-009 命中片段与证据原文', () => {
  beforeEach(() => {
    api.fetchRuns.mockResolvedValue({ ok: true, runs: [run('run-1', '第一问')], dropped: 0 })
    api.fetchRunDetail.mockResolvedValue({ ok: true, status: 'ok', payload: payloadWithHits('run-1') })
  })

  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  const sheet = () => document.body.querySelector('[data-trace-evidence]')

  it('未保留片段有灰色底纹，保留片段没有', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    const rows = wrapper.findAll('.hit-row')
    expect(rows[0].classes()).not.toContain('hit-off')
    expect(rows[1].classes()).toContain('hit-off')
    wrapper.unmount()
  })

  it('点击片段打开证据原文：真实文档、页码、定位与正文', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    await wrapper.findAll('.hit-row')[1].trigger('click')
    await flushPromises()

    const panel = sheet()
    expect(panel).not.toBeNull()
    const text = panel!.textContent?.replace(/\s+/g, ' ') ?? ''
    expect(text).toContain('证据原文')
    expect(text).toContain('规格.docx')
    expect(text).toContain('第 2 页')
    expect(text).toContain('第 2 节')
    expect(text).toContain('chunk-2')
    expect(text).toContain('revision rev-1')
    expect(text).toContain('片段正文 2')
    wrapper.unmount()
  })

  it('详情头不再渲染用户名与工作区两个占位小字', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    const meta = wrapper.find('.tr-meta')
    expect(meta.exists()).toBe(true)
    expect(meta.text()).not.toContain('local-user')
    expect(meta.text()).not.toContain('Kore-Rag')
    expect(wrapper.find('[data-trace-model]').text()).toBe('qwen-max')
    wrapper.unmount()
  })

  it('详情头 model 缺失时渲染「—」，不把占位符当模型名', async () => {
    api.fetchRunDetail.mockResolvedValue({
      ok: true,
      status: 'ok',
      payload: { ...payload('run-1'), trace: { ...payload('run-1').trace, model: null } },
    })
    const wrapper = mountConsole()
    await flushPromises()

    expect(wrapper.find('[data-trace-model]').text()).toBe('—')
    wrapper.unmount()
  })

  it('大屏展示检索明细：检索耗时、通道命中与丢弃构成', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    const rows = [...wrapper.findAll('[data-trace-retrieval] .iv')].map((row) => row.text())
    expect(rows.join('\n')).toContain('检索耗时')
    expect(rows.join('\n')).toContain('264ms')
    expect(rows.join('\n')).toContain('BM25 命中')
    expect(rows.join('\n')).toContain('向量命中')
    expect(rows.join('\n')).toContain('去重')
    wrapper.unmount()
  })

  it('证据原文高亮命中的确定性字段，未命中片段不高亮', async () => {
    const wrapper = mountConsole()
    await flushPromises()
    await wrapper.findAll('.hit-row')[1].trigger('click')
    await flushPromises()

    const marks = [...document.body.querySelectorAll('[data-trace-evidence-text] mark')]
    expect(marks.length).toBeGreaterThan(0)
    expect(marks.map((mark) => mark.textContent)).toContain('第 2 节')

    // 定位区的页码、document / revision 也是确定性字段，必须高亮而不是灰字。
    const locate = document.body.querySelector('[data-trace-evidence-locate]')
    expect(locate?.querySelectorAll('mark').length).toBe(4)
    expect(locate?.textContent).toContain('doc-2')
    expect(locate?.textContent).toContain('rev-1')
    wrapper.unmount()
  })

  it('正文与定位区使用各自基准高亮，不互相借用样式类', async () => {
    const wrapper = mountConsole()
    await flushPromises()
    await wrapper.findAll('.hit-row')[0].trigger('click')
    await flushPromises()

    const textMark = document.body.querySelector('[data-trace-evidence-text] mark')
    const locateMark = document.body.querySelector('[data-trace-evidence-locate] mark')
    expect(textMark?.classList.contains('ev-hl-text')).toBe(true)
    expect(textMark?.classList.contains('ev-hl')).toBe(false)
    expect(locateMark?.classList.contains('ev-hl')).toBe(true)
    expect(locateMark?.classList.contains('ev-hl-text')).toBe(false)
    wrapper.unmount()
  })

  it('证据原文不再渲染「文档正文由知识库模块提供」这类说明小字', async () => {
    const wrapper = mountConsole()
    await flushPromises()
    await wrapper.findAll('.hit-row')[0].trigger('click')
    await flushPromises()

    expect(sheet()).not.toBeNull()
    const text = sheet()?.textContent?.replace(/\s+/g, ' ') ?? ''
    expect(text).not.toContain('文档正文由知识库模块提供')
    expect(text).not.toContain('入口由集成层接入后')
    wrapper.unmount()
  })

  it('Enter / Space 也能打开证据原文', async () => {
    const wrapper = mountConsole()
    await flushPromises()

    await wrapper.findAll('.hit-row')[0].trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(sheet()).not.toBeNull()

    document.body.querySelector<HTMLElement>('[aria-label="关闭"]')?.click()
    await flushPromises()
    expect(sheet()).toBeNull()

    await wrapper.findAll('.hit-row')[0].trigger('keydown', { key: ' ' })
    await flushPromises()
    expect(sheet()).not.toBeNull()
    wrapper.unmount()
  })

  it('复制片段写入真实正文并提示', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const wrapper = mountConsole()
    await flushPromises()
    await wrapper.findAll('.hit-row')[0].trigger('click')
    await flushPromises()

    const copy = [...document.body.querySelectorAll('button')].find((button) => button.textContent.trim() === '复制片段')
    copy?.click()
    await flushPromises()

    expect(writeText).toHaveBeenCalledWith('片段正文 1，阈值 4 小时。')
    expect(api.push).toHaveBeenCalledWith('片段已复制')
    wrapper.unmount()
  })

  it('「在文档中打开」携带真实 chunk 定位并交给父级', async () => {
    const wrapper = mountConsole({ canOpenDocument: true })
    await flushPromises()
    await wrapper.findAll('.hit-row')[1].trigger('click')
    await flushPromises()

    const open = [...document.body.querySelectorAll('button')].find(
      (button) => button.textContent.trim() === '在文档中打开',
    ) as HTMLButtonElement | undefined

    expect(open?.disabled).toBe(false)
    open?.click()
    await flushPromises()

    expect(wrapper.emitted('openDocument')?.[0]?.[0]).toMatchObject({
      documentId: 'doc-2',
      chunkId: 'chunk-2',
      revisionId: 'rev-1',
      doc: '规格.docx',
      page: 2,
      section: '第 2 节',
      text: '片段正文 2，第 2 节规定阈值 4 小时。',
    })
    wrapper.unmount()
  })

  it('父级未接入文档入口时禁用按钮并说明原因，不留死按钮', async () => {
    const wrapper = mountConsole()
    await flushPromises()
    await wrapper.findAll('.hit-row')[1].trigger('click')
    await flushPromises()

    const open = document.body.querySelector<HTMLButtonElement>('[data-trace-open-document]')
    expect(open?.disabled).toBe(true)
    expect(open?.title).toContain('集成层接入')
    open?.click()
    await flushPromises()
    expect(wrapper.emitted('openDocument')).toBeUndefined()
    wrapper.unmount()
  })

  it('剪贴板被拒绝时给出失败提示，不留下未处理异常', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'))
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const wrapper = mountConsole()
    await flushPromises()
    await wrapper.findAll('.hit-row')[0].trigger('click')
    await flushPromises()

    const copy = [...document.body.querySelectorAll('button')].find((button) => button.textContent.trim() === '复制片段')
    copy?.click()
    await flushPromises()

    expect(api.push).toHaveBeenCalledWith('复制失败，请手动选择文本')
    wrapper.unmount()
  })

  it('score / matchedBy / 文档标识缺失时显示「—」且不渲染命中标签', async () => {
    api.fetchRunDetail.mockResolvedValue({
      ok: true,
      status: 'ok',
      payload: {
        ...payload('run-1'),
        hits: [
          {
            ...hit(4, true),
            ce: null,
            rrf: null,
            matchedBy: [],
            documentId: '',
            chunkId: '',
            revisionId: '',
          },
        ],
      },
    })
    const wrapper = mountConsole({ canOpenDocument: true })
    await flushPromises()
    await wrapper.findAll('.hit-row')[0].trigger('click')
    await flushPromises()

    const text = sheet()?.textContent?.replace(/\s+/g, ' ') ?? ''
    expect(text).toContain('score —')
    expect(text).toContain('document — · revision —')
    expect(document.body.querySelector('[data-trace-evidence-chunk]')?.textContent?.trim()).toBe('—')
    expect(text).not.toContain('命中')

    // 缺失的 documentId / revisionId 不能被包成 mark，否则「—」会被当成确定性字段标亮。
    const locateMarks = [...document.body.querySelectorAll('[data-trace-evidence-locate] mark')].map((mark) =>
      mark.textContent.trim(),
    )
    expect(locateMarks).not.toContain('—')

    const open = document.body.querySelector<HTMLButtonElement>('[data-trace-open-document]')
    expect(open?.disabled).toBe(true)
    expect(open?.title).toContain('缺少文档定位')
    open?.click()
    await flushPromises()
    expect(wrapper.emitted('openDocument')).toBeUndefined()
    wrapper.unmount()
  })

  it('缺少正文、页码、章节时显示「—」，不编造也不高亮占位符', async () => {
    api.fetchRunDetail.mockResolvedValue({
      ok: true,
      status: 'ok',
      payload: {
        ...payload('run-1'),
        hits: [{ ...hit(3, false), page: null, section: null, text: '' }],
      },
    })
    const wrapper = mountConsole()
    await flushPromises()
    await wrapper.findAll('.hit-row')[0].trigger('click')
    await flushPromises()

    const text = sheet()?.textContent?.replace(/\s+/g, ' ') ?? ''
    expect(text).toContain('第 — 页')
    expect(text).not.toContain('undefined')

    // 正文与章节为空时必须真的渲染占位符，而不是留空或渲染 undefined。
    const body = document.body.querySelector('[data-trace-evidence-text]')
    expect(body?.textContent?.trim()).toBe('—')
    const locate = document.body.querySelector('[data-trace-evidence-locate]')
    expect(locate?.textContent).toContain('p.—')
    expect(locate?.textContent).toContain('document doc-3 · revision rev-1')

    // 缺失的页码 / 章节不能包成高亮，否则「—」会被当成确定性字段标亮。
    const locateMarks = [...(locate?.querySelectorAll('mark') ?? [])].map((mark) => mark.textContent.trim())
    expect(locateMarks).toEqual(['doc-3', 'rev-1'])
    expect(locateMarks).not.toContain('—')
    wrapper.unmount()
  })
})
})

