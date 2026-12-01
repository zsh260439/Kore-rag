// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import {
  DEFAULT_RUNTIME_SETTINGS,
  RUNTIME_SETTING_FIELDS,
  RUNTIME_SETTING_FIELD_MAP,
} from '@kore/share-type'
import SettingsConsole from './SettingsConsole.vue'

const api = vi.hoisted(() => ({
  fetchSettings: vi.fn(),
  saveSettings: vi.fn(),
  fetchKnowledgeBases: vi.fn(),
  push: vi.fn(),
}))

vi.mock('@/api/settings', () => ({
  fetchSettings: api.fetchSettings,
  saveSettings: api.saveSettings,
}))
vi.mock('@/api/knowledge', () => ({ fetchKnowledgeBases: api.fetchKnowledgeBases }))
vi.mock('@/composables/use-toast', () => ({ useToast: () => ({ push: api.push }) }))
vi.mock('@/components/ui/AppIcon.vue', () => ({ default: { template: '<i />' } }))
vi.mock('../ModuleShell.vue', () => ({ default: { template: '<main><slot /></main>' } }))

const state = (overrides: Record<string, unknown> = {}) => ({
  ok: true,
  scope: 'global',
  values: { ...DEFAULT_RUNTIME_SETTINGS },
  global: { ...DEFAULT_RUNTIME_SETTINGS },
  override: null,
  version: 1,
  updatedAt: '2026-11-29T08:00:00.000Z',
  ...overrides,
})

function mountPage() {
  return mount(SettingsConsole, {
    global: {
      config: {
        errorHandler: (error) => {
          throw error
        },
      },
    },
  })
}

async function mountLoaded() {
  api.fetchSettings.mockResolvedValue(state())
  const wrapper = mountPage()
  await flushPromises()
  return wrapper
}

function buttonByText(wrapper: ReturnType<typeof mountPage>, text: string) {
  const button = wrapper.findAll('button').find((item) => item.text().trim() === text)
  if (button === undefined) throw new Error(`未找到按钮：${text}`)
  return button
}

beforeEach(() => {
  api.fetchSettings.mockReset()
  api.saveSettings.mockReset()
  api.fetchKnowledgeBases.mockReset()
  api.push.mockReset()
  api.fetchKnowledgeBases.mockResolvedValue({
    ok: true,
    knowledgeBases: [
      { id: 'kb-1', name: '冷链规范', description: null, status: 'active', createdAt: '', updatedAt: '' },
    ],
  })
})

describe('SETTINGS-PAGE-001 字段渲染', () => {
  it('按 v4 渲染四组 21 项，不出现 Demo stream 参数', async () => {
    const wrapper = await mountLoaded()
    const text = wrapper.text()

    expect(wrapper.findAll('[data-setting-tab]')).toHaveLength(4)
    expect(wrapper.findAll('[data-setting-field]')).toHaveLength(21)
    expect(text).not.toContain('stream.')
    expect(text).not.toContain('暂无可配置项')
    expect(text).toContain('回答片段数')
    expect(text).toContain('扫描件 OCR')
  })

  it('未生效字段标注生效边界，Agent 组明确写 Agentic 冻结', async () => {
    const wrapper = await mountLoaded()
    await wrapper.find('[data-setting-tab="chunking"]').trigger('click')
    // 长度四项已接入切块；OCR 三项已接入解析，地址与模型留空回落环境
    expect(wrapper.text()).toContain('上传与重建索引时读取')
    expect(wrapper.text()).toContain('地址与模型留空则回落环境变量')

    await wrapper.find('[data-setting-tab="agent"]').trigger('click')
    expect(wrapper.text()).toContain('Agentic 已冻结，当前 RAG 固定单 attempt')
  })

  it('读取失败时显示可重试的失败态，不渲染默认值冒充真实配置', async () => {
    api.fetchSettings.mockResolvedValue(null)
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('读取失败')
    expect(wrapper.findAll('[data-setting-field]')).toHaveLength(0)
    expect(buttonByText(wrapper, '重新读取').exists()).toBe(true)
  })

  it('从未发布时头部显示「尚未发布」，不伪造更新时间', async () => {
    api.fetchSettings.mockResolvedValue(state({ version: 0, updatedAt: null }))
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('版本 v0')
    expect(wrapper.text()).toContain('尚未发布')
  })
})

