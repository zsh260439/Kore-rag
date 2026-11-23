/** 任务表任务本身的行类型；与 docs/plan/tasks.json 一一对应。 */
export type TaskStatus = 'done' | 'pending' | 'blocked' | 'in_progress' | 'failed'

export interface VerifyStep {
  label: string
  command: string
}

export interface TaskRow {
  id: string
  title: string
  stage: string
  gate: string
  ruleRefs: string[]
  testIds: string[]
  dependsOn: string[]
  verify: VerifyStep[]
  status: TaskStatus
  evidence: string[]
  blockedBy: string | null
  note: string
}

export interface TaskTable {
  version: number
  note: string
  tasks: TaskRow[]
}
