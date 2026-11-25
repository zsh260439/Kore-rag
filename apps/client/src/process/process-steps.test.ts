import { describe, expect, it } from 'vitest'
import { payloadRowsOf, stageMetaOf } from './process-steps'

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
