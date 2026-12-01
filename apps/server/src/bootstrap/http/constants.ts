/** HTTP 适配器的路径、正则与体积常量；不负责路由逻辑。 */

export const TERMINAL_EVENT_TYPES = new Set(['run.completed', 'run.failed', 'run.cancelled'])

export const MAX_BODY_BYTES = 1024 * 1024
export const DEFAULT_ALLOWED_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173']
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const CONTENT_TYPE_BY_EXT: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
}

export const CONVERSATIONS_PATH = '/api/conversations'
export const CONVERSATION_MESSAGES = /^\/api\/conversations\/(?<conversationId>[^/]+)\/messages$/
export const STREAM_PATH = '/api/chat/stream'
export const ATTACHMENTS_PATH = '/api/chat/attachments'
export const RUNS_PATH = '/api/runs'
export const RUN_CANCEL = /^\/api\/runs\/(?<runId>[^/]+)\/cancel$/
export const RUN_GET = /^\/api\/runs\/(?<runId>[^/]+)$/

export const CONSOLE_STATS_PATH = '/api/console/stats'
export const KB_LIST_PATH = '/api/knowledge-bases'
export const KB_ITEM = /^\/api\/knowledge-bases\/(?<kbId>[^/]+)$/
export const KB_STATS = /^\/api\/knowledge-bases\/(?<kbId>[^/]+)\/stats$/
export const KB_DOCUMENTS = /^\/api\/knowledge-bases\/(?<kbId>[^/]+)\/documents$/
export const KB_DOCUMENT_UPLOAD = /^\/api\/knowledge-bases\/(?<kbId>[^/]+)\/documents\/upload$/
export const KB_TRASH = /^\/api\/knowledge-bases\/(?<kbId>[^/]+)\/trash$/
export const KB_SEARCH = /^\/api\/knowledge-bases\/(?<kbId>[^/]+)\/search$/
export const KB_DOCUMENT_ITEM = /^\/api\/knowledge-bases\/(?<kbId>[^/]+)\/documents\/(?<documentId>[^/]+)$/
export const KB_DOCUMENT_RESTORE =
  /^\/api\/knowledge-bases\/(?<kbId>[^/]+)\/documents\/(?<documentId>[^/]+)\/restore$/
export const KB_DOCUMENT_CHUNKS =
  /^\/api\/knowledge-bases\/(?<kbId>[^/]+)\/documents\/(?<documentId>[^/]+)\/chunks$/
export const KB_DOCUMENT_FILE =
  /^\/api\/knowledge-bases\/(?<kbId>[^/]+)\/documents\/(?<documentId>[^/]+)\/file$/
export const KNOWLEDGE_DOCUMENT_LOCATION = /^\/api\/knowledge\/documents\/(?<documentId>[^/]+)\/location$/
export const KB_INDEX_VERSIONS = /^\/api\/knowledge-bases\/(?<kbId>[^/]+)\/index-versions$/
export const KB_INDEX_VERSION_CURRENT =
  /^\/api\/knowledge-bases\/(?<kbId>[^/]+)\/index-versions\/(?<ivId>[^/]+)\/current$/
