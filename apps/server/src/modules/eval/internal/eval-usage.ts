import type { Pool } from 'pg'
import type { Row } from './eval-mappers.js'

type UsageByTask = Map<string, Map<string, number>>

/** 按 run 归集真实记账；micros 转 CNY，调用方决定缺失项如何展示。 */
export async function readUsageByTask(
  pool: Pool,
  table: string,
  taskIds: string[]
): Promise<UsageByTask> {
  const result = await pool.query(
    `SELECT task_id, operation, sum(cost_micros) AS micros
       FROM ${table}
      WHERE task_id = ANY($1)
      GROUP BY task_id, operation`,
    [taskIds]
  )
  const usage: UsageByTask = new Map()
  for (const row of result.rows as Row[]) {
    const taskId = String(row.task_id)
    const parts = usage.get(taskId) ?? new Map<string, number>()
    parts.set(String(row.operation), Number(row.micros) / 1_000_000)
    usage.set(taskId, parts)
  }
  return usage
}
