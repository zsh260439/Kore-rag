/**
 * 负责：执行器对外错误投影与流式指标计算。
 * 不负责：执行编排、事件顺序与持久化。
 * 被谁调用：rag-run-executor。
 */
import type { GenerationTrace, PublicError } from '@kore/share-type'
import { API_ERROR } from '@kore/share-type'
import { RetrievalScopeError } from '../../retrieval/retrieval.service.js'
import type { RunState } from './run-contracts.js'

export function toPublicError(cause: unknown): PublicError {
  if (cause instanceof RetrievalScopeError) {
    return { code: cause.code, message: cause.message, stage: '检索', details: null, requestId: null, spanId: null }
  }

  return {
    code: API_ERROR.providerError,
    message: cause instanceof Error ? cause.message : '执行失败',
    stage: null,
    details: null,
    requestId: null,
    spanId: null
  }
}

/** 流式指标：ttft 取首个 delta 相对 run 起点；ms 取首末 delta 间隔；rate/peak 由真实字符与时间窗计算。 */
export function buildStreamTrace(state: RunState): GenerationTrace['stream'] {
  const chars = [...state.answer].length
  const samples = state.deltaSamples
  const first = samples[0]?.at ?? null
  const last = samples.at(-1)?.at ?? null
  const ms = first !== null && last !== null ? last - first : null

  return {
    chunks: samples.length,
    batches: null,
    chars,
    ms,
    rate: ms !== null && ms > 0 ? Number((chars / (ms / 1000)).toFixed(2)) : null,
    peak: computePeak(samples)
  }
}

function computePeak(samples: Array<{ at: number; chars: number }>): number | null {
  if (samples.length === 0) return null

  let peak = 0
  for (const [index, sample] of samples.entries()) {
    let windowChars = 0
    for (const later of samples.slice(index)) {
      if (later.at - sample.at > 1000) break
      windowChars += later.chars
    }
    peak = Math.max(peak, windowChars)
  }

  return peak
}
