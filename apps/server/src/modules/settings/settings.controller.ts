import { SettingValidationError } from '@kore/share-type'
import type { HttpResponse } from '../chat/chat.controller.js'
import { SettingsService } from './settings.service.js'

/**
 * 设置 HTTP 控制器：入口只校验一次，内部靠类型流转。
 * 只有 SettingValidationError 映射 400；DB / 装配故障照常上抛，由适配器回 500。
 */
export class SettingsController {
  constructor(private readonly service: SettingsService) {}

  async read(kbId: string | undefined): Promise<HttpResponse> {
    try {
      return ok(await this.service.readState(kbId ?? null))
    } catch (error) {
      if (error instanceof SettingValidationError) return invalid(error.message)
      throw error
    }
  }

  async publish(kbId: string | undefined, body: unknown): Promise<HttpResponse> {
    if (!isValuesBody(body)) return invalid('请求体必须包含 values 对象')
    try {
      // 边界断言：body 形状已在上一行校验，值类型交给 normalizeRuntimeSettings 统一收敛。
      return ok(await this.service.publish(kbId ?? null, body.values as never), 201)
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
