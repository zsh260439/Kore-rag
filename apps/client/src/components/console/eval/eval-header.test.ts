import { describe, expect, it } from 'vitest'
import type { EvalCaseRow, EvalRunRow, EvalTodoRow } from '@kore/share-type'
import { navCount, todoSubtitle } from './eval-header'

function run(id: string, status: EvalRunRow['status']): EvalRunRow {
  return {
    id,
    status,
    progress: 0,
    configLabel: 'v3',
    indexLabel: 'v7',
    datasetLabel: 'v4',
    passRate: null,
    p95Seconds: null,
    costCny: 0,
    startedAt: '2026-11-19T16:02:00+08:00',
    stage: ''
  }
}

function todo(needsAction: boolean): EvalTodoRow {
  return {
    id: String(needsAction),
    severity: needsAction ? 'warn' : 'info',
    title: '',
    detail: '',
    targetPage: 'config',
    actionLabel: '去处理',
    needsAction
  }
}

describe('EVAL-HEADER-001 页签徽标与待办副标题', () => {
  it('任务队列徽标只数运行中', () => {
    expect(navCount('tasks', [run('E-1', 'running'), run('E-2', 'ok'), run('E-3', 'err')], [], [])).toBe(1)
  })

  it('Case 徽标数失分题，未判分不计入', () => {
    expect(navCount('case', [], [caseRow(false), caseRow(true), caseRow(null)], [])).toBe(1)
  })

  it('待办副标题按 needsAction 拆分，而不是按严重度', () => {
    expect(todoSubtitle([todo(true), todo(true), todo(true), todo(false)])).toBe('3 项需要处理，1 项提示')
  })

  it('待办为空时显示暂无待办，不显示 0/0', () => {
    expect(todoSubtitle([])).toBe('暂无待办')
  })

  it('待办徽标只数需要处理项', () => {
    expect(navCount('todo', [], [], [todo(true), todo(false)])).toBe(1)
  })
})

function caseRow(passed: boolean | null): EvalCaseRow {
  return {
    id: String(passed),
    kind: 'fact',
    question: '',
    score: null,
    passed
  }
}
