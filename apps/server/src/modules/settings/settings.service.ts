import type { Pool, PoolClient } from 'pg'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  DEFAULT_RUNTIME_SETTINGS,
  RUNTIME_SETTING_FIELDS,
  mergeRuntimeSettings,
  normalizeRuntimeOverrides,
  normalizeRuntimeSettings,
  type RuntimeSettingsState,
  type RuntimeSettingsValues
} from '@kore/share-type'

export interface SettingsServiceDeps {
  pool: Pool
  schema: string
}

interface VersionRow {
  version: number
  values: Record<string, unknown>
  created_at: Date
}

/**
 * 运行设置服务：全局 published + 单库显式 override，两者都落配置版本表。
 * 发布 = 校验 → 版本 +1 → 切换 current；旧版本保留，已运行 run 的快照不受影响。
 */
export class SettingsService {
  constructor(private readonly deps: SettingsServiceDeps) {}

  async ensureSchema(): Promise<void> {
    const sql = readFileSync(SCHEMA_SQL, 'utf8')
      .replace(/CREATE SCHEMA IF NOT EXISTS kore;/g, `CREATE SCHEMA IF NOT EXISTS ${this.deps.schema};`)
      .replace(/\bkore\./g, `${this.deps.schema}.`)
    await this.deps.pool.query(sql)
  }

  async readState(kbId: string | null): Promise<RuntimeSettingsState> {
    const global = await this.readScope(GLOBAL_SCOPE)
    const override = kbId === null ? null : await this.readScope(kbId)
    const globalValues = global.values ?? { ...DEFAULT_RUNTIME_SETTINGS }
    const overrideValues = override?.values ?? null
    const values = mergeRuntimeSettings(globalValues, overrideValues)

    return {
      scope: kbId === null ? 'global' : 'kb',
      values,
      global: globalValues,
      override: kbId === null ? null : diffValues(globalValues, overrideValues ?? {}),
      version: override?.version ?? global.version,
      updatedAt: latestTimestamp(global.createdAt, override?.createdAt ?? null)
    }
  }

  async publish(
    kbId: string | null,
    values: Record<string, unknown>
  ): Promise<RuntimeSettingsState> {
    const scope = kbId ?? GLOBAL_SCOPE
    const global = await this.readScope(GLOBAL_SCOPE)
    const globalValues = global.values ?? { ...DEFAULT_RUNTIME_SETTINGS }
    const normalized = normalizeRuntimeSettings(values)
    const stored = kbId === null ? normalized : diffValues(globalValues, normalized)

    const client = await this.deps.pool.connect()
    try {
      await client.query('BEGIN')
      // 同一 scope 的发布串行化：版本号与 current 切换必须在同一事务内，
      // 否则两个并发发布会算出同一 version，撞唯一索引后回 500。
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [this.table + scope])
      const version = await this.nextVersion(scope, client)
      await client.query(
        `UPDATE ${this.table} SET is_current = false WHERE scope = $1 AND is_current`,
        [scope]
      )
      await client.query(
        `INSERT INTO ${this.table} (id, scope, version, values, is_current)
         VALUES (gen_random_uuid(), $1, $2, $3::jsonb, true)`,
        [scope, version, JSON.stringify(stored)]
      )
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }

    return this.readState(kbId)
  }

  private get table(): string {
    return `${this.deps.schema}.runtime_settings_versions`
  }

  private async readScope(scope: string): Promise<{
    version: number
    values: RuntimeSettingsValues | null
    createdAt: string | null
  }> {
    const result = await this.deps.pool.query(
      `SELECT version, values, created_at FROM ${this.table}
        WHERE scope = $1 AND is_current LIMIT 1`,
      [scope]
    )
    const row = result.rows[0] as VersionRow | undefined
    if (row === undefined) {
      return { version: 0, values: null, createdAt: null }
    }
    return {
      version: Number(row.version),
      values:
        scope === GLOBAL_SCOPE
          ? normalizeRuntimeSettings(row.values)
          : normalizeRuntimeOverrides(row.values),
      createdAt: row.created_at.toISOString()
    }
  }

  private async nextVersion(scope: string, client: PoolClient): Promise<number> {
    const result = await client.query(
      `SELECT COALESCE(MAX(version), 0)::int AS version FROM ${this.table} WHERE scope = $1`,
      [scope]
    )
    return Number((result.rows[0] as { version: number }).version) + 1
  }
}

const SCHEMA_SQL = fileURLToPath(new URL('./internal/settings-schema.sql', import.meta.url))
const GLOBAL_SCOPE = 'global'

/**
 * 单库只保留与全局不同的键；保存全量表单时也先收敛成差异集。
 * 缺失键必须先跳过：`undefined !== global[key]` 为真，会把未覆盖项算成差异，
 * 让 override 凭空长出 21 个键（其中 20 个值为 undefined）。
 */
function diffValues(
  global: RuntimeSettingsValues,
  values: RuntimeSettingsValues
): RuntimeSettingsValues {
  return Object.fromEntries(
    RUNTIME_SETTING_FIELDS.filter(
      (field) => field.key in values && values[field.key] !== global[field.key]
    ).map((field) => [field.key, values[field.key]])
  )
}

function latestTimestamp(left: string | null, right: string | null): string | null {
  if (left === null) return right
  if (right === null) return left
  return left > right ? left : right
}
