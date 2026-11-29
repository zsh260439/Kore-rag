// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import EvalReport from './EvalReport.vue'
import { pageMeta } from './eval-pages'

const base = {
  taskId: 'E-1041',
  configLabel: 'v3',
  indexLabel: 'v7',
  datasetLabel: 'v4',
  caseCount: 30,
  buckets: [{ label: '0.8–1.0', count: 28 }],
  averageScore: 0.9,
  failureCount: 2,
  types: [
    { kind: 'fact' as const, label: '事实查找', count: 18, passed: 18, averageScore: 0.9 },
    { kind: 'multi' as const, label: '多跳 / 对比', count: 7, passed: 7, averageScore: 0.9 },
    { kind: 'refusal' as const, label: '拒答', count: 5, passed: 5, averageScore: 0.9 }
  ],
  failures: []
}

function mountPanel(report: typeof base | null) {
  return mount(EvalReport, { props: { meta: pageMeta('report'), report } })
}

describe('EVAL-REPORT-001 空值与失分口径', () => {
  it('无报告时题数与失败数显示 —', () => {
    const text = mountPanel(null).text()
    expect(text).toContain('— 题 · 0.2 分档')
    expect(text).toContain('失败 — 题')
  })

  it('均分低于 0.8 的题型判为失分项', () => {
    const report = {
      ...base,
      types: base.types.map((row) =>
        row.kind === 'refusal' ? { ...row, averageScore: 0.6 } : row
      )
    }
    expect(mountPanel(report).text()).toContain('拒答 是失分项')
  })

  it('全部题型均分达到 0.8 时输出均分达标，而不是逐题全部通过', () => {
    const text = mountPanel(base).text()
    expect(text).toContain('各题型均分达标')
    expect(text).not.toContain('各题型全部通过')
  })
})
