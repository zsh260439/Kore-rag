import type { Pool } from 'pg'
import type { RetrievalPort } from '../../retrieval/retrieval.types.js'
import type { RetrievalService } from '../../retrieval/retrieval.service.js'
import type { KnowledgeIndexBuilder } from '../../retrieval/pg/index-builder.js'
import type { IndexBuildResult, RuntimeSettingsValues } from '@kore/share-type'

/** 索引构建端口：由检索分区（A）暴露的公开构建 / 嵌入 API 接线；未注入时端点诚实返回待接。 */
export interface IndexBuilderPort {
  /** 对指定索引版本（缺省为当前版本）补向量、写清单并切换指针。 */
  buildIndex(kbId: string, documentIds: string[], indexVersionId?: string): Promise<IndexBuildResult>
}

/** 只读设置值的最小端口：knowledge 只关心切块参数，不关心设置的版本与作用域细节。 */
export interface SettingsReader {
  readState(kbId: string | null): Promise<{ values: RuntimeSettingsValues }>
}

export interface KnowledgeServiceDeps {
  pool: Pool
  schema: string
  builder?: IndexBuilderPort
  /** 命中测试复用检索分区的关键词通道；未注入时端点诚实返回待接。 */
  retrieval?: RetrievalPort
  /** 命中测试完整管线；注入后走双通道 + RRF + 重排，缺省回退关键词通道。 */
  hitTest?: Pick<RetrievalService, 'hitTest'>
  /** 上传后给新片段补向量；缺省时只写片段，向量通道对该文档为空。 */
  embeddings?: KnowledgeIndexBuilder
  /** 设置读取端口：切块参数必须来自用户当前生效的设置，而不是写死的默认值。 */
  settings?: SettingsReader
}