describe('SETTINGS-PAGE-002 编辑与保存', () => {
  it('CFG-04/CFG-05：联动预览用真实候选数与上下文预算，token 标为估算', async () => {
    const wrapper = await mountLoaded()

    expect(wrapper.text()).toContain('单次召回候选')
    expect(wrapper.text()).toContain('24 条')
    expect(wrapper.text()).toContain('5.6k 字')
    expect(wrapper.text()).toContain('3.7k tok')
    expect(wrapper.text()).toContain('估算')

    await wrapper.find('[data-setting-input="retrieval.workspaceTopK"]').setValue('12')
    expect(wrapper.text()).toContain('72 条')
    expect(wrapper.text()).toContain('12 / 72')
  })

  it('改动后分组标签亮蓝点、右侧列出前后值，保存提交全量 values', async () => {
    api.saveSettings.mockResolvedValue(
      state({ version: 2, values: { ...DEFAULT_RUNTIME_SETTINGS, 'retrieval.workspaceTopK': 6 } }),
    )
    const wrapper = await mountLoaded()

    const input = wrapper.find('[data-setting-input="retrieval.workspaceTopK"]')
    await input.setValue('6')

    expect(wrapper.find('[data-setting-tab="retrieval"]').attributes('data-dirty')).toBe('true')
    expect(wrapper.text()).toContain('回答片段数')
    const change = wrapper.find('[data-change-key="retrieval.workspaceTopK"]')
    expect(change.text()).toContain('4')
    expect(change.text()).toContain('6')

    await buttonByText(wrapper, '保存').trigger('click')
    await flushPromises()

    expect(api.saveSettings).toHaveBeenCalledTimes(1)
    const [, values] = api.saveSettings.mock.calls[0]
    expect(values['retrieval.workspaceTopK']).toBe(6)
    expect(wrapper.text()).toContain('已保存')
  })

  it('数字失焦按范围夹紧，空值回落默认值', async () => {
    const wrapper = await mountLoaded()
    const input = wrapper.find('[data-setting-input="retrieval.workspaceTopK"]')

    await input.setValue('99')
    await input.trigger('blur')
    expect((input.element as HTMLInputElement).value).toBe('12')

    await input.setValue('')
    await input.trigger('blur')
    expect((input.element as HTMLInputElement).value).toBe('4')
  })

  it('保存失败保留服务端原因，draft 不清空', async () => {
    api.saveSettings.mockResolvedValue({
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: 'retrieval.workspaceTopK 不能大于 12',
    })
    const wrapper = await mountLoaded()

    await wrapper.find('[data-setting-input="retrieval.workspaceTopK"]').setValue('6')
    await buttonByText(wrapper, '保存').trigger('click')
    await flushPromises()

    expect(api.push).toHaveBeenCalledWith('保存失败：retrieval.workspaceTopK 不能大于 12')
    expect(
      (wrapper.find('[data-setting-input="retrieval.workspaceTopK"]').element as HTMLInputElement)
        .value,
    ).toBe('6')
  })

  it('文本字段失焦只去空白，不会被数字收敛清空', async () => {
    const wrapper = await mountLoaded()
    const input = wrapper.find('[data-setting-input="llm.model"]')

    await input.setValue('  qwen3  ')
    await input.trigger('blur')

    expect((input.element as HTMLInputElement).value).toBe('qwen3')
  })

  it('数字框聚焦即全选，改一位不用三击（ISSUE-31）', async () => {
    const wrapper = await mountLoaded()
    const input = wrapper.find('[data-setting-input="retrieval.workspaceTopK"]')
    const select = vi.spyOn(input.element as HTMLInputElement, 'select')

    await input.trigger('focus')

    expect(select).toHaveBeenCalledTimes(1)
  })

  it('文本框聚焦不触发全选', async () => {
    const wrapper = await mountLoaded()
    const input = wrapper.find('[data-setting-input="llm.model"]')
    const select = vi.spyOn(input.element as HTMLInputElement, 'select')

    await input.trigger('focus')

    expect(select).not.toHaveBeenCalled()
  })

  it('布尔开关切换后计入 dirty，保存提交反转后的布尔值', async () => {
    api.saveSettings.mockResolvedValue(
      state({ version: 2, values: { ...DEFAULT_RUNTIME_SETTINGS, 'ocr.enabled': true } }),
    )
    const wrapper = await mountLoaded()
    await wrapper.find('[data-setting-tab="chunking"]').trigger('click')

    await wrapper.find('[data-setting-field="ocr.enabled"] [role="switch"]').trigger('click')
    expect(wrapper.find('[data-setting-tab="chunking"]').attributes('data-dirty')).toBe('true')

    await buttonByText(wrapper, '保存').trigger('click')
    await flushPromises()
    const [, values] = api.saveSettings.mock.calls[0]
    expect(values['ocr.enabled']).toBe(true)
  })

  it('步进按钮按 step 加减，并在保存成功后改动时清掉「已保存」文案', async () => {
    api.saveSettings.mockResolvedValue(
      state({ version: 2, values: { ...DEFAULT_RUNTIME_SETTINGS, 'retrieval.workspaceTopK': 5 } }),
    )
    const wrapper = await mountLoaded()
    const input = () =>
      wrapper.find('[data-setting-input="retrieval.workspaceTopK"]').element as HTMLInputElement

    await wrapper.find('[aria-label="增加 回答片段数"]').trigger('click')
    expect(input().value).toBe('5')

    await buttonByText(wrapper, '保存').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('已保存')

    await wrapper.find('[aria-label="减少 回答片段数"]').trigger('click')
    expect(input().value).toBe('4')
    expect(wrapper.text()).not.toContain('已保存')
  })

  it('下拉切换解析器写入 draft，并计入索引重建提示', async () => {
    const wrapper = await mountLoaded()
    await wrapper.find('[data-setting-tab="chunking"]').trigger('click')

    await wrapper
      .find('[data-setting-input="chunk.parser"]')
      .setValue('pdf')

    expect(wrapper.text()).toContain('已改 · 需重建')
    expect(wrapper.find('[data-setting-tab="chunking"]').attributes('data-dirty')).toBe('true')
  })

  it('CFG-06：只改回答片段数不触发索引重建提示', async () => {
    const wrapper = await mountLoaded()

    await wrapper.find('[data-setting-input="retrieval.workspaceTopK"]').setValue('6')

    expect(wrapper.text()).toContain('未改动')
    expect(wrapper.text()).not.toContain('已改 · 需重建')
  })

  it('CFG-06：chunking 组每个字段单独改动都触发重建提示（与 Demo chunkDirty 清单一致）', async () => {
    const chunkingKeys = RUNTIME_SETTING_FIELDS.filter(
      (field) => field.group === 'chunking',
    ).map((field) => field.key)
    expect(chunkingKeys).toHaveLength(6)

    for (const key of chunkingKeys) {
      const wrapper = await mountLoaded()
      await wrapper.find('[data-setting-tab="chunking"]').trigger('click')
      const field = RUNTIME_SETTING_FIELD_MAP[key]

      if (field.type === 'bool') {
        await wrapper.find(`[data-setting-field="${key}"] [role="switch"]`).trigger('click')
      } else {
        const input = wrapper.find(`[data-setting-input="${key}"]`)
        if (field.type === 'select') await input.setValue(field.options![1])
        else await input.setValue(String(Number(field.defaultValue) + 1))
      }

      expect(wrapper.text(), `改 ${key} 应提示重建`).toContain('已改 · 需重建')
    }
  })

  it('CFG-06：只改 LLM 模型不触发索引重建提示', async () => {
    const wrapper = await mountLoaded()
    await wrapper.find('[data-setting-tab="provider"]').trigger('click')

    await wrapper.find('[data-setting-input="llm.model"]').setValue('qwen3')

    expect(wrapper.text()).not.toContain('已改 · 需重建')
  })

  it('知识库列表失败后点「重新读取」恢复配置区', async () => {
    api.fetchKnowledgeBases
      .mockResolvedValueOnce({ ok: false, knowledgeBases: [] })
      .mockResolvedValueOnce({ ok: false, knowledgeBases: [] })
      .mockResolvedValueOnce({
        ok: true,
        knowledgeBases: [
          {
            id: 'kb-1',
            name: '冷链规范',
            description: null,
            status: 'active',
            createdAt: '',
            updatedAt: '',
          },
        ],
      })
    api.fetchSettings.mockResolvedValue(state())
    const wrapper = mountPage()
    await flushPromises()
    await buttonByText(wrapper, '单库覆盖').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('知识库列表读取失败')

    await buttonByText(wrapper, '重新读取').trigger('click')
    await flushPromises()

    expect(wrapper.text()).not.toContain('知识库列表读取失败')
    expect(wrapper.findAll('[data-setting-field]')).toHaveLength(21)
  })

  it('读取中显示加载态，不提前渲染字段', async () => {
    let release: (value: unknown) => void = () => {}
    api.fetchSettings.mockReturnValue(new Promise((resolve) => (release = resolve)))
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('正在读取配置…')
    expect(wrapper.findAll('[data-setting-field]')).toHaveLength(0)

    release(state())
    await flushPromises()
    expect(wrapper.findAll('[data-setting-field]')).toHaveLength(21)
  })
})

