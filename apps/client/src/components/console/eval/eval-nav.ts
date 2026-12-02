export type EvalGroupId = 'tasks' | 'assets' | 'cost' | 'more'

export type EvalPageId =
  | 'dash'
  | 'activity'
  | 'todo'
  | 'tasks'
  | 'report'
  | 'case'
  | 'config'
  | 'index'
  | 'prompt'
  | 'dataset'
  | 'docs'
  | 'cost'
  | 'price'

export interface EvalGroup {
  id: EvalGroupId
  label: string
}

export interface EvalPage {
  id: EvalPageId
  group: EvalGroupId
  label: string
}

export const EVAL_GROUPS: EvalGroup[] = [
  { id: 'tasks', label: '评测' },
  { id: 'assets', label: '资产' },
  { id: 'cost', label: '成本' },
  { id: 'more', label: '更多' }
]

export const EVAL_PAGES: EvalPage[] = [
  { id: 'dash', group: 'tasks', label: '概览' },
  { id: 'tasks', group: 'tasks', label: '任务队列' },
  { id: 'report', group: 'tasks', label: '报告' },
  { id: 'case', group: 'tasks', label: 'Case 审查' },
  { id: 'config', group: 'assets', label: '配置版本' },
  { id: 'index', group: 'assets', label: '索引版本' },
  { id: 'prompt', group: 'assets', label: 'Prompt 管理' },
  { id: 'dataset', group: 'assets', label: '数据集' },
  { id: 'docs', group: 'assets', label: '文档库' },
  { id: 'cost', group: 'cost', label: '用量与账单' },
  { id: 'price', group: 'cost', label: '单价表' },
  { id: 'activity', group: 'more', label: '活动' },
  { id: 'todo', group: 'more', label: '待办' }
]

export function pagesOfGroup(group: EvalGroupId): EvalPage[] {
  return EVAL_PAGES.filter((page) => page.group === group)
}

export function pageById(id: EvalPageId): EvalPage {
  return EVAL_PAGES.find((page) => page.id === id)!
}

export function groupOf(id: EvalPageId): EvalGroupId {
  return pageById(id).group
}
