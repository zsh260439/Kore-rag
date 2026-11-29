import {
  PLACEHOLDER,
  asNumber,
  asRecord,
  asString,
  msText,
} from './trace-model'
import type { InspModel, KvRowModel } from './trace-detail-types'

function kvValue(value: unknown): string {
  if (value === null || value === undefined) return PLACEHOLDER
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return JSON.stringify(value)
}

function kvRows(obj: Record<string, unknown>): KvRowModel[] {
  return Object.entries(obj).map(([k, v]) => ({ k, v: kvValue(v), mono: true }))
}

export function buildInsp(span: Record<string, unknown>, runId: string, totalMs: number): InspModel {
  const ms = asNumber(span.ms)
  const start = asNumber(span.start)
  const ratio = totalMs > 0 && ms !== null ? (ms / totalMs) * 100 : null
  const err = asRecord(span.error)
  const params = asRecord(span.params) ?? {}
  const input = asRecord(span.input) ?? {}
  const output = asRecord(span.output) ?? {}
  const payloadInfo = {
    name: asString(span.name) ?? PLACEHOLDER,
    service: asString(span.service),
    ms,
    start,
    status: typeof span.status === 'string' ? span.status : null,
    params,
    input,
    output,
    error: err,
  }
  return {
    name: payloadInfo.name,
    spanId: asString(span.span) ?? runId,
    status: payloadInfo.status,
    rows: [
      { k: '开始', v: start !== null ? `+${start}ms` : PLACEHOLDER, mono: true },
      { k: '耗时', v: msText(ms), mono: true },
      { k: '占比', v: ratio !== null ? `${ratio.toFixed(1)}%` : PLACEHOLDER, mono: true },
      { k: 'service', v: asString(span.service) ?? PLACEHOLDER, mono: true },
    ],
    params: kvRows(params),
    input: kvRows(input),
    output: kvRows(output),
    error: err
      ? { code: asString(err.code) ?? PLACEHOLDER, message: asString(err.message) ?? PLACEHOLDER }
      : null,
    payloadText: JSON.stringify(payloadInfo, null, 2),
  }
}

/* -------------------------------------------------------------------------- */
/* JSON 语法分词（供载荷 pre 按基准着色）                                        */
/* -------------------------------------------------------------------------- */

export type JsonTokenKind = 'key' | 'str' | 'num' | 'lit' | 'plain'

export interface JsonToken {
  text: string
  kind: JsonTokenKind
}

const JSON_TOKEN_RE = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g

/** 把 JSON 文本切为 key / string / number / literal / plain 片段，拼接还原原文。 */
export function jsonTokens(text: string): JsonToken[] {
  const tokens: JsonToken[] = []
  let last = 0
  for (const match of text.matchAll(JSON_TOKEN_RE)) {
    const index = match.index ?? 0
    if (index > last) tokens.push({ text: text.slice(last, index), kind: 'plain' })
    if (match[1] !== undefined) {
      const colon = match[2] ?? ''
      tokens.push({ text: match[1] + colon, kind: match[2] ? 'key' : 'str' })
    }
    else if (match[3] !== undefined) tokens.push({ text: match[3], kind: 'lit' })
    else tokens.push({ text: match[4], kind: 'num' })
    last = index + match[0].length
  }
  if (last < text.length) tokens.push({ text: text.slice(last), kind: 'plain' })
  return tokens
}

