import { createHash } from 'node:crypto'
import type { Pool, PoolClient } from 'pg'

/** 由业务键派生稳定 uuid：重复 seed / 重复导入命中同一行。 */
export function stableId(namespace: string, key: string): string {
  const hex = createHash('sha1').update(`${namespace}:${key}`).digest('hex')
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16)
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

/** 版本号按表内最大 vN 递增；可传事务 client，保证读取与写入同一连接。 */
export async function nextVersionLabel(db: Pool | PoolClient, table: string): Promise<string> {
  const result = await db.query(
    `SELECT max(CAST(substring(label from 2) AS integer)) AS n
       FROM ${table} WHERE label LIKE 'v%'`
  )
  return `v${Number((result.rows[0] as { n?: number | string } | undefined)?.n ?? 0) + 1}`
}
