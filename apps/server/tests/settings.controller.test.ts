import { describe, expect, it } from 'vitest'
import type { Pool } from 'pg'
import { SettingValidationError } from '@kore/share-type'
import { SettingsController } from '../src/modules/settings/settings.controller.js'
import { SettingsService } from '../src/modules/settings/settings.service.js'

const SCHEMA = 'kore_settings_controller_test'

/** 只桩掉 SQL 往返：service 的归一化、diff、版本推进全部走真实实现。 */
function controllerWithRows(rows: unknown[]): SettingsController {
  const pool = {
    query: async () => ({ rows })
  } as unknown as Pool
  return new SettingsController(new SettingsService({ pool, schema: SCHEMA }))
}

describe('SETTINGS-CONTROLLER-001 错误映射', () => {
  it('库里存的非法值在读取时上抛，不伪装成客户端 400', async () => {
    const controller = controllerWithRows([
      { version: 3, values: { 'retrieval.workspaceTopK': 'not-a-number' }, created_at: new Date() }
    ])

    await expect(controller.read(undefined)).rejects.toBeInstanceOf(SettingValidationError)
  })

  it('DB 故障照常上抛，由适配器回 500，不伪装成 400', async () => {
    const pool = {
      query: async () => {
        throw new Error('connect ECONNREFUSED')
      }
    } as unknown as Pool
    const controller = new SettingsController(new SettingsService({ pool, schema: SCHEMA }))

    await expect(controller.read(undefined)).rejects.toThrow('connect ECONNREFUSED')
  })
})
