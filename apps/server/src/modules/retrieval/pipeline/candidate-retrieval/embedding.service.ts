/**
 * 负责：embedding 客户端封装——模型/维度/BaseURL 来自环境变量，fingerprint 标识向量空间。
 * 不负责：具体召回与索引管理（在 vector-store）。
 * 被谁调用：knowledge-vector-store.service、需要指纹一致性校验的地方。
 *
 * 适配：基准用 Nest `@Injectable` / `Logger`，这里改为普通 class；
 * Logger 只用于缓存淘汰日志，删除后不改变任何行为，其余构造参数、缓存、指纹与批量逻辑逐字保留。
 */

import { OpenAIEmbeddings } from '@langchain/openai'

const EMBEDDING_DIMENSIONS = 1024

/** 空文本的占位串：部分供应商拒绝空字符串入参，但位置契约不能因此被破坏 */
const BLANK_TEXT_PLACEHOLDER = '（空内容）'

/** 进程内 query 向量缓存：TTL 与容量上限，避免同一 query 在链路内/跨请求被重复向量化。
 *  embedding 走第三方代理（单次 3.6~7.2s），重复调用是检索延迟的最大单一来源。 */
const QUERY_CACHE_TTL_MS = 60_000
const QUERY_CACHE_MAX_ENTRIES = 512

type QueryCacheEntry = {
  vector: number[]
  expiresAt: number
}

/**
 * 保持「第 i 个向量 ↔ 第 i 个输入」的位置契约。
 * 曾直接 `filter(Boolean)`，一旦出现空白切块，其后所有向量整体前移一位，
 * 调用方按位置回填就会把 A 的内容配上 B 的向量——静默污染且无日志。
 */
export function normalizeEmbeddingInputs(texts: string[]): string[] {
  return texts.map((item) => item.trim() || BLANK_TEXT_PLACEHOLDER)
}

export class EmbeddingService {
  private readonly client: OpenAIEmbeddings
  private readonly queryCache = new Map<string, QueryCacheEntry>()
  /** 运行时埋点：累计的 query 向量化次数与命中数，供 debug 观察真实瓶颈。 */
  private queryEmbedCount = 0
  private queryCacheHitCount = 0
  /** 累计的 query 向量化耗时（ms）；检索前读一次、检索后读一次做差，得到本次检索的 embedding 耗时。 */
  private accumulatedEmbedMs = 0

  readonly fingerprint = `${process.env.EMBEDDING_MODEL || 'text-embedding-3-small'}:${EMBEDDING_DIMENSIONS}`

  constructor() {
    this.client = new OpenAIEmbeddings({
      apiKey: process.env.EMBEDDING_API_KEY,
      model: process.env.EMBEDDING_MODEL || 'text-embedding-3-small',
      dimensions: EMBEDDING_DIMENSIONS,
      encodingFormat: 'float',
      configuration: {
        baseURL: normalizeEmbeddingBaseUrl(process.env.EMBEDDING_BASE_URL)
      }
    })
  }

  /** 返回数组与入参等长、同序——调用方按位置回填，不允许过滤 */
  async embedChunks(texts: string[]): Promise<number[][]> {
    if (!texts.length) {
      return []
    }

    return this.client.embedDocuments(normalizeEmbeddingInputs(texts))
  }

  async embedQuery(text: string): Promise<number[]> {
    const startedAt = Date.now()
    const key = text.trim()
    const cached = this.queryCache.get(key)
    if (cached && cached.expiresAt > Date.now()) {
      this.queryCacheHitCount += 1
      return cached.vector
    }

    this.queryEmbedCount += 1
    try {
      const vector = await this.client.embedQuery(key)
      this.queryCache.set(key, { vector, expiresAt: Date.now() + QUERY_CACHE_TTL_MS })
      this.evictIfNeeded()
      return vector
    } finally {
      // 命中缓存不累计耗时（无网络往返），只有真实向量化才计入。
      this.accumulatedEmbedMs += Date.now() - startedAt
    }
  }

  /** 读取埋点快照：query 向量化次数与缓存命中数。 */
  getQueryEmbedStats(): { embeds: number; cacheHits: number } {
    return { embeds: this.queryEmbedCount, cacheHits: this.queryCacheHitCount }
  }

  /** 读取累计的 query 向量化耗时（ms），供检索阶段做差得到单次耗时。 */
  getAccumulatedEmbedMs(): number {
    return this.accumulatedEmbedMs
  }

  private evictIfNeeded(): void {
    if (this.queryCache.size <= QUERY_CACHE_MAX_ENTRIES) {
      return
    }

    const now = Date.now()
    for (const [key, entry] of this.queryCache) {
      if (entry.expiresAt <= now) {
        this.queryCache.delete(key)
      }
    }

    // 过期项不足以腾出空间时，按插入序淘汰最旧的一条（Map 迭代序即插入序）。
    while (this.queryCache.size > QUERY_CACHE_MAX_ENTRIES) {
      const oldestKey = this.queryCache.keys().next().value
      if (oldestKey === undefined) {
        break
      }
      this.queryCache.delete(oldestKey)
    }
  }
}

function normalizeEmbeddingBaseUrl(value?: string): string | undefined {
  if (!value) {
    return undefined
  }

  return value.replace(/\/embeddings\/?$/, '')
}
