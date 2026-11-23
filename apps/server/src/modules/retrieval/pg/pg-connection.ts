import { Pool } from 'pg'

/**
 * PG 连接池工厂。连接串来自环境配置（D-30：localhost:5433/KoreAi）；
 * 不在代码内硬编码密钥，测试与本地开发通过环境变量注入。
 */
export function createPgPool(connectionString: string): Pool {
  return new Pool({ connectionString, max: 4 })
}
