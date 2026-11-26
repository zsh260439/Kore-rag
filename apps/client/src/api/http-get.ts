import { resolveBaseUrl } from './chat-transport'

/**
 * 只读 JSON GET 统一兜底：非 2xx、ok 不为 true、网络异常均返回 null，
 * 调用方按 null 渲染空态，不抛异常、不伪造数据。
 */
export async function getJson<T extends object>(
  path: string,
  baseUrl?: string,
): Promise<T | null> {
  try {
    const response = await fetch(`${resolveBaseUrl(baseUrl)}${path}`)
    if (!response.ok) return null
    const raw = (await response.json()) as T & { ok?: unknown }
    if (raw.ok !== true) return null
    return raw
  } catch {
    return null
  }
}
