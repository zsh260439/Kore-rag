/**
 * 负责：证据层通用词表与判定原语——文档角色、参考触发词、任务词、通用值形态，以及去重与角色推断。
 * 不负责：计划如何生成（见 .plan）、命中如何聚合打分（见 .coverage）。
 * 被谁调用：.plan / .coverage / .matching / .gate。
 *
 * 设计取舍：这里不再有任何业务域字段词表。字段槽位来自当轮 query 分析给出的 requestedFields，
 * 值判定统一走 GENERIC_FIELD_VALUE_PATTERN，因此新增语料不需要新增词表。
 */

import { dedupeByKey } from '../internal/dedupe.js'
import { lowerSingleLine } from '../internal/text.js'

// ===== 1. 通用词表 =====

/** 参考型证据触发词：命中即认为 query 需要标准 / 规范 / 制度类文档一起参与。 */
export const REFERENCE_TRIGGER_PATTERN =
  /引用不足|召回文档|证据不完整|置信度|标注标准|标准|规范|规则|制度|合规|审计|策略|手册|指南|参考|reference|standard|policy|rule|guideline|playbook|confidence|citation/i

/** 文档角色判定词表：按数组顺序先命中先返回，所以粗略角色（reference）排在前面。 */
export const DOCUMENT_ROLE_PATTERNS: ReadonlyArray<{ role: string; pattern: RegExp }> = [
  {
    role: 'reference',
    pattern: /reference|standard|guideline|playbook|strategy|overview|pack|规范|标准|指南|手册|策略|总览|参考/i
  },
  {
    role: 'policy',
    pattern: /policy|制度|规则|合规|审计/i
  },
  {
    role: 'postmortem',
    pattern: /postmortem|incident|事故|复盘/i
  },
  {
    role: 'manual',
    pattern: /manual|ops|operation|运维|手册/i
  },
  {
    role: 'spec',
    pattern: /spec|product|产品|规格/i
  }
]

/** 只表达任务动作、不含任何事实的词，不能当证据词用。 */
export const TASK_ONLY_EVIDENCE_TERM_PATTERN =
  /^(?:共性|共同点|相同点|差异|区别|对比|比较|综合分析|分析|回答)$/i

/**
 * 「字段标签后面是否跟着一个具体值」的通用值形态。
 * 覆盖：带单位/百分号的数字、纯数字、日期、以及 latin 标识符（snake_case / kebab / 驼峰）。
 * 不做逐字段正则——那需要为每个字段维护一份 pattern，正是分类档案难维护的根因。
 */
export const GENERIC_FIELD_VALUE_PATTERN =
  /(?:\d+(?:[.,]\d+)*\s*[%‰]?|[a-z][a-z0-9_-]{2,}|\d{4}[-/]\d{1,2}[-/]\d{1,2})/i

// ===== 2. 术语去重 =====

/**
 * 术语去重：键是 lowerSingleLine（NFKC + 压空白 + 小写），值是 trim 后的原串。
 * 与 common/collection 的 uniqueStrings 不同——这里必须折叠内部空白，术语才可比。
 */
export function uniqueTerms(values: readonly string[]): string[] {
  return dedupeByKey(
    values.map((value) => value.trim()).filter(Boolean),
    lowerSingleLine
  )
}

/** 术语是否只表达任务动作、不含事实。 */
export function isTaskOnlyEvidenceTerm(term: string): boolean {
  return TASK_ONLY_EVIDENCE_TERM_PATTERN.test(term.trim())
}

// ===== 3. 文档角色 =====

/** 从文档名 / 标题 / 段落路径 / 正文推断文档角色，认不出就是 knowledge。 */
export function inferDocumentRole(
  documentName: string,
  primaryTitle?: string | null,
  sectionPath?: string | null,
  content?: string
): string {
  const text = `${documentName} ${primaryTitle ?? ''} ${sectionPath ?? ''} ${content ?? ''}`
  for (const item of DOCUMENT_ROLE_PATTERNS) {
    if (item.pattern.test(text)) {
      return item.role
    }
  }

  return 'knowledge'
}
