import type { Pool, PoolClient } from 'pg'

const EVAL_TEST_LOCK = 73_410_001

/** 集成测试独占 schema：测试写操作不得落进开发库 kore。 */
export const EVAL_TEST_SCHEMA = 'kore_eval_test'

/** 把评测建表脚本改写到测试 schema；脚本内所有表名都带 kore. 前缀。 */
export function evalTestSchemaSql(sql: string): string {
  return sql
    .replace(/CREATE SCHEMA IF NOT EXISTS kore;/g, `CREATE SCHEMA IF NOT EXISTS ${EVAL_TEST_SCHEMA};`)
    .replace(/\bkore\./g, `${EVAL_TEST_SCHEMA}.`)
}

/**
 * 评测集成测试互斥：多个测试文件并行时都会 TRUNCATE 同一批表。
 * 会话级 advisory lock 把持锁文件的整个生命周期串行化，不改全局 vitest 配置。
 * 必须在执行建表 DDL 之前取得：并发 CREATE TABLE / TRUNCATE 会交叉等待而死锁。
 */
export async function acquireEvalLock(pool: Pool): Promise<PoolClient> {
  const client = await pool.connect()
  await client.query('SELECT pg_advisory_lock($1)', [EVAL_TEST_LOCK])
  return client
}

export async function releaseEvalLock(client: PoolClient): Promise<void> {
  await client.query('SELECT pg_advisory_unlock($1)', [EVAL_TEST_LOCK])
  client.release()
}

/**
 * 评测域测试隔离：清空本模块自有表后重新 seed。
 * 只作用于 kore.eval_*，不触碰知识域真实数据；集成测试共享开发库时避免上一轮写入污染断言。
 */
export async function resetEvalTables(pool: Pool, schema: string): Promise<void> {
  await pool.query(
    `TRUNCATE
       ${schema}.eval_case_runs,
       ${schema}.eval_trace_spans,
       ${schema}.eval_cases,
       ${schema}.eval_dataset_versions,
       ${schema}.eval_prompt_versions,
       ${schema}.eval_prompt_templates,
       ${schema}.eval_config_versions,
       ${schema}.eval_index_versions,
       ${schema}.eval_presets,
       ${schema}.eval_metric_versions,
       ${schema}.eval_tasks,
       ${schema}.eval_activity_events,
       ${schema}.eval_todos,
       ${schema}.eval_usage_records,
       ${schema}.eval_price_versions,
       ${schema}.eval_cost_days,
       ${schema}.eval_cost_months
     RESTART IDENTITY CASCADE`
  )
}

/**
 * 重建测试 schema：评测域表 + 文档库读取所需的最小知识域表。
 * 每次先 DROP 再建，测试之间不继承上一轮的写操作。
 */
export async function prepareEvalTestSchema(pool: Pool, schemaSql: string): Promise<void> {
  await pool.query(`DROP SCHEMA IF EXISTS ${EVAL_TEST_SCHEMA} CASCADE`)
  await pool.query(evalTestSchemaSql(schemaSql))
  await pool.query(`
    CREATE TABLE ${EVAL_TEST_SCHEMA}.knowledge_bases (
      id uuid PRIMARY KEY,
      name varchar(100) NOT NULL
    );
    CREATE TABLE ${EVAL_TEST_SCHEMA}.knowledge_documents (
      id uuid PRIMARY KEY,
      knowledge_base_id uuid NOT NULL,
      name varchar(255) NOT NULL,
      ext varchar(50),
      status varchar(20) NOT NULL DEFAULT 'indexed',
      deleted_at timestamptz,
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE ${EVAL_TEST_SCHEMA}.knowledge_chunks (
      id uuid PRIMARY KEY,
      document_id uuid NOT NULL,
      page integer,
      section_path text
    );
  `)
  await pool.query(`
    INSERT INTO ${EVAL_TEST_SCHEMA}.knowledge_bases (id, name)
    VALUES ('10000000-0000-4000-8000-000000000001', '测试知识库');
    INSERT INTO ${EVAL_TEST_SCHEMA}.knowledge_documents
      (id, knowledge_base_id, name, ext, status, updated_at)
    VALUES
      ('30000000-0000-4000-8000-000000000001',
       '10000000-0000-4000-8000-000000000001',
       'OPS-ALERT-001-告警分级与响应时限', 'md', 'indexed', now()),
      ('30000000-0000-4000-8000-000000000002',
       '10000000-0000-4000-8000-000000000001',
       'OPS-ALERT-001-告警分级与响应时限.md', 'md', 'indexed', now());
    INSERT INTO ${EVAL_TEST_SCHEMA}.knowledge_chunks (id, document_id, page, section_path)
    VALUES ('40000000-0000-4000-8000-000000000001',
            '30000000-0000-4000-8000-000000000001', 2, '响应时限');
  `)
}
