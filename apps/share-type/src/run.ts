export type ExecutionMode = 'rag' | 'agentic'

/** 过程区投影类型：三点占位 / 事实模板 / 真实 reasoning。 */
export type ProcessKind = 'dots' | 'template' | 'reasoning'

export type RunStatus = 'run' | 'ok' | 'err' | 'stopped'

export type GateStatus = 'pass' | 'degraded' | 'blocked'

export type StopReason =
  | 'sufficient_evidence'
  | 'max_attempts'
  | 'no_tool_call'
  | 'duplicate_action'
  | 'no_search_hits'
  | 'unresolved_conflict'
  | 'cancelled'
  | 'error'

/** mode 与 think 是两个独立选项，禁止合并，也禁止由 think 反推 mode。 */
export interface RunOptions {
  mode: ExecutionMode
  think: boolean
  web: boolean
  rewrite: boolean
}

export const INVALID_RUN_OPTIONS = 'INVALID_RUN_OPTIONS'

export class RunOptionError extends Error {
  readonly code = INVALID_RUN_OPTIONS

  constructor(reason: string) {
    super(reason)
    this.name = 'RunOptionError'
  }
}

/** 由 mode/think 唯一决定过程区类型；不读取 web/rewrite。 */
export function processKindOf(options: Pick<RunOptions, 'mode' | 'think'>): ProcessKind {
  if (options.mode === 'agentic') return 'reasoning'
  return options.think ? 'template' : 'dots'
}

/** Agentic 强制深度思考；非法组合直接抛错，不做静默修正。 */
export function assertRunOptions(options: RunOptions): RunOptions {
  if (options.mode === 'agentic' && !options.think) {
    throw new RunOptionError('agentic 模式必须开启深度思考，不存在可关闭入口')
  }

  return options
}

export interface AttachmentSnapshot {
  id: string
  name: string
  sizeBytes: number
}

/** 入队后不可变：composer 后续切换只影响下一次发送。 */
export interface RunSnapshot {
  runId: string
  conversationId: string
  clientMessageId: string
  mode: ExecutionMode
  think: boolean
  web: boolean
  rewrite: boolean
  kbIds: string[]
  documentIds: string[]
  query: string
  attachments: AttachmentSnapshot[]
  configVersion: number
  indexVersions: string[]
  promptVersion: string
  narrativeVersion: string | null
}

export const NARRATIVE_VERSION = 'narrative-v1'
