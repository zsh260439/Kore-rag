import type {
  BuildIndexVersionBody,
  IndexBuildResult,
  KnowledgeBaseStats,
  KnowledgeBaseSummary,
  KnowledgeDocumentSummary,
  KnowledgeDocumentChunks,
  KnowledgeSearchBody,
  KnowledgeSearchResult,
  KnowledgeTrashDocument,
  UploadDocumentResult,
} from '@kore/share-type'
import { resolveBaseUrl } from './chat-transport'
import { getJson } from './http-get'
import { cachedKnowledgeRead, invalidateKnowledgeCache, knowledgeCacheKey } from './knowledge-cache'

export interface KnowledgeListResult {
  ok: boolean
  knowledgeBases: KnowledgeBaseSummary[]
}

export interface ChunkSizeBucket {
  label: string
  from: number
  to: number | null
  count: number
}

export interface ChunkSizeStats {
  count: number
  avg: number
  min: number
  max: number
  median: number
  buckets: ChunkSizeBucket[]
}

/** 单库统计：共享契约 + 服务端已返回的分块大小分布。 */
export type KbStats = KnowledgeBaseStats & {
  chunkSize?: ChunkSizeStats | null
  /** KB 当前指针；历史接口没有该字段时退回 indexVersions 末项。 */
  currentIndexVersionId?: string | null
}

export interface KbDetailResult {
  ok: boolean
  stats: KbStats | null
  documents: KnowledgeDocumentSummary[]
}

export interface DocumentLocationResult {
  ok: boolean
  kbId: string | null
}

/** GET /api/knowledge/documents/:documentId/location：链路追踪命中项反查所属库。 */
export async function fetchDocumentLocation(
  documentId: string,
  baseUrl?: string,
): Promise<DocumentLocationResult> {
  const raw = await getJson<{ kbId?: unknown }>(
    `/api/knowledge/documents/${encodeURIComponent(documentId)}/location`,
    baseUrl,
  )
  return {
    ok: raw !== null,
    kbId: typeof raw?.kbId === 'string' ? raw.kbId : null,
  }
}

/** GET /api/knowledge-bases：真实 KB 列表；端点不可达时返回空列表。 */
export async function fetchKnowledgeBases(baseUrl?: string): Promise<KnowledgeListResult> {
  return cachedKnowledgeRead(knowledgeCacheKey('kb-list', baseUrl ?? null), async () => {
    const raw = await getJson<{ knowledgeBases?: unknown }>('/api/knowledge-bases', baseUrl)
    return {
      ok: raw !== null,
      knowledgeBases: Array.isArray(raw?.knowledgeBases)
        ? (raw.knowledgeBases as KnowledgeBaseSummary[])
        : [],
    }
  })
}

/** GET /api/knowledge-bases/:kbId/stats：单库统计；端点不可达时返回 null。 */
export async function fetchKbStats(
  kbId: string,
  baseUrl?: string,
): Promise<KbStats | null> {
  return cachedKnowledgeRead(knowledgeCacheKey('kb', kbId, 'stats', baseUrl ?? null), () =>
    getJson<KbStats>(`/api/knowledge-bases/${encodeURIComponent(kbId)}/stats`, baseUrl),
  )
}

/** 并行拉取单 KB 统计（含索引版本）与文档列表，任一失败该侧为 null/空。 */
export async function fetchKbDetail(kbId: string, baseUrl?: string): Promise<KbDetailResult> {
  return cachedKnowledgeRead(knowledgeCacheKey('kb', kbId, 'detail', baseUrl ?? null), async () => {
    const id = encodeURIComponent(kbId)
    const [statsRaw, docsRaw] = await Promise.all([
      getJson<KbStats>(`/api/knowledge-bases/${id}/stats`, baseUrl),
      getJson<{ documents?: unknown }>(`/api/knowledge-bases/${id}/documents`, baseUrl),
    ])

    return {
      ok: statsRaw !== null && docsRaw !== null,
      stats: statsRaw,
      documents: Array.isArray(docsRaw?.documents)
        ? (docsRaw.documents as KnowledgeDocumentSummary[])
        : [],
    }
  })
}

/** POST /api/knowledge-bases/:kbId/documents/:docId/chunks：当前 manifest 分块游标分页。 */
export function fetchDocumentChunks(
  kbId: string,
  documentId: string,
  cursor: string | null = null,
  limit = 24,
  baseUrl?: string,
): Promise<KnowledgeWriteResult<KnowledgeDocumentChunks>> {
  return writeJson<KnowledgeDocumentChunks>(
    `/api/knowledge-bases/${encodeURIComponent(kbId)}/documents/${encodeURIComponent(documentId)}/chunks`,
    'POST',
    { cursor, limit },
    baseUrl,
  )
}

