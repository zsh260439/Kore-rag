import { RetrievalService, type RetrievalClock } from './retrieval.service.js'
import type { RetrievalPort } from './retrieval.types.js'
import { PgRetrievalPort } from './pg/pg-retrieval-port.js'
import { createPgPool } from './pg/pg-connection.js'
import { createIndexBuilder } from './pg/index-builder.js'
import { createEmbeddingPort } from '../llm/embedding/create-embedding-port.js'
import type { EmbeddingPort } from '../llm/embedding/embedding.port.js'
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
  /** 查询向量提供者；缺省按环境配置构建真实端口，无密钥时退回 null 实现。 */
  embed?: (query: string) => Promise<number[] | null>
  /** 显式注入 embedding 端口（测试 / 自定义 provider）；缺省由环境配置装配。 */
  embeddingPort?: EmbeddingPort
  nowMs: () => number
}

/** provider 运行期异常降级为向量通道空返回；不重试、不发起第二轮检索。 */
async function embedWithDegradation(port: EmbeddingPort, query: string): Promise<number[] | null> {
  try {
    return await port.embed(query)
  } catch {
    return null
  }
}

/**
 * 真实 PG 检索装配：建池 → embedding 端口 → 端口适配器 → 检索服务 → 索引构建器。
 * 无真实 provider 时 embedding 为 null 实现，向量通道静默空返回（诚实标注，不编造向量）。
 */
export function createRealRetrievalModule(options: RealRetrievalOptions) {
  const pool: Pool = createPgPool(options.connectionString)
  const embedding = options.embeddingPort ?? createEmbeddingPort()
  const embed = options.embed ?? ((query: string) => embedWithDegradation(embedding, query))
  const port = new PgRetrievalPort({ pool, embed, schema: options.schema })
  const service = new RetrievalService(port, { nowMs: options.nowMs })
  const indexBuilder = createIndexBuilder({ pool, schema: options.schema, port: embedding })
  return { service, port, pool, embedding, indexBuilder }
}

export { KnowledgeIndexBuilder, createIndexBuilder } from './pg/index-builder.js'
export type { IndexBuildOptions, IndexBuildResult } from './pg/index-builder.js'
