/**
 * 负责：检索完成后选择回答出口——完整字段直答 / 正常生成 / 无证据时的说明。
 * 不负责：发起检索、查询规划、召回选段、答案生成与修复的实现。
 * 被谁调用：knowledge-query.service.streamAnswer。
 *
 * 设计取舍：门禁现在只有「有命中 / 没命中」这一个分界。
 * 覆盖率低不再意味着拒答，而是把 gateStatus 传进生成层，由提示词要求模型说明不确定性。
 * 因此这里不再有「blocked 分支树」——那套分支的每一条都以「证据不足」收场，
 * 而它真正的触发条件往往是「分块换了措辞」，是答非所问的直接来源。
 *
 * 适配说明：基准依赖 QA 服务、流式事件与 KnowledgeSearchResponse 的完整 debug 结构。
 * 当前项目没有这些，按「纯规则部分」把无证据路由抽成不依赖 QA 服务的纯函数。
 * 有证据时的生成/直答分支（routeAnswerAfterRetrieval）依赖未移植的 QA 服务，未包含在本文件；
 * 无证据时「缺字段说明」的文案与分支顺序与基准逐字一致。
 */

import {
  buildMissingFieldAnswer,
  buildMissingRequestedFieldAnswer,
  type KnowledgeQueryDebugInfo
} from './knowledge-query.rules.js'

type GateStatus = 'pass' | 'degraded' | 'blocked'

/** 无证据时的回答出口：要么给出「缺哪个字段」的确定性说明，要么交给生成层。 */
export type NoEvidenceRoute =
  | { kind: 'static'; text: string }
  | { kind: 'generate'; gateStatus: GateStatus; allowGeneralKnowledge: boolean }

/**
 * 一条命中都没有：此时确实没东西可答。
 * 能给出「缺哪个字段」的确定性说明时优先给，比一句笼统的「证据不足」更有用。
 */
export function routeNoEvidence(input: {
  requestedFields: string[]
  debug: KnowledgeQueryDebugInfo | null
  allowGeneralKnowledge: boolean
}): NoEvidenceRoute {
  if (input.requestedFields.length > 0) {
    return { kind: 'static', text: buildMissingRequestedFieldAnswer(input.requestedFields) }
  }

  const evidenceFieldSlots = input.debug?.evidenceFieldSlots ?? []
  if (evidenceFieldSlots.length > 0) {
    return { kind: 'static', text: buildMissingFieldAnswer(evidenceFieldSlots) }
  }

  if (input.allowGeneralKnowledge) {
    return { kind: 'generate', gateStatus: 'degraded', allowGeneralKnowledge: true }
  }

  return {
    kind: 'static',
    text: '检索到的证据不足，无法基于当前知识库给出准确回答。请补充更明确的问题、指定知识库范围，或先完善相关文档后再查询。'
  }
}
