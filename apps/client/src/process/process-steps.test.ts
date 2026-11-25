import { describe, expect, it } from 'vitest'
import {
  payloadRowsOf,
  procSegments,
  stageMetaOf,
  PROC_BAR_WIDTH,
  PROC_BAR_GAP,
  type ProcessStep
} from './process-steps'

function step(overrides: Partial<ProcessStep>): ProcessStep {
  return {
    id: 's',
    type: 'think',
    title: '思考',
    sub: null,
    text: null,
    ms: null,
    state: 'run',
    open: false,
    icon: 'i-spark',
    payload: [],
    ...overrides
  }
}

describe('PROCESS-STEPS-001 stage 元数据映射', () => {
  it('已知 stage 名映射真实标题/类型/图标', () => {
    expect(stageMetaOf('hybrid_retrieval', 'retrieval')).toMatchObject({ title: '混合检索', type: 'tool', icon: 'i-db' })
    expect(stageMetaOf('answer_generation', 'generation')).toMatchObject({ title: '生成回答', type: 'tool', icon: 'i-doc' })
    expect(stageMetaOf('prepare_run', 'runs')).toMatchObject({ title: '准备运行', type: 'think' })
  })

  it('未知 stage 按 service 归入工具或思考步，不编造标题', () => {
    expect(stageMetaOf('unknown_stage', 'retrieval').type).toBe('tool')
    expect(stageMetaOf('unknown_stage', 'query').type).toBe('think')
  })
})

describe('PROCESS-STEPS-002 分段条宽度比例', () => {
  it('ms 全为 0 时均分宽度，取整误差不超过 1px', () => {
    const segs = procSegments([step({ id: 'a', ms: 0 }), step({ id: 'b', ms: 0 }), step({ id: 'c', ms: 0 })])
    expect(segs).toHaveLength(3)
    const widths = segs.map((seg) => seg.width)
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1)
  })

  it('宽度按 ms 占比切分，宽之和 + 间隙 = 条宽', () => {
    const segs = procSegments([
      step({ id: 'a', ms: 30 }),
      step({ id: 'b', ms: 10 }),
      step({ id: 'c', ms: 0 })
    ])
    const totalWidth = segs.reduce((sum, seg) => sum + seg.width, 0)
    expect(totalWidth + PROC_BAR_GAP * (segs.length - 1)).toBe(PROC_BAR_WIDTH)
    expect(segs[0].width).toBeGreaterThan(segs[1].width)
  })

  it('工具步按图标区分 retrieve/read，思考步为 think', () => {
    const segs = procSegments([
      step({ id: 't', type: 'think', icon: 'i-spark' }),
      step({ id: 'r', type: 'tool', icon: 'i-db' }),
      step({ id: 'd', type: 'tool', icon: 'i-doc' })
    ])
    expect(segs.map((seg) => seg.kind)).toEqual(['think', 'retrieve', 'read'])
  })

  it('空步骤列表返回空分段', () => {
    expect(procSegments([])).toEqual([])
  })
})

describe('PROCESS-STEPS-003 指标行归约', () => {
  it('只采纳已知键，数字/布尔/门禁状态格式化，空值不落行', () => {
    const rows = payloadRowsOf({
      candidateCount: 12,
      recalled: 8,
      kept: 5,
      gate: { status: 'pass' },
      aborted: true,
      empty: false,
      unknownKey: 'x',
      chunks: null
    })
    expect(rows).toEqual([
      { label: '候选', value: '12' },
      { label: '召回', value: '8' },
      { label: '保留', value: '5' },
      { label: '门禁', value: 'pass' },
      { label: '中止', value: '是' }
    ])
  })
})
