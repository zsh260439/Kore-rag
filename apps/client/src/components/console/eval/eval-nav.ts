export type EvalGroupId = 'dash' | 'tasks' | 'config' | 'dataset' | 'cost'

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
  { id: 'dash', label: '总览' },
  { id: 'tasks', label: '评测' },
  { id: 'config', label: '配置' },
  { id: 'dataset', label: '数据集' },
  { id: 'cost', label: '成本' }
]

export const EVAL_PAGES: EvalPage[] = [
  { id: 'dash', group: 'dash', label: '概览' },
  { id: 'activity', group: 'dash', label: '活动' },
  { id: 'todo', group: 'dash', label: '待办' },
  { id: 'tasks', group: 'tasks', label: '任务队列' },
  { id: 'report', group: 'tasks', label: '报告' },
  { id: 'case', group: 'tasks', label: 'Case 审查' },
  { id: 'config', group: 'config', label: '配置版本' },
  { id: 'index', group: 'config', label: '索引版本' },
  { id: 'prompt', group: 'config', label: 'Prompt 管理' },
  { id: 'dataset', group: 'dataset', label: '数据集' },
  { id: 'docs', group: 'dataset', label: '文档库' },
  { id: 'cost', group: 'cost', label: '用量与账单' },
  { id: 'price', group: 'cost', label: '单价表' }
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
