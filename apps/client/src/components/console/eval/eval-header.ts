import type { EvalCaseRow, EvalRunRow, EvalTodoRow } from '@kore/share-type'
import type { EvalPageId } from './eval-nav'

/** 二级页签徽标：只给任务队列 / Case 审查 / 待办三个入口带实时数字。 */
export function navCount(
  page: EvalPageId,
  tasks: EvalRunRow[],
  cases: EvalCaseRow[],
  todos: EvalTodoRow[]
): number {
  if (page === 'tasks') return tasks.filter((row) => row.status === 'running').length
  if (page === 'case') return cases.filter((row) => row.passed === false).length
  if (page === 'todo') return todos.filter((row) => row.needsAction).length
  return 0
}

/** 待办页头副标题：按「是否需要处理」拆分，而非按严重度。 */
export function todoSubtitle(todos: EvalTodoRow[]): string {
  if (todos.length === 0) return '暂无待办'
  const needAction = todos.filter((row) => row.needsAction).length
  return `${needAction} 项需要处理，${todos.length - needAction} 项提示`
}
