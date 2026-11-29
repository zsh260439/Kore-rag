import type { RuntimeSettingsState, RuntimeSettingsValues } from '@kore/share-type'
import { resolveBaseUrl } from './chat-transport'
import { getJson } from './http-get'

export type SettingsWriteResult =
  | ({ ok: true } & RuntimeSettingsState)
  | { ok: false; status: number; code: string; message: string }

function scopeQuery(kbId: string | null): string {
  return kbId === null ? '' : `?kbId=${encodeURIComponent(kbId)}`
}

/** GET /api/settings：全局或单库当前发布配置；不可达时返回 null。 */
export async function fetchSettings(
  kbId: string | null,
  baseUrl?: string,
): Promise<({ ok: true } & RuntimeSettingsState) | null> {
  const raw = await getJson<RuntimeSettingsState>(`/api/settings${scopeQuery(kbId)}`, baseUrl)
  return raw === null ? null : { ok: true, ...raw }
}

/** PUT /api/settings：提交全量表单值；KB 作用域由服务端收敛成显式 override。 */
export async function saveSettings(
  kbId: string | null,
  values: RuntimeSettingsValues,
  baseUrl?: string,
): Promise<SettingsWriteResult> {
  let response: Response
  try {
    response = await fetch(`${resolveBaseUrl(baseUrl)}/api/settings${scopeQuery(kbId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ values }),
    })
  } catch {
    return { ok: false, status: 0, code: 'NETWORK_ERROR', message: '网络异常，设置未保存' }
  }

  let raw: { ok?: boolean; code?: string; message?: string } & RuntimeSettingsState
  try {
    raw = (await response.json()) as { ok?: boolean; code?: string; message?: string } &
      RuntimeSettingsState
  } catch {
    return {
      ok: false,
      status: response.status,
      code: 'PROVIDER_ERROR',
      message: '服务端响应不是合法 JSON',
    }
  }

  if (response.ok && raw.ok === true) return raw as { ok: true } & RuntimeSettingsState
  return {
    ok: false,
    status: response.status,
    code: raw.code ?? 'PROVIDER_ERROR',
    message: raw.message ?? '服务端未返回原因',
  }
}
