import { resolveEmbeddingEnv, type EmbeddingEnv } from './embedding-env.js'
import { createHttpEmbeddingPort } from './http-embedding-port.js'
import { createNullEmbeddingPort, type EmbeddingPort } from './embedding.port.js'

/**
 * 装配工厂：按环境配置构建真实 embedding 端口；缺密钥 / 配置不全时退回 null 实现，
 * 向量通道诚实空返回，不编造向量。
 */
export function createEmbeddingPort(env?: EmbeddingEnv): EmbeddingPort {
  const resolved = env ?? resolveEmbeddingEnv()
  return resolved.available ? createHttpEmbeddingPort(resolved) : createNullEmbeddingPort()
}
