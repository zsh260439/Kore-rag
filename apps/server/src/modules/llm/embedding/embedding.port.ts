/**
 * 向量化端口边界：定义文本 → 向量的契约与能力元数据。
 * available=false 时 embed / embedMany 一律返回 null，调用方必须显式判空后再使用，
 * 向量通道静默空返回，不编造向量。
 */
export interface EmbeddingPort {
  /** 是否接入了真实 embedding provider；false 时全部向量接口返回 null。 */
  readonly available: boolean
  /** 向量空间指纹：`model:dimensions`，入库与检索两侧必须一致。 */
  readonly fingerprint: string
  readonly model: string
  /** 真实向量维度；null 表示无 provider、维度未知。 */
  readonly dimensions: number | null

  /** 单条文本向量化；空输入由实现内部占位，不破坏位置契约。 */
  embed(text: string): Promise<number[] | null>

  /** 批量向量化：返回数组与入参等长、同序，调用方按位置回填，不允许过滤。 */
  embedMany(texts: string[]): Promise<number[][] | null>
}

/** 空实现：不产出向量，返回 null；无密钥或 provider 不可用时由装配层选用。 */
export function createNullEmbeddingPort(): EmbeddingPort {
  return {
    available: false,
    fingerprint: 'null:0',
    model: 'null',
    dimensions: null,
    async embed() {
      return null
    },
    async embedMany() {
      return null
    }
  }
}
