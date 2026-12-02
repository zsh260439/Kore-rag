import { API_ERROR, UUID_RE } from '@kore/share-type'
import type {
  BuildIndexVersionBody,
  CreateKnowledgeBaseBody,
  KnowledgeDocumentChunksBody,
  KnowledgeSearchBody,
  UpdateKnowledgeBaseBody
} from '@kore/share-type'
import type { HttpResponse } from '../chat/chat.controller.js'
import { MAX_ATTACHMENT_BYTES } from '../chat/attachment-store.js'
import {
  IndexBuilderPendingError,
  KnowledgeBuildInProgressError,
  KnowledgeNotFoundError,
  KnowledgeService
} from './knowledge.service.js'

/** 解析器真正支持的格式；不在表里的扩展名会被当成纯文本解析，产出不可检索的乱码，入口直接拒。 */
const UPLOAD_EXTENSIONS = new Set(['pdf', 'md', 'txt', 'docx'])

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
    if (name.length > 100) return this.invalidInput('知识库名称不能超过 100 个字符')
    if (body.description !== undefined && body.description !== null && typeof body.description !== 'string') {
      return this.invalidInput('知识库描述必须是字符串')
    }
    const description = normalizeDescription(body.description)
    if (description === false) return this.invalidInput('知识库描述不能超过 500 个字符')
    try {
      const knowledgeBase = await this.service.createKnowledgeBase(name, description)
      return { status: 201, body: { ok: true, knowledgeBase }, contentType: 'application/json' }
    } catch (error) {
      return this.toHttp(error)
    }
  }

  /** PATCH /api/knowledge-bases/:kbId：改名 / 改描述，两者可单独提交。 */
  async updateKb(kbId: string, body: UpdateKnowledgeBaseBody): Promise<HttpResponse> {
    const patch: { name?: string; description?: string | null } = {}
    if (body.name !== undefined) {
      const name = typeof body.name === 'string' ? body.name.trim() : ''
      if (!name) return this.invalidInput('知识库名称不能为空')
      if (name.length > 100) return this.invalidInput('知识库名称不能超过 100 个字符')
      patch.name = name
    }
    if ('description' in body) {
      if (body.description !== null && typeof body.description !== 'string') {
        return this.invalidInput('知识库描述必须是字符串')
      }
      const description = normalizeDescription(body.description)
      if (description === false) return this.invalidInput('知识库描述不能超过 500 个字符')
      patch.description = description
    }
    if (patch.name === undefined && patch.description === undefined) {
      return this.invalidInput('没有可更新的字段')
    }
    try {
      const knowledgeBase = await this.service.updateKnowledgeBase(kbId, patch)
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

  /** GET /api/knowledge-bases/:kbId/trash：回收站列表。 */
  async listTrash(kbId: string): Promise<HttpResponse> {
    try {
      const documents = await this.service.listTrash(kbId)
      return { status: 200, body: { ok: true, documents }, contentType: 'application/json' }
    } catch (error) {
      return this.toHttp(error)
    }
  }

  /** DELETE /api/knowledge-bases/:kbId/documents/:docId：软删除文档。 */
  async deleteDocument(kbId: string, documentId: string): Promise<HttpResponse> {
    try {
      await this.service.deleteDocument(kbId, documentId)
      return { status: 200, body: { ok: true, documentId, deleted: true }, contentType: 'application/json' }
    } catch (error) {
      return this.toHttp(error)
    }
  }

  /** POST /api/knowledge-bases/:kbId/documents/:docId/restore：从回收站恢复。 */
  async restoreDocument(kbId: string, documentId: string): Promise<HttpResponse> {
    try {
      await this.service.restoreDocument(kbId, documentId)
      return { status: 200, body: { ok: true, documentId, restored: true }, contentType: 'application/json' }
    } catch (error) {
      return this.toHttp(error)
    }
  }

  /** POST /api/knowledge-bases/:kbId/documents/:docId/chunks：当前 manifest 的分块游标分页。 */
  async documentChunks(
    kbId: string,
    documentId: string,
    body: KnowledgeDocumentChunksBody
  ): Promise<HttpResponse> {
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      return this.invalidInput('请求体不合法')
    }
    const limit = body.limit ?? 24
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      return this.invalidInput('limit 必须是 1-100 的整数')
    }
    if (body.cursor !== undefined && body.cursor !== null && typeof body.cursor !== 'string') {
      return this.invalidInput('cursor 不合法')
    }
    const cursor = body.cursor ?? null
    let parsed: { sequence: number; id: string } | null = null
    if (cursor !== null) {
      const [sequence, id] = cursor.split(':')
      if (!/^\d+$/.test(sequence ?? '') || !UUID_RE.test(id ?? '')) {
        return this.invalidInput('cursor 不合法')
      }
      parsed = { sequence: Number(sequence), id }
    }
    try {
      const page = await this.service.documentChunks(kbId, documentId, parsed, limit)
      return { status: 200, body: { ok: true, ...page }, contentType: 'application/json' }
    } catch (error) {
      return this.toHttp(error)
    }
  }

  /** GET /api/knowledge-bases/:kbId/documents/:docId/file：返回原文件定位，由 HTTP 适配器流式响应。 */
  async documentFile(kbId: string, documentId: string): Promise<HttpResponse> {
    try {
      const file = await this.service.documentFile(kbId, documentId)
      return { status: 200, body: file, contentType: 'application/json' }
    } catch (error) {
      return this.toHttp(error)
    }
  }

  /** GET /api/knowledge/documents/:documentId/location：按文档反查所属库（链路追踪 → 知识库跳转）。 */
  async documentLocation(documentId: string): Promise<HttpResponse> {
    if (!UUID_RE.test(documentId)) return this.invalidInput('文档 ID 不合法')
    try {
      const location = await this.service.documentLocation(documentId)
      return { status: 200, body: { ok: true, ...location }, contentType: 'application/json' }
    } catch (error) {
      return this.toHttp(error)
    }
  }

  /** POST /api/knowledge-bases/:kbId/index-versions/:ivId/current：切换当前索引版本。 */
  async setCurrentIndexVersion(kbId: string, indexVersionId: string): Promise<HttpResponse> {
    try {
      await this.service.setCurrentIndexVersion(kbId, indexVersionId)
      return { status: 200, body: { ok: true, indexVersionId }, contentType: 'application/json' }
    } catch (error) {
      return this.toHttp(error)
    }
  }

  /** POST /api/knowledge-bases/:kbId/search：命中测试，只读关键词通道。 */
  async search(kbId: string, body: KnowledgeSearchBody): Promise<HttpResponse> {
    const query = typeof body.query === 'string' ? body.query.trim() : ''
    if (!query) return this.invalidInput('检索词不能为空')
    if (query.length > 500) return this.invalidInput('检索词不能超过 500 个字符')
    const topK = body.topK
    // 不传就交给服务端按当前生效设置（retrieval.previewTopK）决定
    if (topK !== undefined && (!Number.isInteger(topK) || topK < 1 || topK > 50)) {
      return this.invalidInput('topK 必须是 1-50 的整数')
    }
    const rewrite = body.rewrite === undefined ? true : body.rewrite
    if (typeof rewrite !== 'boolean') return this.invalidInput('rewrite 必须是布尔值')
    try {
      const result = await this.service.search(kbId, query, topK, rewrite)
      return { status: 200, body: { ok: true, ...result }, contentType: 'application/json' }
    } catch (error) {
      return this.toHttp(error)
    }
  }

  /** POST /api/knowledge-bases/:kbId/documents/upload?name=...：原始字节落盘后立即解析切块。 */
  async uploadDocument(kbId: string, rawName: unknown, bytes: Buffer): Promise<HttpResponse> {
    const name = typeof rawName === 'string' ? rawName.trim() : ''
    if (!name) return this.invalidInput('文档名称不能为空')
    if (name.length > 255) return this.invalidInput('文档名称不能超过 255 个字符')
    const dot = name.lastIndexOf('.')
    const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : ''
    if (!UPLOAD_EXTENSIONS.has(ext)) {
      return {
        status: 415,
        body: {
          ok: false,
          status: 415,
          code: API_ERROR.unsupportedMediaType,
          message: `只支持 ${[...UPLOAD_EXTENSIONS].join(' / ')} 格式`
        },
        contentType: 'application/json'
      }
    }
    if (bytes.length === 0) return this.invalidInput('文件内容为空')
    if (bytes.length > MAX_ATTACHMENT_BYTES) {
      return {
        status: 413,
        body: {
          ok: false,
          status: 413,
          code: API_ERROR.payloadTooLarge,
          message: '文档大小超过 50MB 上限'
        },
        contentType: 'application/json'
      }
    }
    try {
      const { document, indexResult, embeddedChunks, embeddingError } =
        await this.service.uploadDocument(kbId, name, bytes)
      return {
        status: 201,
        body: {
          ok: true,
          document,
          indexing: {
            status: indexResult.status,
            chunks: indexResult.chunks,
            embeddedChunks,
            embeddingError,
            blockTypes: indexResult.blockTypes,
            sourceKind: indexResult.sourceKind,
            reason: indexResult.reason ?? null
          }
        },
        contentType: 'application/json'
      }
    } catch (error) {
      return this.toHttp(error)
    }
  }

  /** POST /api/knowledge-bases/:kbId/index-versions：触发索引构建；构建端口未接入时诚实返回待接。 */
  async buildIndex(kbId: string, body: BuildIndexVersionBody): Promise<HttpResponse> {
    const label = typeof body.label === 'string' ? body.label.trim() : undefined
    if (label !== undefined && label.length === 0) return this.invalidInput('版本名不能为空')
    if (label !== undefined && label.length > 50) return this.invalidInput('版本名不能超过 50 个字符')
    if (body.documentIds !== undefined && !Array.isArray(body.documentIds)) {
      return this.invalidInput('documentIds 必须是数组')
    }
    const documentIds = body.documentIds ?? []
    // 新建版本要整库重建，否则新版本只包含部分文档，切过去会让其余文档看起来「没有分块」。
    if (label !== undefined && documentIds.length > 0) {
      return this.invalidInput('新建版本会重建整库，不能只指定部分文档')
    }
    if (documentIds.length > 500) return this.invalidInput('单次最多重建 500 个文档')
    if (!documentIds.every((id) => typeof id === 'string' && UUID_RE.test(id))) {
      return this.invalidInput('documentIds 含非法文档 ID')
    }
    try {
      const result = await this.service.buildIndex(kbId, documentIds, label)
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
    if (error instanceof KnowledgeBuildInProgressError) {
      return {
        status: 409,
        body: { ok: false, status: 409, code: API_ERROR.buildInProgress, message: error.message },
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

/** 描述归一：空白折叠为 null（清空语义）；超长返回 false 由控制器映射 400。 */
function normalizeDescription(value: string | null | undefined): string | null | false {
  if (value === undefined || value === null) return null
  const trimmed = value.trim()
  if (trimmed.length > 500) return false
  return trimmed === '' ? null : trimmed
}