/** 原文件地址：默认 inline 预览，download=1 时附件下载。 */
export function documentFileUrl(
  kbId: string,
  documentId: string,
  download = false,
  baseUrl?: string,
): string {
  const path = `/api/knowledge-bases/${encodeURIComponent(kbId)}/documents/${encodeURIComponent(documentId)}/file`
  return `${resolveBaseUrl(baseUrl)}${path}${download ? '?download=1' : ''}`
}

/** 写成功后立刻失效对应缓存前缀，避免「改完还要等 TTL」。 */
async function invalidateAfterWrite<T>(
  prefix: string,
  task: Promise<KnowledgeWriteResult<T>>,
): Promise<KnowledgeWriteResult<T>> {
  const result = await task
  if (result.ok) invalidateKnowledgeCache(prefix)
  return result
}

/** POST /api/knowledge-bases/:kbId/index-versions/:ivId/current：切换当前索引版本。 */
export function setCurrentIndexVersion(
  kbId: string,
  indexVersionId: string,
  baseUrl?: string,
): Promise<KnowledgeWriteResult<{ indexVersionId: string }>> {
  return invalidateAfterWrite(
    knowledgeCacheKey('kb', kbId),
    writeJson<{ indexVersionId: string }>(
      `/api/knowledge-bases/${encodeURIComponent(kbId)}/index-versions/${encodeURIComponent(indexVersionId)}/current`,
      'POST',
      undefined,
      baseUrl,
    ),
  )
}

/** 服务端错误体：HTTP 非 2xx 时由后端按统一错误契约返回。 */
interface ApiErrorBody {
  ok: false
  status: number
  code: string
  message: string
}

/** 写操作结果：成功带响应体，失败保留服务端真实 code/message，供 UI 如实提示。 */
export type KnowledgeWriteResult<T> =
  | ({ ok: true } & T)
  | ApiErrorBody

async function sendWrite<T>(
  path: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  headers: Record<string, string>,
  body: BodyInit | undefined,
  baseUrl?: string,
): Promise<KnowledgeWriteResult<T>> {
  let response: Response
  try {
    response = await fetch(`${resolveBaseUrl(baseUrl)}${path}`, {
      method,
      headers,
      body,
    })
  } catch {
    return { ok: false, status: 0, code: 'NETWORK_ERROR', message: '网络异常，操作未提交' }
  }

  // HTTP 响应是外部不可信边界：此处一次性归一化错误体，内部不再重复判空。
  let raw: unknown
  try {
    raw = await response.json()
  } catch {
    return {
      ok: false,
      status: response.status,
      code: 'PROVIDER_ERROR',
      message: '服务端响应不是合法 JSON',
    }
  }

  if (typeof raw !== 'object' || raw === null) {
    return {
      ok: false,
      status: response.status,
      code: 'PROVIDER_ERROR',
      message: '服务端响应为空',
    }
  }

  const payload = raw as { ok?: unknown; code?: unknown; message?: unknown } & T
  if (response.ok && payload.ok === true) return payload as { ok: true } & T
  return {
    ok: false,
    status: response.status,
    code: typeof payload.code === 'string' ? payload.code : 'PROVIDER_ERROR',
    message: typeof payload.message === 'string' ? payload.message : '服务端未返回原因',
  }
}

function writeJson<T>(
  path: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  body: object | undefined,
  baseUrl?: string,
): Promise<KnowledgeWriteResult<T>> {
  return sendWrite<T>(
    path,
    method,
    { 'Content-Type': 'application/json' },
    body === undefined ? undefined : JSON.stringify(body),
    baseUrl,
  )
}

/** POST /api/knowledge-bases：创建 KB，名称与描述在入口去空白后提交。 */
export function createKnowledgeBase(
  name: string,
  description?: string,
  baseUrl?: string,
): Promise<KnowledgeWriteResult<{ knowledgeBase: KnowledgeBaseSummary }>> {
  const body: { name: string; description?: string } = { name: name.trim() }
  const trimmed = description?.trim()
  if (trimmed) body.description = trimmed
  return invalidateAfterWrite(
    'kb',
    writeJson('/api/knowledge-bases', 'POST', body, baseUrl),
  )
}

