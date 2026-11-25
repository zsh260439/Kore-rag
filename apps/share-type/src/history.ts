import type { PublicError } from './trace.js'
import type { ExecutionMode, ProcessKind, RunStatus } from './run.js'

/**
 * 历史 / 会话 / run 列表 / 附件登记契约。
 * 本期历史视图由进程内已登记 run 派生，无独立持久化表；无真实来源的时间/模型字段保持 null。
 */

/** 会话摘要：按 conversationId 分组的只读派生视图。 */
export interface ConversationSummary {
  conversationId: string
  /** 由首条用户 query 截断得到的本地标题；无持久化标题来源。 */
  title: string
  mode: ExecutionMode
  think: boolean
  processKind: ProcessKind
  lastStatus: RunStatus
  runCount: number
  messageCount: number
  startedAt: string | null
  updatedAt: string | null
}

/** 会话内一条消息：每个已登记 run 派生一对 user / assistant 消息。 */
export interface ConversationMessage {
  id: string
  role: 'user' | 'assistant'
  conversationId: string
  runId: string
  clientMessageId: string
  mode: ExecutionMode
  think: boolean
  processKind: ProcessKind
  text: string
  status: RunStatus
  narrativeVersion: string | null
  createdAt: string | null
  error: PublicError | null
}

/** run 列表项：链路追踪面板的只读索引，明细仍走 GET /runs/:id。 */
export interface RunSummary {
  runId: string
  conversationId: string
  mode: ExecutionMode
  think: boolean
  processKind: ProcessKind
  status: RunStatus
  query: string
  narrativeVersion: string | null
  startedAt: string | null
  model: string | null
}

/** 附件登记记录：元数据持久化到 PG，但文件内容仍不落盘、不解析、不进索引管线。 */
export interface AttachmentRecord {
  id: string
  name: string
  sizeBytes: number
  ext: string | null
  uploadedAt: string
  /** memory-fixture：进程内存登记；pg-meta-only：元数据落 kore.chat_attachments，内容仍不落盘。 */
  storage: 'memory-fixture' | 'pg-meta-only'
}

/** POST /api/chat/attachments 请求体；当前只登记元数据，不接收文件流。 */
export interface AttachmentUploadBody {
  name: string
  sizeBytes: number
}
