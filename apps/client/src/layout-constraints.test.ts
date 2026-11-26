import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const src = dirname(fileURLToPath(import.meta.url))

function read(relative: string): string {
  return readFileSync(join(src, relative), 'utf8')
}

/**
 * 滚动容器高度约束守卫：grid/flex 子项默认 min-height:auto，
 * 缺 min-h-0 时消息一多就把输入框顶出视口（本轮真实缺陷）。
 */
describe('LAYOUT-001 视口高度约束', () => {
  it('App 根 grid 行高被钳制在容器内', () => {
    expect(read('App.vue')).toContain('grid-rows-[minmax(0,1fr)]')
  })

  it('对话页 main 允许收缩，输入框不被消息列顶出视口', () => {
    const template = read('components/chat/ChatPage.vue').split('<script')[0]
    expect(template).toMatch(/<main class="[^"]*min-h-0/)
  })

  it('消息滚动容器自身可滚动而非撑高父级', () => {
    const template = read('components/chat/MessageTimeline.vue').split('<script')[0]
    expect(template).not.toMatch(/class="h-full/)
    expect(template).toMatch(/min-h-0/)
    expect(template).toMatch(/flex-1/)
    expect(template).toMatch(/overflow-y-auto/)
  })

  it('知识库、链路、设置与评测视图同样允许收缩', () => {
    expect(read('components/console/ModuleShell.vue').split('<script')[0]).toMatch(/<main class="[^"]*min-h-0/)
    expect(read('components/console/eval/EvalConsole.vue').split('<script')[0]).toMatch(/<main class="[^"]*min-h-0/)
  })
})