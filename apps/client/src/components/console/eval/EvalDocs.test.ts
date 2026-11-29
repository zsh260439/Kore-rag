// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import type { EvalDocsResponse } from '@kore/share-type'
import EvalDocs from './EvalDocs.vue'
import { pageMeta } from './eval-pages'

vi.mock('@/composables/use-toast', () => ({ useToast: () => ({ push: vi.fn() }) }))
vi.mock('./eval-store', () => ({ loadEvalState: vi.fn() }))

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
})
