import { describe, expect, it } from 'vitest'
import {
  EVAL_METRIC_WEIGHTS,
  computeVpass,
  evalConfigFields,
  layerScores,
  type EvalMetrics,
} from '@kore/share-type'

const full: EvalMetrics = {
  recallK: 92.6,
  ctxRecall: 86.8,
  mrr: 0.862,
  ctxPrec: 84.6,
  ndcg: 0.836,
  faith: 93.9,
  ansRel: 92.1,
  halluc: 1.4,
  p95: 6.8,
  costPerQ: 0.016,
  fallback: 2.1
}

describe('EVAL-CONTRACT-001 十一项权重', () => {
  it('权重合计为 1，键与 06 §6 一致', () => {
    const weights = Object.values(EVAL_METRIC_WEIGHTS)
    expect(weights.reduce((sum, weight) => sum + weight, 0)).toBeCloseTo(1, 10)
    expect(Object.keys(EVAL_METRIC_WEIGHTS)).toEqual([
      'recallK',
      'ctxRecall',
      'mrr',
      'ctxPrec',
      'ndcg',
      'faith',
      'ansRel',
      'halluc',
      'p95',
      'costPerQ',
      'fallback'
    ])
  })

  it('四层权重为 28/28/28/16', () => {
    const layers = layerScores(full)
    expect(layers.map((layer) => layer.weight)).toEqual([28, 28, 28, 16])
  })
})

describe('EVAL-CONTRACT-002 vpass 计算', () => {
  it('全指标齐全时按权重加权到 0–100', () => {
    const value = computeVpass(full)
    expect(value).not.toBeNull()
    expect(value!).toBeGreaterThan(80)
    expect(value!).toBeLessThanOrEqual(100)
  })

  it('任一必需指标为 null 时 vpass 为 null，不用 0 补齐', () => {
    expect(computeVpass({ ...full, faith: null })).toBeNull()
    expect(computeVpass({ ...full, costPerQ: null })).toBeNull()
  })

  it('归一化按 06 §7：p95 14s 得 0 分，costPerQ 0.030 得 0 分', () => {
    const atFloor = computeVpass({ ...full, p95: 14, costPerQ: 0.03 })
    const better = computeVpass(full)
    expect(atFloor!).toBeLessThan(better!)
  })
})

describe('EVAL-CONTRACT-003 配置字段与 Demo 对齐', () => {
  it('检索/生成/评测/索引四组字段与 Demo 同名同序', () => {
    const groups = evalConfigFields()
    expect(groups.map((group) => group.label)).toEqual(['检索', '生成', '评测', '索引'])
    expect(groups[0].fields.map((field) => field.label)).toEqual([
      'Top-K 召回',
      'Cross-Encoder 重排',
      '重排保留',
      '证据阈值',
      '查询改写'
    ])
    expect(groups[1].fields.map((field) => field.label)).toEqual(['回答模型', '温度', '最大输出'])
    expect(groups[2].fields.map((field) => field.label)).toEqual(['Judge 模型'])
    expect(groups[3].fields.map((field) => field.label)).toEqual([
      'Embedding 模型',
      '维度',
      'Chunk 大小',
      '重叠',
      '切分策略'
    ])
  })
})
