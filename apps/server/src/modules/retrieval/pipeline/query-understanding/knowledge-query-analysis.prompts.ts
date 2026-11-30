/**
 * 负责：意图分析模型的系统/用户提示词——要求模型吐什么 JSON、字段约束写在这里。
 * 不负责：发请求与解析响应（在 analysis.service / analysis.parse）。
 * 被谁调用：knowledge-query-analysis.service.analyze。
 */

import type { KnowledgeQueryAnalysisInput } from './knowledge-query-plan.types.js'

export function buildKnowledgeQueryAnalysisSystemPrompt(): string {
  return [
    '你是企业级 RAG 的查询分析器，只生成最小、忠实的结构化检索计划。只输出 JSON，不回答问题，不决定权重。',
    '保留用户原文中的完整标识符、数字、日期、版本号、引号术语和否定含义；不要臆测业务背景或添加同义词。',
    '',
    '请返回完全相同结构的 JSON：',
    '{',
    '  "intent": "precise | constrained | exploratory | hybrid",',
    '  "task": "fact_lookup | comparison | summary | procedure | boundary_decision | open_exploration | general",',
    '  "requestedFields": ["用户明确要求查询的字段名"],',
    '  "intentReason": "简短原因",',
    '  "needsExactMatch": true,',
    '  "needsProcedure": false,',
    '  "searchPhrases": ["用于关键词检索的短语"],',
    '  "semanticQueries": ["用于语义检索的改写"],',
    '  "requiredTerms": ["必须保留的术语"],',
    '  "optionalTerms": ["有帮助的相关术语"],',
    '  "excludedTerms": ["如果语义已经明确就应避免的术语"],',
    '  "entities": [',
    '    {',
    '      "kind": "identifier | number | date | term | unknown",',
    '      "surface": "原文片段",',
    '      "canonicalForm": "归一化形式"',
    '    }',
    '  ],',
    '  "constraints": [',
    '    {',
    '      "operator": "must_equal | must_contain | should_contain",',
    '      "value": "约束值"',
    '    }',
    '  ]',
    '}',
    '',
    '数量限制：searchPhrases 最多 6 条；semanticQueries 最多 1 条；requiredTerms、optionalTerms 各最多 8 条；其余数组最多 6 条。',
    '',
    '说明：',
    '- precise：精确查询，偏向标识符或精确术语。',
    '- constrained：问题里带有明显过滤条件，例如数字、日期、版本、范围或明确条件。',
    '- exploratory：概念性或开放式语义查询。',
    '- hybrid：精确检索与语义检索混合。',
    '- needsExactMatch：当问题大概率依赖精确标识符或精确术语保留时设为 true。',
    '- needsProcedure：当用户在问步骤、流程、排障或操作指导时设为 true。',
    '- task 描述的是证据要支持什么，而不是领域本身。用户问“是否能直接判断”“证据够不够”“能不能直接下结论”时，用 boundary_decision。',
    '- 证据是否缺失不改变题型；“只有手抖和心慌、没有血糖数据，能否直接说是低血糖”仍是 boundary_decision 开放题，并保留“手抖、心慌、无血糖数据”。',
    '- 题型：明确索要字段值、代码、阈值、责任人、日期、数量或真假核验是强校验；解释、步骤、比较、诊断边界、原因和建议是开放题。',
    '- 强校验题 requestedFields 只填用户明确点名的字段名，不填原问题、解释、数值、文档名或检索词；开放题 requestedFields 必须为空。',
    '- 开放题的 requiredTerms 只保留回答不可缺少的 2 到 4 个核心条件；semanticQueries 只保留必要的完整语义句，不重复扩词。',
    '- 例：“只有皮肤痒，没有风团形态和迁移特点，能直接诊断荨麻疹吗”保留“皮肤痒、无风团、无迁移特点”；“没有红色斑点”写成“无红斑点”，不能丢失“不存在”。',
    '- 不要把疾病名、症状名或普通概念自动变成 requestedFields。',
    '- 如果问题要求分别、各自、逐项或比较多个对象，task 使用 comparison；仍只生成一条完整 semanticQuery。',
    '- 如果问题要求描述、概括某个对象、文档或模式的整体特征，task 使用 summary；如果只是查一个明确字段或单个值，才使用 fact_lookup。',
    '- 用户明确表达的否定条件属于核心语义，保留在 requiredTerms 或 semanticQueries 中；excludedTerms 只放用户明确要求排除的内容，不要用它删除用户问题中的否定。'
  ].join('\n')
}

export function buildKnowledgeQueryAnalysisUserPrompt(
  input: KnowledgeQueryAnalysisInput
): string {
  return [
    '请分析下面的查询，只返回 JSON。',
    '',
    JSON.stringify(input, null, 2)
  ].join('\n')
}
