import { API_ERROR } from './errors.js'
import type { AttachmentSnapshot, ExecutionMode, ProcessKind, RunSnapshot } from './run.js'
import { NARRATIVE_VERSION, RunOptionError, assertRunOptions, processKindOf } from './run.js'

/** 显式 API 版本：缺省值只在该版本内生效，不由客户端隐式猜测。 */
export type ApiVersion = 1

export const CURRENT_API_VERSION: ApiVersion = 1

export interface SendMessageBody {
  clientMessageId: string
  query: string
  mode?: ExecutionMode
  think?: boolean
  web?: boolean
  rewrite?: boolean
  kbIds?: string[]
  documentIds?: string[]
  attachments?: AttachmentSnapshot[]
  clientConfigVersion: number
}

/** 服务端受理时补齐的字段：runId、配置与索引版本由服务端决定，不信客户端。 */
export interface SendMessageContext {
  apiVersion: ApiVersion
  conversationId: string
  runId: string
  configVersion: number
  indexVersions: string[]
  promptVersion: string
}

export interface ApiError {
  ok: false
  status: 400
  code: string
  message: string
}

export type SendMessageResult = { ok: true; snapshot: RunSnapshot } | ApiError

const VERSION_DEFAULTS: Record<ApiVersion, { mode: ExecutionMode; think: boolean; web: boolean; rewrite: boolean }> = {
  1: { mode: 'rag', think: false, web: false, rewrite: false }
}

export interface QueueSnapshot {
  queueId: string
  conversationId: string
  runId: string
  status: 'wait' | 'run'
  position: number
  mode: ExecutionMode
  think: boolean
  processKind: ProcessKind
  enqueuedAt: string
}

/** POST /api/chat/stream 请求体：按 runId 订阅已持久化事件流。 */
export interface ChatStreamBody {
  runId: string
}

/** POST /api/runs/:runId/cancel 请求体；reason 仅记录，不改变停止语义。 */
export interface RunCancelBody {
  reason?: string
}

/**
 * 受理发送请求：属外部输入边界，只在此处做必要校验；缺省值按显式 API 版本补齐。
 * 非法 agentic+think=false 一律 400，不静默改成 true。
 */
export function parseSendMessage(body: SendMessageBody, context: SendMessageContext): SendMessageResult {
  const defaults = VERSION_DEFAULTS[context.apiVersion]
  const options = {
    mode: body.mode ?? defaults.mode,
    think: body.think ?? defaults.think,
    web: body.web ?? defaults.web,
    rewrite: body.rewrite ?? defaults.rewrite
  }

  if (!body.clientMessageId) {
    return { ok: false, status: 400, code: API_ERROR.invalidInput, message: '缺少 clientMessageId' }
  }
  if (!body.query.trim()) {
    return { ok: false, status: 400, code: API_ERROR.invalidInput, message: 'query 不能为空' }
  }

  try {
    assertRunOptions(options)
  } catch (error) {
    if (error instanceof RunOptionError) {
      return { ok: false, status: 400, code: error.code, message: error.message }
    }
    throw error
  }

  return {
    ok: true,
    snapshot: {
      runId: context.runId,
      conversationId: context.conversationId,
      clientMessageId: body.clientMessageId,
      ...options,
      kbIds: body.kbIds ?? [],
      documentIds: body.documentIds ?? [],
      query: body.query.trim(),
      attachments: body.attachments ?? [],
      configVersion: context.configVersion,
      indexVersions: context.indexVersions,
      promptVersion: context.promptVersion,
      narrativeVersion: options.mode === 'rag' && options.think ? NARRATIVE_VERSION : null
    }
  }
}

/** 202 排队快照必须带 mode/think/processKind：队列项与 run 不能只存一种。 */
export function queueSnapshotOf(
  snapshot: RunSnapshot,
  meta: { queueId: string; status: 'wait' | 'run'; position: number; enqueuedAt: string }
): QueueSnapshot {
  return {
    ...meta,
    conversationId: snapshot.conversationId,
    runId: snapshot.runId,
    mode: snapshot.mode,
    think: snapshot.think,
    processKind: processKindOf(snapshot)
  }
}
