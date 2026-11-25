/**
 * 模型输出与 provider 配置归一（迁移自原项目 modules/llm/llm-json.ts）。
 * 所有“模型吐来的东西不可信”的收口处理集中在此：正文取文本、baseUrl 归一。
 * 不负责：提示词构造、HTTP 调用、业务字段语义校验。
 */

/** 普通对象判定（排除数组）。给“必须是一个 JSON 对象”的位置用。 */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 模型回复正文：字符串直接用，分段数组按 text 拼接。 */
export function normalizeChatContent(value: unknown): string {
  if (typeof value === 'string') {
    return value.trim()
  }

  if (!Array.isArray(value)) {
    return ''
  }

  return value
    .map((item) => {
      if (typeof item === 'string') {
        return item
      }

      return isPlainObject(item) && typeof item.text === 'string' ? item.text : ''
    })
    .filter(Boolean)
    .join('\n')
    .trim()
}

/** 供应商配置里的 baseUrl 可能带 /chat/completions 后缀，客户端自己会拼。 */
export function normalizeLlmBaseUrl(value?: string): string | null {
  const trimmed = value?.trim()
  if (!trimmed) return null
  return trimmed.replace(/\/chat\/completions\/?$/, '').replace(/\/$/, '')
}
