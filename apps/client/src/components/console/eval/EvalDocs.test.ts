// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import type { EvalDocsResponse } from '@kore/share-type'
import EvalDocs from './EvalDocs.vue'
import { pageMeta } from './eval-pages'

vi.mock('@/composables/use-toast', () => ({ useToast: () => ({ push: vi.fn() }) }))
vi.mock('./eval-store', () => ({ evalState: { docs: null }, loadEvalState: vi.fn() }))

function mountPanel(docs: EvalDocsResponse | null) {
  return mount(EvalDocs, { props: { meta: pageMeta('docs'), docs } })
}

describe('EVAL-DOCS-001 空值口径', () => {
  it('文档库未加载时缺失源文件显示 —，不显示 0', () => {
    const text = mountPanel(null).text()
    expect(text).toMatch(/缺失源文件\s*—/)
    expect(text).not.toMatch(/缺失源文件\s*0/)
  })

  it('文档库加载后显示服务端统计', () => {
    const text = mountPanel({
      documents: [],
      chunkCount: 0,
      indexLabel: null,
      missingSourceCount: 2
    }).text()
    expect(text).toMatch(/缺失源文件\s*2/)
  })

  it('失败与处理中状态按真实 status 展示，不统一伪装成待同步', () => {
    const text = mountPanel({
      documents: [
        { id: 'd1', name: '失败文档', ext: 'pdf', pageCount: 2, chunkCount: 3, status: 'failed', updatedAt: '2026-11-29T00:00:00Z' },
        { id: 'd2', name: '处理中文档', ext: 'pdf', pageCount: 2, chunkCount: 3, status: 'processing', updatedAt: '2026-11-29T00:00:00Z' }
      ],
      chunkCount: 6,
      indexLabel: null,
      missingSourceCount: 0
    }).text()
    expect(text).toContain('失败')
    expect(text).toContain('处理中')
    expect(text).not.toContain('待同步')
  })
})
