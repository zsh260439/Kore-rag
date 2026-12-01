/** knowledge 域路由：只做 HTTP → KnowledgeController 的参数转接，不写业务逻辑。 */
import { createReadStream } from 'node:fs'
import { extname } from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { API_ERROR } from '@kore/share-type'
import type { HttpResponse } from '../../modules/chat/chat.controller.js'
import type { KnowledgeController } from '../../modules/knowledge/knowledge.controller.js'
import {
  CONSOLE_STATS_PATH,
  CONTENT_TYPE_BY_EXT,
  KB_DOCUMENT_CHUNKS,
  KB_DOCUMENT_FILE,
  KB_DOCUMENT_ITEM,
  KB_DOCUMENT_RESTORE,
  KB_DOCUMENT_UPLOAD,
  KB_DOCUMENTS,
  KB_INDEX_VERSION_CURRENT,
  KB_INDEX_VERSIONS,
  KB_ITEM,
  KB_LIST_PATH,
  KB_SEARCH,
  KB_STATS,
  KB_TRASH,
  KNOWLEDGE_DOCUMENT_LOCATION,
  UUID_RE
} from './constants.js'
import { readBody, readRawBody, writeBadRequest } from './io.js'

export async function dispatchKnowledge(
  knowledge: KnowledgeController,
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  url: URL
): Promise<HttpResponse | undefined> {
  // 路径参数在本层统一校验一次：非法 UUID 直接 400，避免落到 SQL 的 ::uuid 转换变成 500。
  const segments = path.split('/').filter(Boolean)
  if (segments[1] === 'knowledge-bases') {
    if (segments[2] !== undefined && !UUID_RE.test(segments[2])) {
      return writeBadRequest('知识库 ID 不合法')
    }
    // documents/upload 的第 5 段是动作名而不是文档 ID，不能按 UUID 校验。
    if (segments[4] !== undefined && segments[4] !== 'upload' && !UUID_RE.test(segments[4])) {
      return writeBadRequest('文档 ID 不合法')
    }
  }

  if (req.method === 'GET' && path === CONSOLE_STATS_PATH) {
    return knowledge.consoleStats()
  }

  if (req.method === 'GET' && path === KB_LIST_PATH) {
    return knowledge.listKbs()
  }

  if (req.method === 'POST' && path === KB_LIST_PATH) {
    const body = await readBody(req)
    if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
    return knowledge.createKb(body as never)
  }

  const statsMatch = KB_STATS.exec(path)
  if (req.method === 'GET' && statsMatch !== null) {
    return knowledge.kbStats(statsMatch.groups?.kbId ?? '')
  }

  const documentsMatch = KB_DOCUMENTS.exec(path)
  if (req.method === 'GET' && documentsMatch !== null) {
    return knowledge.listDocuments(documentsMatch.groups?.kbId ?? '')
  }

  const uploadMatch = KB_DOCUMENT_UPLOAD.exec(path)
  if (req.method === 'POST' && uploadMatch !== null) {
    const bytes = await readRawBody(req)
    if (bytes === undefined) {
      return {
        status: 413,
        body: {
          ok: false,
          status: 413,
          code: API_ERROR.payloadTooLarge,
          message: '文件超过 50MB 上限'
        },
        contentType: 'application/json'
      }
    }
    return knowledge.uploadDocument(
      uploadMatch.groups?.kbId ?? '',
      url.searchParams.get('name'),
      bytes
    )
  }

  const trashMatch = KB_TRASH.exec(path)
  if (req.method === 'GET' && trashMatch !== null) {
    return knowledge.listTrash(trashMatch.groups?.kbId ?? '')
  }

  const searchMatch = KB_SEARCH.exec(path)
  if (req.method === 'POST' && searchMatch !== null) {
    const body = await readBody(req)
    if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
    return knowledge.search(searchMatch.groups?.kbId ?? '', body as never)
  }

  const documentItemMatch = KB_DOCUMENT_ITEM.exec(path)
  if (req.method === 'DELETE' && documentItemMatch !== null) {
    return knowledge.deleteDocument(
      documentItemMatch.groups?.kbId ?? '',
      documentItemMatch.groups?.documentId ?? ''
    )
  }

  const documentLocationMatch = KNOWLEDGE_DOCUMENT_LOCATION.exec(path)
  if (req.method === 'GET' && documentLocationMatch !== null) {
    return knowledge.documentLocation(documentLocationMatch.groups?.documentId ?? '')
  }

  const documentRestoreMatch = KB_DOCUMENT_RESTORE.exec(path)
  if (req.method === 'POST' && documentRestoreMatch !== null) {
    return knowledge.restoreDocument(
      documentRestoreMatch.groups?.kbId ?? '',
      documentRestoreMatch.groups?.documentId ?? ''
    )
  }

  const documentChunksMatch = KB_DOCUMENT_CHUNKS.exec(path)
  if (req.method === 'POST' && documentChunksMatch !== null) {
    const body = await readBody(req)
    if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
    return knowledge.documentChunks(
      documentChunksMatch.groups?.kbId ?? '',
      documentChunksMatch.groups?.documentId ?? '',
      body as never
    )
  }

  const documentFileMatch = KB_DOCUMENT_FILE.exec(path)
  if (req.method === 'GET' && documentFileMatch !== null) {
    const result = await knowledge.documentFile(
      documentFileMatch.groups?.kbId ?? '',
      documentFileMatch.groups?.documentId ?? ''
    )
    if (result.status !== 200) return result
    const file = result.body as { path: string; name: string }
    const download = url.searchParams.get('download') === '1'
    res.statusCode = 200
    res.setHeader('Content-Type', CONTENT_TYPE_BY_EXT[extname(file.path).toLowerCase()] ?? 'application/octet-stream')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader(
      'Content-Disposition',
      `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(file.name)}`
    )
    res.flushHeaders()
    createReadStream(file.path).on('error', () => res.destroy()).pipe(res)
    return undefined
  }

  const indexMatch = KB_INDEX_VERSIONS.exec(path)
  if (req.method === 'POST' && indexMatch !== null) {
    const body = await readBody(req)
    if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
    return knowledge.buildIndex(indexMatch.groups?.kbId ?? '', body as never)
  }

  const indexCurrentMatch = KB_INDEX_VERSION_CURRENT.exec(path)
  if (req.method === 'POST' && indexCurrentMatch !== null) {
    return knowledge.setCurrentIndexVersion(
      indexCurrentMatch.groups?.kbId ?? '',
      indexCurrentMatch.groups?.ivId ?? ''
    )
  }

  const itemMatch = KB_ITEM.exec(path)
  if (itemMatch !== null) {
    const kbId = itemMatch.groups?.kbId ?? ''
    if (req.method === 'PATCH') {
      const body = await readBody(req)
      if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
      return knowledge.updateKb(kbId, body as never)
    }
    if (req.method === 'DELETE') {
      return knowledge.deleteKb(kbId)
    }
  }

  return undefined
}
