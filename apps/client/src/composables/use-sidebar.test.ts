import { describe, expect, it } from 'vitest'
import { useSidebar } from './use-sidebar'

const NOW = new Date(2026, 10, 23, 9, 41, 0).getTime()

function createSidebar() {
  let n = 0
  return useSidebar({ nextId: () => `c-${(n += 1)}`, now: () => NOW })
}

describe('SIDEBAR-001 视图切换', () => {
  it('默认进入对话视图，并可切换到知识库、链路追踪与评测台', () => {
    const sidebar = createSidebar()

    expect(sidebar.view.value).toBe('chat')
    sidebar.go('kb')
    expect(sidebar.view.value).toBe('kb')
    sidebar.go('trace')
    expect(sidebar.view.value).toBe('trace')
    sidebar.go('eval')
    expect(sidebar.view.value).toBe('eval')
    sidebar.go('chat')
    expect(sidebar.view.value).toBe('chat')
  })
})

describe('SIDEBAR-002 真实本地会话', () => {
  it('初始只有一条真实新会话，不预置静态样例', () => {
    const sidebar = createSidebar()

    expect(sidebar.conversations.value).toHaveLength(1)
    expect(sidebar.conversations.value[0].title).toBe('新会话')
    expect(sidebar.active.value?.id).toBe(sidebar.conversations.value[0].id)
  })

  it('新建会话插入列表顶部并立即选中', () => {
    const sidebar = createSidebar()
    const firstId = sidebar.active.value?.id

    sidebar.create()

    expect(sidebar.conversations.value).toHaveLength(2)
    expect(sidebar.active.value?.id).not.toBe(firstId)
    expect(sidebar.conversations.value[0].id).toBe(sidebar.active.value?.id)
  })

  it('选择会话只切换真实列表中的对象', () => {
    const sidebar = createSidebar()
    const firstId = sidebar.active.value?.id
    sidebar.create()

    sidebar.select(firstId!)

    expect(sidebar.active.value?.id).toBe(firstId)
  })

  it('首条用户问题可重命名当前会话', () => {
    const sidebar = createSidebar()

    sidebar.renameActive('冷链药品运输温度要求')

    expect(sidebar.active.value?.title).toBe('冷链药品运输温度要求')
  })
})

describe('SIDEBAR-003 会话搜索', () => {
  it('按标题大小写不敏感过滤，空查询返回全部', () => {
    const sidebar = createSidebar()
    sidebar.renameActive('冷链药品运输温度要求')
    sidebar.create()
    sidebar.renameActive('偏差记录的字段口径')

    sidebar.query.value = '冷链'
    expect(sidebar.filtered.value.map((item) => item.title)).toEqual(['冷链药品运输温度要求'])

    sidebar.query.value = '不存在'
    expect(sidebar.filtered.value).toEqual([])

    sidebar.query.value = '  '
    expect(sidebar.filtered.value).toHaveLength(2)
  })
})

describe('SIDEBAR-004 删除会话', () => {
  it('删除当前会话后选中剩余首条；删空后保留一条真实新会话', () => {
    const sidebar = createSidebar()
    const firstId = sidebar.active.value?.id
    sidebar.create()
    const secondId = sidebar.active.value?.id

    sidebar.remove(secondId!)
    expect(sidebar.active.value?.id).toBe(firstId)

    sidebar.remove(firstId!)
    expect(sidebar.conversations.value).toHaveLength(1)
    expect(sidebar.conversations.value[0].title).toBe('新会话')
  })
})

describe('SIDEBAR-005 侧栏收起', () => {
  it('默认展开，toggle 在展开/收起间切换', () => {
    const sidebar = createSidebar()

    expect(sidebar.collapsed.value).toBe(false)
    sidebar.toggleCollapsed()
    expect(sidebar.collapsed.value).toBe(true)
    sidebar.toggleCollapsed()
    expect(sidebar.collapsed.value).toBe(false)
  })
})

describe('SIDEBAR-006 设置视图', () => {
  it('可切换到设置视图，与其余视图互斥', () => {
    const sidebar = createSidebar()

    sidebar.go('set')
    expect(sidebar.view.value).toBe('set')
    sidebar.go('chat')
    expect(sidebar.view.value).toBe('chat')
  })
})

describe('SIDEBAR-007 会话草稿', () => {
  it('每个会话保留独立草稿，切换不丢失', () => {
    const sidebar = createSidebar()
    const firstId = sidebar.active.value.id

    sidebar.active.value.draft = '第一个草稿'
    sidebar.create()
    expect(sidebar.active.value.draft).toBe('')

    sidebar.active.value.draft = '第二个草稿'
    sidebar.select(firstId)
    expect(sidebar.active.value.draft).toBe('第一个草稿')
  })
})

describe('SIDEBAR-008 会话分组与相对时间', () => {
  it('新会话没有时间戳：分组为 null，相对时间显示 —', () => {
    const sidebar = createSidebar()

    expect(sidebar.entries.value).toHaveLength(1)
    const entry = sidebar.entries.value[0]
    expect(entry.conversation.id).toBe(sidebar.active.value.id)
    expect(entry.group).toBeNull()
    expect(entry.time).toBe('—')
  })

  it('发送消息后 touchActive 打上当前时间戳，entries 派生今天分组与时分', () => {
    const sidebar = createSidebar()

    sidebar.touchActive()

    expect(sidebar.active.value.updatedAt).toBe(NOW)
    const entry = sidebar.entries.value[0]
    expect(entry.group).toBe('今天')
    expect(entry.time).toBe('09:41')
  })

  it('entries 跟随搜索过滤结果', () => {
    const sidebar = createSidebar()
    sidebar.renameActive('冷链药品运输温度要求')
    sidebar.create()
    sidebar.renameActive('偏差记录的字段口径')

    sidebar.query.value = '冷链'

    expect(sidebar.entries.value.map((item) => item.conversation.title)).toEqual(['冷链药品运输温度要求'])
  })
})