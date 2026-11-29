import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const caseSource = readFileSync(join(__dirname, 'EvalCase.vue'), 'utf8')
const traceSource = readFileSync(
  join(__dirname, '..', 'trace', 'TraceConsole.vue'),
  'utf8'
)

describe('EVAL-CASE-002 Case 到链路追踪的真实跳转', () => {
  it('Case 页在 Trace 小标题行右侧提供「在链路追踪中查看」', () => {
    const header = caseSource.slice(caseSource.indexOf('Trace ·'), caseSource.indexOf('证据 · Top'))
    expect(header).toContain('在链路追踪中查看')
    expect(header).toMatch(/@click="openTrace"/)
  })

  it('点击后把真实 case 字段交给父级，由父级切换模块', () => {
    expect(caseSource).toMatch(/emit\('openTrace', detail\.value\)/)
    expect(caseSource).toMatch(/defineEmits<\{ openTrace: \[detail: EvalCaseDetail\] \}>/)
  })

  it('链路追踪顶部显示评测来源条，并可返回 Case 审查', () => {
    expect(traceSource).toMatch(/data-trace-eval-context/)
    expect(traceSource).toContain('来自评测 Case')
    expect(traceSource).toContain('返回 Case 审查')
  })
})
