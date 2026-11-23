import { describe, expect, it, vi } from 'vitest'
import { useRunOptions } from './use-run-options'

function setup() {
  const toast = vi.fn()
  const options = useRunOptions({ toast })
  return { options, toast }
}

describe('RUN-OPTION-001 默认选项', () => {
  it('默认 RAG 模式、深度思考开启（D-31）', () => {
    const { options } = setup()

    expect(options.mode.value).toBe('rag')
    expect(options.think.value).toBe(true)
  })

  it('Agentic 执行器冻结期选项锁定不可选（T-16）', () => {
    const { options } = setup()

    expect(options.agenticLocked).toBe(true)
  })
})

describe('RUN-OPTION-002 深度思考开关反馈', () => {
  it('关闭思考时推送「深度思考已关闭」瞬态提示', () => {
    const { options, toast } = setup()

    options.toggleThink()

    expect(options.think.value).toBe(false)
    expect(toast).toHaveBeenCalledWith('深度思考已关闭')
  })

  it('再次开启时推送「深度思考已开启」瞬态提示', () => {
    const { options, toast } = setup()

    options.toggleThink()
    options.toggleThink()

    expect(options.think.value).toBe(true)
    expect(toast).toHaveBeenLastCalledWith('深度思考已开启')
  })
})
