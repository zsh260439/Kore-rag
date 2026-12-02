import type { Pool } from 'pg'
import type { RetrievalPort } from '../retrieval/retrieval.types.js'
import type { KnowledgeIndexBuilder } from '../retrieval/pg/index-builder.js'
import type { RetrievalService } from '../retrieval/retrieval.service.js'
import { KnowledgeService, type IndexBuilderPort, type SettingsReader } from './knowledge.service.js'
import { KnowledgeController } from './knowledge.controller.js'
import { createKnowledgeMaintenance } from './knowledge.maintenance.js'

export interface KnowledgeModuleDeps {
  pool: Pool
  schema: string
  /** 索引构建端口：检索分区（A）公开 API 接线；缺省未接入，构建端点返回待接。 */
  builder?: IndexBuilderPort
  /** 命中测试复用检索端口；缺省未接入，端点返回待接。 */
  retrieval?: RetrievalPort
  /** 命中测试完整管线；注入后走双通道 + RRF + 重排，缺省回退关键词通道。 */
  hitTest?: Pick<RetrievalService, 'hitTest'>
  /** 上传后补向量；缺省时只切块不嵌向量。 */
  embeddings?: KnowledgeIndexBuilder
  /** 设置读取端口：切块参数来自当前生效设置，缺省退回默认配置。 */
  settings?: SettingsReader
}

/**
 * knowledge 模块装配根：Console KB / 文档 / 索引版本管理。
 * service 持有真实 SQL 读写与统计，controller 只做边界校验与错误映射。
 */
export function createKnowledgeModule(deps: KnowledgeModuleDeps) {
  const service = new KnowledgeService(deps)
  const controller = new KnowledgeController(service)
  const maintenance = createKnowledgeMaintenance(service)
  return { service, controller, maintenance }
}
