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

  it('只展示最低均分，不自行下失分结论', () => {
    const report = {
      ...base,
      types: base.types.map((row) =>
        row.kind === 'refusal' ? { ...row, averageScore: 0.6 } : row
      )
    }
    const text = mountPanel(report).text()
    expect(text).toContain('拒答 均分最低：0.60')
    expect(text).not.toContain('失分项')
  })

  it('没有服务端达标字段时不输出均分达标结论', () => {
    const text = mountPanel(base).text()
    expect(text).toContain('均分最低：0.90')
    expect(text).not.toContain('各题型均分达标')
  })
})
