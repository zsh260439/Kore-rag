// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import {
  api,
  firstPage,
  kbStats,
  version,
  mountSheet,
  sheetSource,
  resetApi
} from './DocumentDetailSheet.test-harness'

describe('DOCCHUNK-001 文档详情分块 · 版本与回滚', () => {
  beforeEach(resetApi)

  it('版本页可回滚到非当前版本', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v2', 2, '2026-11-21T00:00:00.000Z'),
        version('iv2', 'v1', 1, '2026-11-20T00:00:00.000Z'),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    await wrapper.get('button.rollback').trigger('click')
    await flushPromises()

    expect(api.setCurrentIndexVersion).toHaveBeenCalledWith('kb1', 'iv2')
  })

  it('版本页不再提供新建版本入口，统一走知识库页重建并保存版本', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([version('iv1', 'v1', 2, '2026-11-21T00:00:00.000Z')]),
    )
    const wrapper = mountSheet()
    await flushPromises()
    await wrapper.findAll('button[role="tab"]')[2].trigger('click')

    expect(wrapper.findAll('button').some((item) => item.text().trim() === '新建版本')).toBe(false)
  })

  it('回滚失败时在版本页显示原因', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v2', 2, '2026-11-21T00:00:00.000Z'),
        version('iv2', 'v1', 1, '2026-11-20T00:00:00.000Z'),
      ]),
    )
    api.setCurrentIndexVersion.mockResolvedValue({
      ok: false,
      status: 404,
      code: 'NOT_FOUND',
      message: '版本不存在',
    })
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    await wrapper.get('button.rollback').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('版本不存在')
  })

  it('版本页非当前版本提供回滚按钮，索引配置成对展示六项', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v2', 2, '2026-11-21T00:00:00.000Z'),
        version('iv2', 'v1', 1, '2026-11-20T00:00:00.000Z'),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    expect(wrapper.findAll('.rev')).toHaveLength(2)
    expect(wrapper.findAll('.rev .rollback')).toHaveLength(1)
    const configKeys = wrapper.findAll('.pcfg .k').map((item) => item.text())
    expect(configKeys).toEqual(['解析器', '分块策略', 'chunk_size', 'overlap', '向量模型', '距离度量'])
  })

  it('索引配置读当前版本的 manifest 快照，六项逐字段渲染', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v1', 442, '2026-11-21T00:00:00.000Z', {
          parser: '按扩展名匹配',
          chunkStrategy: 'heading_recursive',
          chunkSize: 1400,
          chunkOverlap: 0,
          embeddingModel: 'Qwen/Qwen3-Embedding-0.6B',
          embeddingDimensions: 1024,
          distanceMetric: 'cosine',
        }),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    expect(wrapper.findAll('.pcfg > div').map((item) => item.text())).toEqual([
      '解析器按扩展名匹配',
      '分块策略heading_recursive',
      'chunk_size1400',
      'overlap0',
      '向量模型Qwen/Qwen3-Embedding-0.6B · 1024',
      '距离度量cosine',
    ])
  })

  it('manifest 缺向量字段时只有那一项留空，其余照常显示', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v1', 442, '2026-11-21T00:00:00.000Z', {
          parser: '按扩展名匹配',
          chunkStrategy: 'heading_recursive',
          chunkSize: 1400,
          chunkOverlap: 0,
          embeddingModel: null,
          embeddingDimensions: null,
          distanceMetric: 'cosine',
        }),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    const rows = wrapper.findAll('.pcfg > div').map((item) => item.text())
    expect(rows[2]).toBe('chunk_size1400')
    expect(rows[4]).toBe('向量模型—')
    expect(rows[5]).toBe('距离度量cosine')
  })

  it('版本页回滚按钮与 v4 同款：复用 .btn.sm，不另造一套按钮样式', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v2', 2, '2026-11-21T00:00:00.000Z'),
        version('iv2', 'v1', 1, '2026-11-20T00:00:00.000Z'),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    const rollback = wrapper.get('.rev .rollback')
    expect(rollback.classes()).toEqual(expect.arrayContaining(['btn', 'sm']))

    // 回滚按钮不能有第二套度量：v4 的 .btn.sm 是 26px 高、12px 字号
    const source = sheetSource()
    expect(source).not.toMatch(/\.rollback \{/)
  })

  it('版本页与分块页共用同一右侧栏', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v2', 2, '2026-11-21T00:00:00.000Z'),
        version('iv2', 'v1', 1, '2026-11-20T00:00:00.000Z'),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    const labelsBefore = wrapper.findAll('.doc-side .st').map((item) => item.text())
    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    const labelsAfter = wrapper.findAll('.doc-side .st').map((item) => item.text())

    expect(labelsBefore).toEqual(['文档', '引用与命中', '索引版本'])
    expect(labelsAfter).toEqual(labelsBefore)
  })

  it('版本按创建时间倒序展示，最新在前', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv0', 'v1', 1, '2026-11-19T00:00:00.000Z'),
        version('iv1', 'v2', 2, '2026-11-21T00:00:00.000Z'),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    const labels = wrapper.findAll('.rev .ri b').map((item) => item.text())
    expect(labels[0]).toContain('v2')
    expect(labels[1]).toContain('v1')
  })

  it('超过五个版本时只渲染最近五个，与「保留最近 5 个」的承诺一致', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    // 接口若返回 7 条（例如服务端裁剪失效），前端仍须只渲染最近 5 个，
    // 否则「保留最近 5 个」的标签就成了谎话。
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v1', 1, '2026-11-21T00:00:00.000Z'),
        version('iv2', 'v2', 2, '2026-11-22T00:00:00.000Z'),
        version('iv3', 'v3', 3, '2026-11-23T00:00:00.000Z'),
        version('iv4', 'v4', 4, '2026-11-24T00:00:00.000Z'),
        version('iv5', 'v5', 5, '2026-11-25T00:00:00.000Z'),
        version('iv6', 'v6', 6, '2026-11-26T00:00:00.000Z'),
        version('iv7', 'v7', 7, '2026-11-27T00:00:00.000Z'),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    const rows = wrapper.findAll('.rev .ri b').map((item) => item.text())
    expect(rows).toHaveLength(5)
    expect(rows[0]).toContain('v7')
    expect(rows[4]).toContain('v3')
  })

  it('索引版本读取失败显示失败态而不是空态', async () => {
    api.fetchDocumentChunks.mockResolvedValueOnce(firstPage)
    api.fetchKbStats.mockResolvedValue(null)
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    expect(wrapper.text()).toContain('索引版本加载失败')
    expect(wrapper.text()).not.toContain('暂无索引版本')
  })

  it('版本页按 v4 口径展示版本号/块数/当前徽标与索引配置', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([version('iv1', 'v1', 442, '2026-11-21T00:00:00.000Z')]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    expect(wrapper.get('.doc-side').text()).toContain('2 块')
    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    expect(wrapper.text()).toContain('索引版本 · 保留最近 5 个')
    expect(wrapper.text()).toContain('v1 · 2 个分块')
    expect(wrapper.text()).toContain('当前')
    expect(wrapper.text()).toContain('当前版本')
  })

  it('索引配置六项均无真实来源时全部显示「—」，不写死 cosine', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(kbStats([]))
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    const values = wrapper.findAll('.pcfg .v').map((item) => item.text())
    expect(values).toEqual(['—', '—', '—', '—', '—', '—'])
  })

  it('当前版本存在但 manifest 为 null（建于加列之前）时六项仍为「—」', async () => {
    // 这条锁的是「有版本 ≠ 有快照」：只看有没有版本会误判，必须落到 manifest 本身。
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(
      kbStats([version('iv1', 'v1', 442, '2026-11-21T00:00:00.000Z', null)]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    // 版本行照常渲染，说明「版本存在」这个前提成立
    expect(wrapper.text()).toContain('v1 · 2 个分块')
    expect(wrapper.findAll('.pcfg .v').map((item) => item.text())).toEqual([
      '—',
      '—',
      '—',
      '—',
      '—',
      '—',
    ])
  })

  it('索引版本为空数组时显示暂无索引版本', async () => {
    api.fetchDocumentChunks.mockResolvedValue(firstPage)
    api.fetchKbStats.mockResolvedValue(kbStats([]))
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    expect(wrapper.text()).toContain('暂无索引版本')
    expect(wrapper.find('button.rollback').exists()).toBe(false)
  })

  it('回滚成功后当前徽标与回滚按钮随之移动', async () => {
    // 回滚后服务端 current pointer 变化，重新拉分块返回新指针。
    api.fetchDocumentChunks
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValue({ ...firstPage, currentIndexVersionId: 'iv2' })
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v2', 2, '2026-11-21T00:00:00.000Z'),
        version('iv2', 'v1', 1, '2026-11-20T00:00:00.000Z'),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    expect(wrapper.findAll('.rev .cnt')).toHaveLength(1)
    await wrapper.get('button.rollback').trigger('click')
    await flushPromises()

    expect(api.setCurrentIndexVersion).toHaveBeenCalledWith('kb1', 'iv2')
    expect(api.fetchDocumentChunks).toHaveBeenLastCalledWith('kb1', 'd1', null)
    const rows = wrapper.findAll('.rev')
    expect(rows[0].find('.cnt').exists()).toBe(false)
    expect(rows[1].find('.cnt').exists()).toBe(true)
    expect(rows[0].find('button.rollback').exists()).toBe(true)
    expect(rows[1].find('button.rollback').exists()).toBe(false)
  })

  it('回滚到块数不同的版本后，当前行显示新块数而不是旧快照', async () => {
    api.fetchDocumentChunks
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValue({ ...firstPage, totalChunks: 1, currentIndexVersionId: 'iv2' })
    api.fetchKbStats.mockResolvedValue(
      kbStats([
        version('iv1', 'v2', 2, '2026-11-21T00:00:00.000Z'),
        version('iv2', 'v1', 1, '2026-11-20T00:00:00.000Z'),
      ]),
    )
    const wrapper = mountSheet()
    await flushPromises()

    await wrapper.findAll('button[role="tab"]')[2].trigger('click')
    await wrapper.get('button.rollback').trigger('click')
    await flushPromises()

    const rows = wrapper.findAll('.rev .ri b').map((item) => item.text())
    expect(rows[1]).toContain('1 个分块')
    expect(wrapper.get('.doc-side').text()).toContain('1 块')
  })
})
