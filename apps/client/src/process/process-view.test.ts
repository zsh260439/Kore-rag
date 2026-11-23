import { describe, expect, it } from 'vitest'
import { resolveProcessView } from './process-view'
import type { ProcessInput } from './process-view'

function input(overrides: Partial<ProcessInput> = {}): ProcessInput {
  return { processKind: 'dots', status: 'run', hasAnswerDelta: false, narrativeText: '', ...overrides }
}

describe('PROC-001 三点出现与消失', () => {
  it('run 且尚无 answer.delta 时显示三点', () => {
    expect(resolveProcessView(input())).toBe('dots')
  })

  it('首个 answer.delta 到达后立即卸载三点，不设最短展示时长', () => {
    expect(resolveProcessView(input({ hasAnswerDelta: true }))).toBe('hidden')
  })
})

describe('PROC-003 停止与失败不无限加载', () => {
  it('stop 且无 token 时不再显示三点', () => {
    expect(resolveProcessView(input({ status: 'stopped' }))).toBe('hidden')
  })

  it('error 且无 token 时不再显示三点', () => {
    expect(resolveProcessView(input({ status: 'err' }))).toBe('hidden')
  })

  it('历史终态（ok）不显示永久三点', () => {
    expect(resolveProcessView(input({ status: 'ok' }))).toBe('hidden')
  })
})

describe('PROC-004 模板与 reasoning 边界', () => {
  it('think=true 且有服务端 narrative 时显示模板过程', () => {
    expect(resolveProcessView(input({ processKind: 'template', narrativeText: '已检索 1 个知识库' }))).toBe('template')
  })

  it('没有 narrative 时不虚构模板文本', () => {
    expect(resolveProcessView(input({ processKind: 'template', narrativeText: '   ' }))).toBe('hidden')
  })

  it('reasoning 未接真实记录前不渲染，避免把模板冒充思考', () => {
    expect(resolveProcessView(input({ processKind: 'reasoning', status: 'run' }))).toBe('hidden')
  })
})
