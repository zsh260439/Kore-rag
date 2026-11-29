import type { Pool, PoolClient } from 'pg'

/** 事务必须共用同一连接；池级 BEGIN/COMMIT 可能落到不同连接。 */
export async function withTransaction<T>(
  pool: Pool,
  run: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await run(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    // 回滚失败不能覆盖真正的业务错误；原始 error 始终优先抛出。
    await client.query('ROLLBACK').catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}

/** eval 各领域服务共用的连接与 schema 入口；表名只在 base 拼一次。 */
export class EvalRepo {
  constructor(
    protected readonly pool: Pool,
    protected readonly schema: string
  ) {}

  protected table(name: string): string {
    return `${this.schema}.${name}`
  }

  protected async transaction<T>(run: (client: PoolClient) => Promise<T>): Promise<T> {
    return withTransaction(this.pool, run)
  }
}
