import type { ProcessKind, PublicError, RunStatus } from '@kore/share-type'
import type { ProcessStep } from '../process/process-steps'

export type MessageRole = 'user' | 'assistant'

export interface MessageProcess {
  kind: ProcessKind
  narrative: string
  hasAnswerDelta: boolean
}

/**
 * 消息引用位，对齐 share-type `Citation` 契约字段。
 * 标题不臆造，依次回退文档名、章节、documentId。
 * 事件缺字段按 06 §1.3 落 null，不编造占位值。
 */
export interface MessageCitation {
  n: number
  documentName: string | null
  chunkId: string | null
  documentId: string | null
  revisionId: string | null
  indexVersionId: string | null
  page: number | null
  section: string | null
  text: string | null
  /** 命中分；对齐 share-type `Citation.score` 契约字段，无真实来源时为 null，展示 —。 */
  score: number | null
}

export interface ThreadMessage {
  id: string
  role: MessageRole
  at: string
  text: string
  status: RunStatus
  /** 后端 run 标识；受理成功后回填，停止/流订阅复用。 */
  runId?: string | null
  process?: MessageProcess
  /** 由真实 run 事件归约的过程步骤；无步骤时为 undefined。 */
  steps?: ProcessStep[]
  /** 上一条真实事件的 occurredAt（ms）；用于按时间戳差计算无 ms 字段步骤的真实耗时。 */
  lastEventAt?: number
  error?: PublicError
  /** 真实证据引用；无引用时为 undefined，渲染层不产出引用区。 */
  citations?: MessageCitation[]
  /** 越界 / 悬空编号等引用映射问题；未携带时为 undefined，空数组表示已核对无问题。 */
  citationErrors?: string[]
}
