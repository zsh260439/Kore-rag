import type { Pool } from 'pg'
import { SettingsController } from './settings.controller.js'
import { SettingsService } from './settings.service.js'

export interface SettingsModuleDeps {
  pool: Pool
  schema: string
}

/** settings 模块装配根：service 持有配置版本 SQL，controller 只做边界校验与错误映射。 */
export function createSettingsModule(deps: SettingsModuleDeps) {
  const service = new SettingsService(deps)
  const controller = new SettingsController(service)
  return { service, controller }
}