describe('SETTINGS-PAGE-003 作用域', () => {
  it('切到单库覆盖后显示横幅与真实覆盖计数，并带上 kbId 读取', async () => {
    api.fetchSettings
      .mockResolvedValueOnce(state())
      .mockResolvedValueOnce(
        state({
          scope: 'kb',
          values: { ...DEFAULT_RUNTIME_SETTINGS, 'chunk.parser': 'pdf' },
          override: { 'chunk.parser': 'pdf' },
          version: 2,
        }),
      )

    const wrapper = mountPage()
    await flushPromises()
    await buttonByText(wrapper, '单库覆盖').trigger('click')
    await flushPromises()

    expect(api.fetchSettings).toHaveBeenLastCalledWith('kb-1')
    expect(wrapper.text()).toContain('正在编辑')
    expect(wrapper.text()).toContain('已覆盖 1 / 21 项')
    expect(wrapper.text()).toContain('已覆盖 · 全局 markdown')
  })

  it('恢复默认回到字段默认值，而不是已发布值；保存前不落库', async () => {
    api.fetchSettings.mockResolvedValue(
      state({ version: 4, values: { ...DEFAULT_RUNTIME_SETTINGS, 'retrieval.workspaceTopK': 9 } }),
    )
    const wrapper = mountPage()
    await flushPromises()
    expect(
      (wrapper.find('[data-setting-input="retrieval.workspaceTopK"]').element as HTMLInputElement)
        .value,
    ).toBe('9')

    await buttonByText(wrapper, '恢复默认').trigger('click')
    expect(
      (wrapper.find('[data-setting-input="retrieval.workspaceTopK"]').element as HTMLInputElement)
        .value,
    ).toBe('4')
    expect(api.saveSettings).not.toHaveBeenCalled()
  })

  it('没有知识库时单库覆盖显示明确空态，不请求配置也不允许保存', async () => {
    api.fetchKnowledgeBases.mockResolvedValue({ ok: true, knowledgeBases: [] })
    api.fetchSettings.mockResolvedValue(state())
    const wrapper = mountPage()
    await flushPromises()
    await buttonByText(wrapper, '单库覆盖').trigger('click')
    await flushPromises()

    expect(api.fetchSettings).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('还没有知识库')
    expect(buttonByText(wrapper, '保存').attributes('disabled')).toBeDefined()
  })

  it('CFG-09：隐藏默认项另列，标明不开放编辑', async () => {
    const wrapper = await mountLoaded()

    expect(wrapper.text()).toContain('另有 6 项不开放编辑')
    expect(wrapper.text()).toContain('候选倍数与上下限由服务端常量固定（6 / 20 / 120）')
    expect(wrapper.text()).toContain('Agent 候选/证据上限随 Agentic 冻结，尚未实现')
    expect(wrapper.text()).toContain('索引类')
    expect(wrapper.text()).toContain('6 项 · 改动后需重建')
  })

  it('知识库列表读取失败显示失败态，不把失败说成没有知识库', async () => {
    api.fetchKnowledgeBases.mockResolvedValue({ ok: false, knowledgeBases: [] })
    api.fetchSettings.mockResolvedValue(state())
    const wrapper = mountPage()
    await flushPromises()
    await buttonByText(wrapper, '单库覆盖').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('知识库列表读取失败')
    expect(wrapper.text()).not.toContain('还没有知识库')
    expect(buttonByText(wrapper, '保存').attributes('disabled')).toBeDefined()
  })

  it('知识库列表失败不影响全局默认：21 项字段照常渲染', async () => {
    api.fetchKnowledgeBases.mockResolvedValue({ ok: false, knowledgeBases: [] })
    api.fetchSettings.mockResolvedValue(state())
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.findAll('[data-setting-field]')).toHaveLength(21)
    expect(wrapper.text()).not.toContain('知识库列表读取失败')
  })

  it('未保存的编辑不改变已覆盖计数，保存后才更新', async () => {
    api.fetchSettings
      .mockResolvedValueOnce(state())
      .mockResolvedValueOnce(
        state({
          scope: 'kb',
          values: { ...DEFAULT_RUNTIME_SETTINGS, 'chunk.parser': 'pdf' },
          override: { 'chunk.parser': 'pdf' },
        }),
      )
    api.saveSettings.mockResolvedValue(
      state({
        scope: 'kb',
        values: { ...DEFAULT_RUNTIME_SETTINGS, 'chunk.parser': 'pdf', 'retrieval.workspaceTopK': 7 },
        override: { 'chunk.parser': 'pdf', 'retrieval.workspaceTopK': 7 },
        version: 3,
      }),
    )

    const wrapper = mountPage()
    await flushPromises()
    await buttonByText(wrapper, '单库覆盖').trigger('click')
    await flushPromises()

    await wrapper.find('[data-setting-input="retrieval.workspaceTopK"]').setValue('7')
    expect(wrapper.text()).toContain('已覆盖 1 / 21 项')

    await buttonByText(wrapper, '保存').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('已覆盖 2 / 21 项')
  })
})
