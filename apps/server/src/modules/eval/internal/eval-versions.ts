import { randomUUID } from 'node:crypto'
import type {
  CreateEvalIndexBody,
  EvalConfigParams,
  EvalConfigState,
  EvalConfigVersionRow,
  EvalIndexVersionRow,
  EvalPromptRow,
  SaveEvalPromptBody
} from '@kore/share-type'
import { nextVersionLabel } from './eval-ids.js'
import {
  iso,
  toConfigVersionRow,
  toIndexVersionRow,
  toPresetRow,
  toPromptRow,
  type Row
} from './eval-mappers.js'
import { EvalRepo } from './eval-repo.js'

export class EvalVersionNotFoundError extends Error {
  constructor(message = '版本不存在') {
    super(message)
    this.name = 'EvalVersionNotFoundError'
  }
}

/** 配置、索引、Prompt 的版本读写；三者共享 nextLabel 与「单当前行」切换模式。 */
export class EvalVersions extends EvalRepo {
  async configState(): Promise<EvalConfigState> {
    const [versions, presets] = await Promise.all([
      this.pool.query(
        `SELECT * FROM ${this.table('eval_config_versions')} ORDER BY created_at DESC`
      ),
      this.pool.query(`SELECT * FROM ${this.table('eval_presets')} ORDER BY sort_order`)
    ])
    const rows = (versions.rows as Row[]).map(toConfigVersionRow)
    const current = rows.find((row) => row.current) ?? null
    return {
      current,
      params: current?.params ?? {},
      versions: rows,
      presets: (presets.rows as Row[]).map(toPresetRow)
    }
  }

  async saveConfig(params: EvalConfigParams): Promise<EvalConfigVersionRow> {
    const label = await this.nextLabelFor('eval_config_versions')
    const id = randomUUID()
    const note = `阈值 ${params.threshold} · 生成 ${params.maxTokens}`
    await this.transaction(async (client) => {
      await client.query(
        `UPDATE ${this.table('eval_config_versions')} SET is_current = false WHERE is_current`
      )
      await client.query(
        `INSERT INTO ${this.table('eval_config_versions')} (id, label, note, params, is_current)
         VALUES ($1,$2,$3,$4::jsonb,true)`,
        [id, label, note, JSON.stringify(params)]
      )
    })
    return { id, label, note, params, createdAt: new Date().toISOString(), createdBy: 'api', current: true }
  }

  async rollbackConfig(label: string): Promise<EvalConfigVersionRow> {
    const target = await this.pool.query(
      `SELECT * FROM ${this.table('eval_config_versions')} WHERE label = $1`,
      [label]
    )
    if (target.rows.length === 0) throw new EvalVersionNotFoundError('配置版本不存在')
    const row = target.rows[0] as Row
    await this.transaction(async (client) => {
      await client.query(
        `UPDATE ${this.table('eval_config_versions')} SET is_current = false WHERE is_current`
      )
      await client.query(
        `UPDATE ${this.table('eval_config_versions')} SET is_current = true WHERE id = $1`,
        [String(row.id)]
      )
    })
    return toConfigVersionRow({ ...row, is_current: true })
  }

  async indexVersions(): Promise<EvalIndexVersionRow[]> {
    const result = await this.pool.query(
      `SELECT * FROM ${this.table('eval_index_versions')} ORDER BY created_at DESC`
    )
    return (result.rows as Row[]).map(toIndexVersionRow)
  }

  async createIndexVersion(body: CreateEvalIndexBody): Promise<EvalIndexVersionRow> {
    const label = await this.nextLabelFor('eval_index_versions')
    const id = randomUUID()
    await this.transaction(async (client) => {
      await client.query(
        `UPDATE ${this.table('eval_index_versions')} SET is_current = false WHERE is_current`
      )
      await client.query(
        `INSERT INTO ${this.table('eval_index_versions')}
           (id, label, embedding, dimensions, chunk_size, overlap, splitter, status, is_current)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'dirty',true)`,
        [id, label, body.embedding, body.dimensions, body.chunkSize, body.overlap, body.splitter]
      )
    })
    const created = (await this.indexVersions()).find((row) => row.id === id)
    if (created === undefined) throw new EvalVersionNotFoundError('索引版本不存在')
    return created
  }

