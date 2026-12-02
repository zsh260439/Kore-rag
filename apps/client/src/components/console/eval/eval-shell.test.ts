import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const source = readFileSync(join(__dirname, 'EvalConsole.vue'), 'utf8')
const template = source.split('<script')[0]

describe('EVAL-SHELL-001 两级导航与主壳对齐', () => {
  it('一级分区来自 EVAL_GROUPS，二级页签来自当前组', () => {
    expect(template).toMatch(/v-for="group in EVAL_GROUPS"/)
    expect(template).toMatch(/v-for="page in visiblePages"/)
  })

  it('一级导航点击切换到该组首个子页，组内页签切换页面', () => {
    expect(template).toMatch(/@click="goGroup\(group\.id\)"/)
    expect(template).toMatch(/@click="go\(page\.id\)"/)
  })

  it('页头标题取自当前页面元数据，主区域可收缩', () => {
    expect(template).toMatch(/\{\{ meta\.title \}\}/)
    expect(template).toMatch(/<main class="[^"]*min-h-0/)
  })

  it('不再自带独立侧栏与返回对话入口，由主壳承担模块导航', () => {
    expect(template).not.toMatch(/<aside/)
    expect(template).not.toMatch(/aria-label="返回对话"/)
  })
})
