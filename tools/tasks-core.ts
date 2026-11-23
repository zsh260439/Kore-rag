import type { TaskRow, TaskTable } from './types.js'

export interface Frontier {
  id: string
  blockedBy: string
}

export interface Selection {
  task: TaskRow | null
  reason: 'ready' | 'failed' | 'human_gate' | 'idle'
  frontier: Frontier[]
}

export interface TaskResult {
  id: string
  ok: boolean
  evidence: string[]
  note: string
  at: string
}

const blockedOf = (table: TaskTable): Frontier[] =>
  table.tasks
    .filter((task) => task.status === 'blocked')
    .map((task) => ({ id: task.id, blockedBy: task.blockedBy ?? '未注明原因' }))

/**
 * 选任务：失败优先停机，其次按顺序取第一条“依赖全部 done 的 pending”。
 * 阻塞行永不执行，只作为待人工清单返回。
 */
export function selectNext(table: TaskTable): Selection {
  const frontier = blockedOf(table)

  if (table.tasks.some((task) => task.status === 'failed')) {
    return { task: null, reason: 'failed', frontier }
  }

  const done = new Set(table.tasks.filter((task) => task.status === 'done').map((task) => task.id))
  const pending = table.tasks.filter((task) => task.status === 'pending')
  const ready = pending.find((task) => task.dependsOn.every((id) => done.has(id)))

  if (ready) return { task: ready, reason: 'ready', frontier }
  if (pending.length > 0 || frontier.length > 0) return { task: null, reason: 'human_gate', frontier }

  return { task: null, reason: 'idle', frontier: [] }
}

/** 回写结果：只动目标行；失败保留原证据，把原因写进 note。 */
export function recordResult(table: TaskTable, result: TaskResult): TaskTable {
  return {
    ...table,
    tasks: table.tasks.map((task) => {
      if (task.id !== result.id) return task

      return {
        ...task,
        status: result.ok ? 'done' : 'failed',
        evidence: result.ok && result.evidence.length > 0 ? result.evidence : task.evidence,
        note: result.ok ? result.note || task.note : `失败：${result.note}（${result.at}）`
      }
    })
  }
}

const LABEL: Record<TaskRow['status'], string> = {
  done: '完成',
  pending: '待执行',
  blocked: '阻塞',
  in_progress: '执行中',
  failed: '失败'
}

/** TASKS.md 是 json 的只读视图，避免两份手写事实源。 */
export function renderMarkdown(table: TaskTable): string {
  const count = (status: TaskRow['status']) => table.tasks.filter((task) => task.status === status).length
  const rows = table.tasks.map((task) =>
    [
      task.id,
      task.title,
      task.stage,
      task.gate,
      task.ruleRefs.join('<br>'),
      task.testIds.join(', ') || '—',
      LABEL[task.status],
      task.blockedBy ?? '—',
      task.evidence.join('<br>') || '—'
    ].join(' | ')
  )

  return [
    '# Kore-Rag 任务表',
    '',
    '> 由 `docs/plan/tasks.json` 生成，**请勿手改**；改状态请走 `node_modules/.bin/tsx tools/tasks.ts`。',
    '> 规则正文唯一来源：`docs/migration/`。本表只记任务、门禁、证据与阻塞原因。',
    '',
    `完成 ${count('done')} · 待执行 ${count('pending')} · 阻塞 ${count('blocked')} · 失败 ${count('failed')} · 共 ${table.tasks.length}`,
    '',
    '| ID | 任务 | 阶段 | 门禁 | 依据 | 测试 ID | 状态 | 阻塞原因 | 证据 |',
    '|---|---|---|---|---|---|---|---|---|',
    ...rows.map((row) => `| ${row} |`),
    ''
  ].join('\n')
}
