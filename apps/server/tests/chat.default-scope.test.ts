import { describe, expect, it } from 'vitest'
import { resolveActiveKbScope } from '../src/modules/chat/chat.module.js'

const pool = (rows: { id: string; current_index_version_id: string }[]) => ({
  query: async () => ({ rows })
})

describe('CHAT-SCOPE-001 对话默认检索范围', () => {
  it('覆盖所有活跃且带当前索引指针的库，按查询顺序返回', async () => {
    const scope = await resolveActiveKbScope(
      pool([
        { id: 'kb-big', current_index_version_id: 'iv-big' },
        { id: 'kb-small', current_index_version_id: 'iv-small' }
      ]),
      'kore'
    )

    expect(scope).toEqual({
      kbIds: ['kb-big', 'kb-small'],
      indexVersions: ['iv-big', 'iv-small']
    })
  })

  it('没有可用库时返回 null，由调用方保留常量兜底', async () => {
    expect(await resolveActiveKbScope(pool([]), 'kore')).toBeNull()
  })

  it('只筛选带当前索引指针的活跃库，SQL 不写死库 ID', async () => {
    let sql = ''
    const scope = await resolveActiveKbScope(
      { query: async (value: string) => { sql = value; return { rows: [] } } },
      'kore'
    )

    expect(scope).toBeNull()
    expect(sql).toContain("status = 'active'")
    expect(sql).toContain('current_index_version_id IS NOT NULL')
    expect(sql).not.toContain('10000000-0000')
  })
})