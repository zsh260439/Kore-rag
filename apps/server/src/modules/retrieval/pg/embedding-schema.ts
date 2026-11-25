import type { Pool } from 'pg'

const HNSW_INDEX_NAME = 'knowledge_chunks_embedding_hnsw_idx'

/** 读取 kore schema chunks.embedding 当前向量维度；列不存在时返回 null。 */
export async function currentEmbeddingDimension(pool: Pool, schema: string): Promise<number | null> {
  const row = await pool.query(
    `SELECT a.atttypmod AS dim
       FROM pg_attribute a
       JOIN pg_class c ON c.oid = a.attrelid
       JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = $1 AND c.relname = 'knowledge_chunks' AND a.attname = 'embedding'`,
    [schema]
  )
  const dim = row.rows[0]?.dim
  return typeof dim === 'number' && dim > 0 ? dim : null
}

export interface DimensionReconcileResult {
  previous: number | null
  current: number
  recreated: boolean
}

/**
 * 按真实模型维度重建 embedding 列：维度不一致时先摘 HNSW 索引，改列类型后再重建部分索引。
 * 仅作用于调用方指定 schema（kore）；public 既有列不触碰。列内历史向量随改列清空，
 * 由索引构建器按当前指纹重新写入。
 */
export async function reconcileEmbeddingDimension(
  pool: Pool,
  schema: string,
  dimensions: number
): Promise<DimensionReconcileResult> {
  const previous = await currentEmbeddingDimension(pool, schema)
  if (previous === dimensions) {
    return { previous, current: dimensions, recreated: false }
  }

  await pool.query(`DROP INDEX IF EXISTS ${schema}.${HNSW_INDEX_NAME}`)
  await pool.query(`ALTER TABLE ${schema}.knowledge_chunks ALTER COLUMN embedding TYPE vector(${dimensions})`)
  await pool.query(
    `CREATE INDEX IF NOT EXISTS ${HNSW_INDEX_NAME} ON ${schema}.knowledge_chunks
       USING hnsw (embedding vector_cosine_ops) WHERE embedding IS NOT NULL`
  )
  return { previous, current: dimensions, recreated: true }
}