/** PATCH /api/knowledge-bases/:kbId：改名 / 改描述，可只提交其中一项。 */
export function updateKnowledgeBase(
  kbId: string,
  patch: { name?: string; description?: string | null },
  baseUrl?: string,
): Promise<KnowledgeWriteResult<{ knowledgeBase: KnowledgeBaseSummary }>> {
  return invalidateAfterWrite(
    'kb',
    writeJson(
      `/api/knowledge-bases/${encodeURIComponent(kbId)}`,
      'PATCH',
      {
        ...(patch.name === undefined ? {} : { name: patch.name.trim() }),
        ...(patch.description === undefined ? {} : { description: patch.description?.trim() ?? null }),
      },
      baseUrl,
    ),
  )
}

/** GET /api/knowledge-bases/:kbId/trash：回收站列表；不可达时返回空数组。 */
export async function fetchKbTrash(
  kbId: string,
  baseUrl?: string,
): Promise<{ ok: boolean; documents: KnowledgeTrashDocument[] }> {
  return cachedKnowledgeRead(knowledgeCacheKey('kb', kbId, 'trash', baseUrl ?? null), async () => {
    const raw = await getJson<{ documents?: unknown }>(
      `/api/knowledge-bases/${encodeURIComponent(kbId)}/trash`,
      baseUrl,
    )
    return {
      ok: raw !== null,
      documents: Array.isArray(raw?.documents) ? (raw.documents as KnowledgeTrashDocument[]) : [],
    }
  })
}

/** DELETE /api/knowledge-bases/:kbId/documents/:docId：软删除文档。 */
export function deleteDocument(
  kbId: string,
  documentId: string,
  baseUrl?: string,
): Promise<KnowledgeWriteResult<{ documentId: string; deleted: boolean }>> {
  return invalidateAfterWrite(
    knowledgeCacheKey('kb', kbId),
    writeJson(
      `/api/knowledge-bases/${encodeURIComponent(kbId)}/documents/${encodeURIComponent(documentId)}`,
      'DELETE',
      undefined,
      baseUrl,
    ),
  )
}

/** POST /api/knowledge-bases/:kbId/documents/:docId/restore：从回收站恢复。 */
export function restoreDocument(
  kbId: string,
  documentId: string,
  baseUrl?: string,
): Promise<KnowledgeWriteResult<{ documentId: string; restored: boolean }>> {
  return invalidateAfterWrite(
    knowledgeCacheKey('kb', kbId),
    writeJson(
      `/api/knowledge-bases/${encodeURIComponent(kbId)}/documents/${encodeURIComponent(documentId)}/restore`,
      'POST',
      {},
      baseUrl,
    ),
  )
}

/** POST /api/knowledge-bases/:kbId/search：命中测试，只读关键词通道。 */
export async function searchKb(
  kbId: string,
  body: KnowledgeSearchBody,
  baseUrl?: string,
): Promise<KnowledgeWriteResult<KnowledgeSearchResult>> {
  return writeJson<KnowledgeSearchResult>(
    `/api/knowledge-bases/${encodeURIComponent(kbId)}/search`,
    'POST',
    { query: body.query.trim(), topK: body.topK, rewrite: body.rewrite },
    baseUrl,
  )
}

/** DELETE /api/knowledge-bases/:kbId：软删除 KB。 */
export function deleteKnowledgeBase(
  kbId: string,
  baseUrl?: string,
): Promise<KnowledgeWriteResult<{ kbId: string; deleted: boolean }>> {
  return invalidateAfterWrite(
    'kb',
    writeJson(`/api/knowledge-bases/${encodeURIComponent(kbId)}`, 'DELETE', undefined, baseUrl),
  )
}

/** POST /api/knowledge-bases/:kbId/documents/upload：文件原样上传，服务端落盘后立即解析切块。 */
export function uploadDocument(
  kbId: string,
  file: File,
  baseUrl?: string,
): Promise<KnowledgeWriteResult<UploadDocumentResult>> {
  return invalidateAfterWrite(
    knowledgeCacheKey('kb', kbId),
    sendWrite<UploadDocumentResult>(
      `/api/knowledge-bases/${encodeURIComponent(kbId)}/documents/upload?name=${encodeURIComponent(file.name)}`,
      'POST',
      { 'Content-Type': 'application/octet-stream' },
      file,
      baseUrl,
    ),
  )
}

/** POST /api/knowledge-bases/:kbId/index-versions：触发构建；未接入时如实返回 501。 */
export function buildKbIndex(
  kbId: string,
  body: BuildIndexVersionBody = {},
  baseUrl?: string,
): Promise<KnowledgeWriteResult<IndexBuildResult>> {
  return invalidateAfterWrite(
    knowledgeCacheKey('kb', kbId),
    writeJson(
      `/api/knowledge-bases/${encodeURIComponent(kbId)}/index-versions`,
      'POST',
      body,
      baseUrl,
    ),
  )
}
