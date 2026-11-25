import { API_ERROR } from '@kore/share-type'
import type {
  BuildIndexVersionBody,
  CreateKnowledgeBaseBody,
  UpdateKnowledgeBaseBody,
  UploadDocumentBody
} from '@kore/share-type'
import type { HttpResponse } from '../chat/chat.controller.js'
import { MAX_ATTACHMENT_BYTES } from '../chat/attachment-store.js'
import {
  IndexBuilderPendingError,
  KnowledgeNotFoundError,
  KnowledgeService
} from './knowledge.service.js'

/**
 * Console 知识库 HTTP 控制器：KB CRUD、文档列表 / 上传、索引构建与状态统计。
 * 只做输入边界校验与错误映射；计数 / 读写全部委托 KnowledgeService 真实 SQL。
 */
export class KnowledgeController {
  constructor(private readonly service: KnowledgeService) {}

  /** GET /api/console/stats：聚合看板总览。 */
  async consoleStats(): Promise<HttpResponse> {
    const stats = await this.service.consoleStats()
    return { status: 200, body: { ok: true, ...stats }, contentType: 'application/json' }
  }

  /** GET /api/knowledge-bases：KB 列表。 */
  async listKbs(): Promise<HttpResponse> {
    const knowledgeBases = await this.service.listKnowledgeBases()
    return { status: 200, body: { ok: true, knowledgeBases }, contentType: 'application/json' }
  }

  /** POST /api/knowledge-bases：创建 KB。 */
  async createKb(body: CreateKnowledgeBaseBody): Promise<HttpResponse> {
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (!name) return this.invalidInput('知识库名称不能为空')
    try {
      const knowledgeBase = await this.service.createKnowledgeBase(name)
      return { status: 201, body: { ok: true, knowledgeBase }, contentType: 'application/json' }
    } catch (error) {
      return this.toHttp(error)
    }
  }

  /** PATCH /api/knowledge-bases/:kbId：重命名 KB。 */
  async renameKb(kbId: string, body: UpdateKnowledgeBaseBody): Promise<HttpResponse> {
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (!name) return this.invalidInput('知识库名称不能为空')
    try {
      const knowledgeBase = await this.service.renameKnowledgeBase(kbId, name)
      return { status: 200, body: { ok: true, knowledgeBase }, contentType: 'application/json' }
    } catch (error) {
      return this.toHttp(error)
    }
  }

  /** DELETE /api/knowledge-bases/:kbId：软删除 KB。 */
  async deleteKb(kbId: string): Promise<HttpResponse> {
    try {
      await this.service.deleteKnowledgeBase(kbId)
      return { status: 200, body: { ok: true, kbId, deleted: true }, contentType: 'application/json' }
    } catch (error) {
      return this.toHttp(error)
    }
  }

  /** GET /api/knowledge-bases/:kbId/stats：单 KB 统计。 */
  async kbStats(kbId: string): Promise<HttpResponse> {
    try {
      const stats = await this.service.knowledgeBaseStats(kbId)
      return { status: 200, body: { ok: true, ...stats }, contentType: 'application/json' }
    } catch (error) {
      return this.toHttp(error)
    }
  }

  /** GET /api/knowledge-bases/:kbId/documents：文档列表。 */
  async listDocuments(kbId: string): Promise<HttpResponse> {
    try {
      const documents = await this.service.listDocuments(kbId)
      return { status: 200, body: { ok: true, documents }, contentType: 'application/json' }
    } catch (error) {
      return this.toHttp(error)
    }
  }

  /** POST /api/knowledge-bases/:kbId/documents：登记文档元数据（内容不落盘、不解析）。 */
  async uploadDocument(kbId: string, body: UploadDocumentBody): Promise<HttpResponse> {
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (!name) return this.invalidInput('文档名称不能为空')
    if (typeof body.sizeBytes !== 'number' || !Number.isFinite(body.sizeBytes) || body.sizeBytes < 0) {
      return this.invalidInput('文档大小不合法')
    }
    if (body.sizeBytes > MAX_ATTACHMENT_BYTES) {
      return this.invalidInput('文档大小超过 50MB 上限')
    }
    try {
      const document = await this.service.uploadDocument(kbId, name)
      return { status: 201, body: { ok: true, document }, contentType: 'application/json' }
    } catch (error) {
      return this.toHttp(error)
    }
  }

  /** POST /api/knowledge-bases/:kbId/index-versions：触发索引构建；构建端口未接入时诚实返回待接。 */
  async buildIndex(kbId: string, body: BuildIndexVersionBody): Promise<HttpResponse> {
    const documentIds = Array.isArray(body.documentIds) ? body.documentIds : []
    try {
      const result = await this.service.buildIndex(kbId, documentIds)
      return { status: 202, body: { ok: true, ...result }, contentType: 'application/json' }
    } catch (error) {
      return this.toHttp(error)
    }
  }

  private toHttp(error: unknown): HttpResponse {
    if (error instanceof KnowledgeNotFoundError) {
      return {
        status: 404,
        body: { ok: false, status: 404, code: API_ERROR.notFound, message: error.message },
        contentType: 'application/json'
      }
    }
    if (error instanceof IndexBuilderPendingError) {
      return {
        status: 501,
        body: { ok: false, status: 501, code: API_ERROR.indexBuildPending, message: error.message },
        contentType: 'application/json'
      }
    }
    return {
      status: 500,
      body: { ok: false, status: 500, code: API_ERROR.providerError, message: '内部错误' },
      contentType: 'application/json'
    }
  }

  private invalidInput(message: string): HttpResponse {
    return {
      status: 400,
      body: { ok: false, status: 400, code: API_ERROR.invalidInput, message },
      contentType: 'application/json'
    }
  }
}
