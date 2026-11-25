import type { Pool } from 'pg'
import { KnowledgeService, type IndexBuilderPort } from './knowledge.service.js'
import { KnowledgeController } from './knowledge.controller.js'

export interface KnowledgeModuleDeps {
  pool: Pool
  schema: string
  /** 索引构建端口：检索分区（A）公开 API 接线；缺省未接入，构建端点返回待接。 */
  builder?: IndexBuilderPort
}

/**
 * knowledge 模块装配根：Console KB / 文档 / 索引版本管理。
 * service 持有真实 SQL 读写与统计，controller 只做边界校验与错误映射。
 */
export function createKnowledgeModule(deps: KnowledgeModuleDeps) {
  const service = new KnowledgeService(deps)
  const controller = new KnowledgeController(service)
  return { service, controller }
}
