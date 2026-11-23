import { describe, expect, it } from 'vitest'
import type { ExecutionMode, RunOptions } from '@kore/share-type'
import { RunOptionError, assertRunOptions, processKindOf } from '@kore/share-type'
import { RunQueue } from '../src/modules/chat/run-queue.js'
import { createClock } from './fixtures/clock.js'

function captureError(run: () => void): RunOptionError | null {
  try {
    run()
    return null
  } catch (error) {
    return error as RunOptionError
  }
}

describe('MODE-001 双控件映射', () => {
  it('rag + think=false → dots', () => {
    expect(processKindOf({ mode: 'rag', think: false })).toBe('dots')
  })

  it('rag + think=true → template', () => {
    expect(processKindOf({ mode: 'rag', think: true })).toBe('template')
  })

  it('agentic → reasoning，与 think 无关', () => {
    expect(processKindOf({ mode: 'agentic', think: true })).toBe('reasoning')
  })
})

describe('MODE-002 Agentic 强制思考', () => {
  it('agentic + think=false 抛出 INVALID_RUN_OPTIONS，不静默修正', () => {
    const options: RunOptions = { mode: 'agentic', think: false, web: false, rewrite: false }
    const error = captureError(() => assertRunOptions(options))

    expect(error).toBeInstanceOf(RunOptionError)
    expect(error?.code).toBe('INVALID_RUN_OPTIONS')
  })

  it('agentic + think=true 通过并保持 think=true', () => {
    const options: RunOptions = { mode: 'agentic', think: true, web: true, rewrite: false }
    expect(assertRunOptions(options).think).toBe(true)
  })

  it('rag + think=false 合法，不被强制改成 agentic 语义', () => {
    const options: RunOptions = { mode: 'rag', think: false, web: true, rewrite: true }
    expect(assertRunOptions(options).mode).toBe('rag')
  })

  it('入队入口同样拒绝 agentic + think=false，不允许非法快照进队列', () => {
    const clock = createClock()
    const queue = new RunQueue({ now: () => clock.now(), idFactory: () => 'q-invalid' })

    expect(() =>
      queue.enqueue({
        conversationId: 'conv-1',
        query: '非法组合',
        options: { mode: 'agentic', think: false, web: false, rewrite: false },
        source: 'fixture',
        kbIds: ['kb-1'],
        configVersion: 3,
        indexVersions: ['idx-7'],
        promptVersion: 'prompt-v1'
      })
    ).toThrowError(RunOptionError)
    expect(queue.list('conv-1')).toEqual([])
  })
})

describe('MODE-003 快照隔离', () => {
  it('排队快照不随 composer 后续切换改变', () => {
    const clock = createClock()
    let sequence = 0
    const queue = new RunQueue({ now: () => clock.now(), idFactory: () => `q${(sequence += 1)}` })
    const composer: { mode: ExecutionMode; think: boolean; web: boolean; rewrite: boolean } = {
      mode: 'rag',
      think: false,
      web: false,
      rewrite: false
    }

    const queued = queue.enqueue({
      conversationId: 'conv-1',
      query: '冷链药品运输温度要求',
      options: composer,
      source: 'fixture',
      kbIds: ['kb-1'],
      configVersion: 3,
      indexVersions: ['idx-7'],
      promptVersion: 'prompt-v1'
    })

    composer.mode = 'agentic'
    composer.think = true

    expect(queued.snapshot.mode).toBe('rag')
    expect(queued.snapshot.think).toBe(false)
    expect(queued.snapshot.narrativeVersion).toBeNull()
  })

  it('RAG 开思考入队时固化 narrativeVersion，非执行期再猜', () => {
    const clock = createClock()
    const queue = new RunQueue({ now: () => clock.now(), idFactory: () => 'q-template' })
    const queued = queue.enqueue({
      conversationId: 'conv-1',
      query: '冷链药品运输温度要求',
      options: { mode: 'rag', think: true, web: false, rewrite: false },
      source: 'fixture',
      kbIds: ['kb-1'],
      configVersion: 3,
      indexVersions: ['idx-7'],
      promptVersion: 'prompt-v1'
    })

    expect(queued.snapshot.narrativeVersion).toBe('narrative-v1')
  })
})
