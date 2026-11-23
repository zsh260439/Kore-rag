/**
 * 向量化端口边界：定义文本 → 向量的契约。
 * 本期无真实 embedding provider，不接入任何模型，也不编造向量；
 * 仅提供 null 实现，embed 返回 null，调用方必须显式判空后再使用。
 */
export interface EmbeddingPort {
  embed(text: string): Promise<number[] | null>
}

/** 空实现：不产出向量，返回 null；待真实 embedding provider 落地后替换。 */
export function createNullEmbeddingPort(): EmbeddingPort {
  return {
    async embed() {
      return null
    }
  }
}
