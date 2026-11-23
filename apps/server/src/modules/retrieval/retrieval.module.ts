import { RetrievalService, type RetrievalClock } from './retrieval.service.js'
import type { RetrievalPort } from './retrieval.types.js'
import { PgRetrievalPort } from './pg/pg-retrieval-port.js'
import { createPgPool } from './pg/pg-connection.js'
import type { Pool } from 'pg'

/**
 * retrieval 模块装配根：把检索端口适配器接到检索编排服务。
 * PG 适配器收在 pg/，内存 fixture 适配器收在 fixture/，均为模块内部依赖；
 * 组合根只经本模块工厂接线，不直接引用 pg-connection。
 */
export function createRetrievalModule(port: RetrievalPort, clock: RetrievalClock) {
  const service = new RetrievalService(port, clock)
  return { service, port }
}

export interface RealRetrievalOptions {
  connectionString: string
  schema: string
  embed: (query: string) => number[] | null
  nowMs: () => number
}

/** 真实 PG 检索装配：建池 → 端口适配器 → 检索服务。embed 为 null 时向量通道静默空返回。 */
export function createRealRetrievalModule(options: RealRetrievalOptions) {
  const pool: Pool = createPgPool(options.connectionString)
  const port = new PgRetrievalPort({ pool, embed: options.embed, schema: options.schema })
  const service = new RetrievalService(port, { nowMs: options.nowMs })
  return { service, port, pool }
}
