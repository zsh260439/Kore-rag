// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import StatusBadge from './StatusBadge.vue'

const sourceOf = (name: string) => readFileSync(join(__dirname, name), 'utf8')

describe('KBCONSOLE-005 状态徽标单一来源', () => {
  it('三个面板不再各自定义 .badge，样式只保留一份', () => {
    const duplicated = ['KbListPanel.vue', 'KbDetailPanel.vue', 'DocumentDetailSheet.vue'].filter(
      (name) => /^\.badge\s*\{/m.test(sourceOf(name)),
    )
    expect(duplicated).toEqual([])
  })

  it('按 v4 知识库页徽标度量渲染：7px 内边距、10px 圆角、5px 圆点', () => {
    const style = sourceOf('StatusBadge.vue')
    expect(style).toContain('padding: 0 7px')
    expect(style).toContain('border-radius: 10px')
    expect(style).toMatch(/\.badge \.b \{[^}]*width: 5px/)
  })

  it('处理中沿用 v4 的呼吸点动画，避免状态看起来静止', () => {
    const style = sourceOf('StatusBadge.vue')
    expect(style).toMatch(/\.badge\.prog \.b \{[^}]*animation/)
    expect(style).toContain('@keyframes pulse')
  })

  it('渲染 tone 类与文案，并保留 v4 的结构（span.badge > i.b）', () => {
    const wrapper = mount(StatusBadge, { props: { tone: 'ok', label: '就绪' } })

    expect(wrapper.classes()).toEqual(['badge', 'ok'])
    expect(wrapper.findAll('i.b')).toHaveLength(1)
    expect(wrapper.text()).toBe('就绪')
  })
})
