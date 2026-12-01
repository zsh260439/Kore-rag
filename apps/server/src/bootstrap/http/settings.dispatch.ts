/** settings 域路由：GET 读取、PUT 发布。 */
import type { IncomingMessage } from 'node:http'
import type { HttpResponse } from '../../modules/chat/chat.controller.js'
import type { SettingsController } from '../../modules/settings/settings.controller.js'
import { readBody, writeBadRequest } from './io.js'

export async function dispatchSettings(
  settings: SettingsController,
  req: IncomingMessage,
  path: string,
  url: URL
): Promise<HttpResponse | undefined> {
  if (path !== '/api/settings') return undefined
  const kbId = url.searchParams.get('kbId') ?? undefined
  if (req.method === 'GET') return settings.read(kbId)
  if (req.method === 'PUT') {
    const body = await readBody(req)
    if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
    return settings.publish(kbId, body as { values: Record<string, unknown> })
  }
  return undefined
}
