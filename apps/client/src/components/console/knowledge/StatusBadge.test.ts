// @vitest-environment happy-dom
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import StatusBadge from './StatusBadge.vue'

/** 样式可能抽到同名 .css；扫源码守卫时两处都看，避免样式中转后漏检。 */
const sourceOf = (name: string) => {
  const base = readFileSync(join(__dirname, name), 'utf8')
  if (!name.endsWith('.vue')) return base
  const cssPath = join(__dirname, name.replace(/\.vue$/, '.css'))
  return existsSync(cssPath) ? base + readFileSync(cssPath, 'utf8') : base
}

describe('KBCONSOLE-005 状态徽标单一来源', () => {
  it('三个面板不再各自定义 .badge，样式只保留一份', () => {
    const duplicated = ['KbListPanel.vue', 'KbDetailPanel.vue', 'DocumentDetailSheet.vue'].filter(
      (name) => /^\.badge\s*\{/m.test(sourceOf(name)),
    )
    expect(duplicated).toEqual([])
  })

  it('按仓库实测基线渲染徽标度量：8px 内边距、999px 圆角、16.5px 行高', () => {
    const style = sourceOf('StatusBadge.vue')
    expect(style).toContain('padding: 0 8px')
    expect(style).toContain('border-radius: 999px')
    expect(style).toContain('line-height: 16.5px')
  })

  it('圆点按 v4 特异度分层：基础 4px，处理中 5px', () => {
    const style = sourceOf('StatusBadge.vue')
    expect(style).toMatch(/\.badge \.b \{[^}]*width: 4px/)
    expect(style).toMatch(/\.badge\.prog \.b \{[^}]*width: 5px/)
  })

  it('处理中沿用基准色 accent，不引入 accent2', () => {
    const style = sourceOf('StatusBadge.vue')
    const progRule = style.match(/\.badge\.prog \{[^}]*\}/)?.[0] ?? ''
    expect(progRule).toContain('var(--color-accent)')
    expect(style).not.toContain('--color-accent2')
  })

  it('处理中沿用 v4 的呼吸点动画，避免状态看起来静止', () => {
    const style = sourceOf('StatusBadge.vue')
    expect(style).toMatch(/\.badge\.prog \.b \{[^}]*animation: pulse 1\.8s/)
    expect(style).toContain('@keyframes pulse')
  })

  it('渲染 tone 类与文案，并保留 v4 的结构（span.badge > i.b）', () => {
    const wrapper = mount(StatusBadge, { props: { tone: 'ok', label: '就绪' } })

    expect(wrapper.classes()).toEqual(['badge', 'ok'])
    expect(wrapper.findAll('i.b')).toHaveLength(1)
    expect(wrapper.text()).toBe('就绪')
  })
})
