import type { RuntimeSettingsValues } from '@kore/share-type'
import type { RetrievalConfig } from '../../retrieval/retrieval.types.js'
import { DEFAULT_RETRIEVAL_CONFIG, clampConfig } from '../../retrieval/retrieval.constants.js'

/**
 * 运行设置 → 检索执行配置。
 * 只映射当前检索链路真正读取的字段；候选倍数与上下限保持服务端常量，
 * 避免同一个候选数出现两个互相打架的入口（v4 §4.2）。
 */
export function toRetrievalConfig(values: RuntimeSettingsValues): RetrievalConfig {
  return clampConfig({
    ...DEFAULT_RETRIEVAL_CONFIG,
    finalK: Number(values['retrieval.workspaceTopK']),
    targetChars: Number(values['chunk.targetChars']),
    bm25Weight: Number(values['retrieval.bm25Weight']),
    vectorWeight: Number(values['retrieval.vectorWeight']),
    queryAnalysisEnabled: Boolean(values['retrieval.queryAnalysisEnabled'])
  })
}