  async activateIndexVersion(id: string): Promise<EvalIndexVersionRow> {
    const target = await this.pool.query(
      `SELECT id FROM ${this.table('eval_index_versions')} WHERE id = $1`,
      [id]
    )
    if (target.rows.length === 0) throw new EvalVersionNotFoundError('索引版本不存在')
    await this.transaction(async (client) => {
      await client.query(
        `UPDATE ${this.table('eval_index_versions')} SET is_current = false WHERE is_current`
      )
      await client.query(
        `UPDATE ${this.table('eval_index_versions')} SET is_current = true WHERE id = $1`,
        [id]
      )
    })
    return (await this.indexVersions()).find((row) => row.id === id)!
  }

  async prompts(): Promise<EvalPromptRow[]> {
    const [templates, versions] = await Promise.all([
      this.pool.query(
        `SELECT * FROM ${this.table('eval_prompt_templates')} ORDER BY sort_order`
      ),
      this.pool.query(
        `SELECT template_key, label, created_at FROM ${this.table('eval_prompt_versions')}
          ORDER BY created_at DESC`
      )
    ])
    const historyRows = versions.rows as Row[]
    return (templates.rows as Row[]).map((row) =>
      toPromptRow(
        row,
        row.vars as Array<{ key: string; value: string }>,
        historyRows
          .filter((item) => String(item.template_key) === String(row.key))
          .map((item) => ({ label: String(item.label), createdAt: iso(item.created_at) }))
      )
    )
  }

  async savePrompt(key: string, body: SaveEvalPromptBody): Promise<EvalPromptRow> {
    const current = await this.pool.query(
      `SELECT * FROM ${this.table('eval_prompt_templates')} WHERE key = $1`,
      [key]
    )
    if (current.rows.length === 0) throw new EvalVersionNotFoundError('Prompt 模板不存在')
    // 版本号取历史最大值 +1：回退后 current_label 会变小，不能以它为基数，否则撞唯一键。
    const max = await this.pool.query(
      `SELECT max(CAST(substring(label from 2) AS integer)) AS n
         FROM ${this.table('eval_prompt_versions')} WHERE template_key = $1`,
      [key]
    )
    const label = `v${Number((max.rows[0] as Row).n ?? 0) + 1}`
    await this.transaction(async (client) => {
      await client.query(
        `INSERT INTO ${this.table('eval_prompt_versions')} (id, template_key, label, body)
         VALUES ($1,$2,$3,$4)`,
        [randomUUID(), key, label, body.body]
      )
      await client.query(
        `UPDATE ${this.table('eval_prompt_templates')}
            SET body = $2, vars = $3::jsonb, current_label = $4 WHERE key = $1`,
        [key, body.body, JSON.stringify(body.variables), label]
      )
    })
    return (await this.prompts()).find((row) => row.key === key)!
  }

  async rollbackPrompt(key: string, label: string): Promise<EvalPromptRow> {
    const target = await this.pool.query(
      `SELECT body FROM ${this.table('eval_prompt_versions')}
        WHERE template_key = $1 AND label = $2`,
      [key, label]
    )
    if (target.rows.length === 0) throw new EvalVersionNotFoundError('Prompt 版本不存在')
    await this.pool.query(
      `UPDATE ${this.table('eval_prompt_templates')} SET body = $2, current_label = $3 WHERE key = $1`,
      [key, String((target.rows[0] as Row).body), label]
    )
    return (await this.prompts()).find((row) => row.key === key)!
  }

  async nextLabelFor(table: string): Promise<string> {
    return nextVersionLabel(this.pool, this.table(table))
  }
}
