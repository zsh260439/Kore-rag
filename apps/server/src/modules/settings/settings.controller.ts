import { SettingValidationError } from '@kore/share-type'
import type { HttpResponse } from '../chat/chat.controller.js'
import { SettingsService } from './settings.service.js'

/**
 * 设置 HTTP 控制器：入口只校验一次，内部靠类型流转。
 * 只有发布请求的 SettingValidationError 映射 400；读路径不接客户端输入，
 * 库内数据非法与 DB 故障一样照常上抛，由适配器回 500。
 */
export class SettingsController {
  constructor(private readonly service: SettingsService) {}

  async read(kbId: string | undefined): Promise<HttpResponse> {
    return ok(await this.service.readState(kbId ?? null))
  }

  async publish(kbId: string | undefined, body: unknown): Promise<HttpResponse> {
    if (!isValuesBody(body)) return invalid('请求体必须包含 values 对象')
    try {
      return ok(await this.service.publish(kbId ?? null, body.values), 201)
    } catch (error) {
      if (error instanceof SettingValidationError) return invalid(error.message)
      throw error
    }
  }
}

function isValuesBody(body: unknown): body is { values: Record<string, unknown> } {
  if (typeof body !== 'object' || body === null) return false
  const values = (body as { values?: unknown }).values
  return typeof values === 'object' && values !== null && !Array.isArray(values)
}

function ok(payload: object, status = 200): HttpResponse {
  return { status, body: { ok: true, ...payload }, contentType: 'application/json' }
}

function invalid(message: string): HttpResponse {
  return {
    status: 400,
    body: { ok: false, status: 400, code: 'INVALID_INPUT', message },
    contentType: 'application/json'
  }
}
