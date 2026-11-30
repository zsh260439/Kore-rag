/**
 * LLM 输出的唯一收口处（逐字移植自基准 modules/llm/llm-json.ts）。
 * 负责：JSON 截取与兜底解析、字段级单行化/去重。
 * 不负责：提示词构造、HTTP 调用、各业务字段的语义校验。
 *
 * 适配说明：基准文件还含 isPlainObject / normalizeChatContent / normalizeLlmBaseUrl，
 * 它们只服务 ChatOpenAI 响应归一与 baseUrl 处理；本移植改用注入 analyze(prompt) 后无消费方，
 * 故删除（见偏离清单）。
 */

import { uniqueStrings } from './dedupe.js'
import { singleLineOrEmpty } from './text.js'

/**
 * 宽松对象判定：数组也会通过。
 * 保留历史语义——调用方若需要区分数组，请先用 Array.isArray 判或改用 isPlainObject。
 */
export function isJsonRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** 从模型回复里截出 JSON 主体（容忍 ```json 包裹、前后废话与首尾空白）。 */
export function extractJsonText(value: string): string | null {
  const trimmed = value
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '')
    .trim()
  const start = trimmed.indexOf('{')
  const end = trimmed.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) {
    return null
  }

  return trimmed.slice(start, end + 1)
}

/** JSON.parse 的兜底：模型输出不保证合法，失败给 null。 */
export function safeJsonParse(value: string): unknown {
  try {
    return JSON.parse(value)
  } catch {
    return null
  }
}

/** 单行化：非字符串给空串，字符串压空白并 trim。 */
export function normalizeSingleLine(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

/** 模型/DB 里的字符串数组：逐个单行化（含 NFKC）、去空、大小写不敏感去重、截断。 */
export function normalizeStringArray(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) {
    return []
  }

  return uniqueStrings(value.map((item) => singleLineOrEmpty(item))).slice(0, limit)
}
