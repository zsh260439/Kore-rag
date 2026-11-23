import { describe, expect, it } from 'vitest'
import { recordResult, renderMarkdown, selectNext } from '../../../tools/tasks-core.js'
import type { TaskRow, TaskTable } from '../../../tools/types.js'

function row(overrides: Partial<TaskRow> & { id: string }): TaskRow {
  return {
    title: overrides.id,
    stage: 'P1',
    gate: 'G-CONTRACT',
    ruleRefs: [],
    testIds: [],
    dependsOn: [],
    verify: [],
    status: 'pending',
    evidence: [],
    blockedBy: null,
    note: '',
    ...overrides
  }
}

function table(tasks: TaskRow[]): TaskTable {
  return { version: 1, note: 'test', tasks }
}

describe('TASKS-001 顺序与阻塞', () => {
  it('只选依赖已完成的第一个 pending；阻塞任务不执行但进 frontier', () => {
    const selection = selectNext(
      table([
        row({ id: 'T-01', status: 'done' }),
        row({ id: 'T-02', status: 'blocked', blockedBy: 'human-decision: X' }),
        row({ id: 'T-03', dependsOn: ['T-01'] }),
        row({ id: 'T-04', dependsOn: ['T-02'] })
      ])
    )

    expect(selection.task?.id).toBe('T-03')
    expect(selection.reason).toBe('ready')
    expect(selection.frontier).toEqual([{ id: 'T-02', blockedBy: 'human-decision: X' }])
  })

  it('下游依赖未完成时不会被提前挑走', () => {
    const selection = selectNext(
      table([row({ id: 'T-01' }), row({ id: 'T-02', dependsOn: ['T-01'] })])
    )

    expect(selection.task?.id).toBe('T-01')
  })
})

describe('TASKS-002 失败停机', () => {
  it('存在 failed 任务时不再往下选，必须先处理', () => {
    const selection = selectNext(
      table([row({ id: 'T-01', status: 'failed' }), row({ id: 'T-02' })])
    )

    expect(selection.task).toBeNull()
    expect(selection.reason).toBe('failed')
  })

  it('全部完成时为 idle，不虚构任务', () => {
    const selection = selectNext(table([row({ id: 'T-01', status: 'done' })]))

    expect(selection.task).toBeNull()
    expect(selection.reason).toBe('idle')
    expect(selection.frontier).toEqual([])
  })
})

describe('TASKS-003 结果回写', () => {
  it('成功写 done 与证据，失败写 failed 与原因，且不改其他行', () => {
    const base = table([row({ id: 'T-01' }), row({ id: 'T-02' })])

    const done = recordResult(base, {
      id: 'T-01',
      ok: true,
      evidence: ['docs/evidence/x.log'],
      note: 'verify 2/2',
      at: '2026-11-23T08:30:00+08:00'
    })
    expect(done.tasks[0].status).toBe('done')
    expect(done.tasks[0].evidence).toEqual(['docs/evidence/x.log'])
    expect(done.tasks[1].status).toBe('pending')

    const failed = recordResult(done, {
      id: 'T-02',
      ok: false,
      evidence: [],
      note: 'typecheck exit 2',
      at: '2026-11-23T08:31:00+08:00'
    })
    expect(failed.tasks[1].status).toBe('failed')
    expect(failed.tasks[1].note).toContain('typecheck exit 2')
  })
})

describe('TASKS-004 视图', () => {
  it('渲染的 markdown 标明由 json 生成，并给出进度与阻塞原因', () => {
    const markdown = renderMarkdown(
      table([
        row({ id: 'T-01', status: 'done' }),
        row({ id: 'T-02', status: 'blocked', blockedBy: 'human-decision: X' })
      ])
    )

    expect(markdown).toContain('请勿手改')
    expect(markdown).toContain('完成 1')
    expect(markdown).toContain('阻塞 1')
    expect(markdown).toContain('human-decision: X')
  })
})
