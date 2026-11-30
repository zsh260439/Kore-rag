/**
 * 负责：证据门禁这一层的对外 API 收口——计划构建 / 打分 / 覆盖率 / 门禁状态 / 词表查询全部从这里导出。
 * 不负责：任何具体实现（分别在 .plan / .coverage / .gate / .matching / .terms / .signal）。
 * 被谁调用：knowledge-query-engine.service.ts、knowledge-retrieval.service.ts 及测试，路径与签名保持不变。
 */

// ===== 1. 计划构建 =====

export { buildKnowledgeQueryEvidencePlan } from './knowledge-evidence-planner.plan.js'

// ===== 2. 打分与覆盖率 =====

export {
  computeKnowledgeEvidenceCoverage,
  computeKnowledgeEvidenceScore
} from './knowledge-evidence-planner.coverage.js'

// ===== 3. 门禁判定 =====

export {
  hasKnowledgeEvidenceRequirements,
  resolveEvidenceGateStatus
} from './knowledge-evidence-planner.gate.js'

// ===== 4. 词表查询 =====

export { inferDocumentRole } from './knowledge-evidence-planner.terms.js'

// ===== 5. 类型 =====

export type { KnowledgeEvidenceScore } from './knowledge-evidence-planner.types.js'
