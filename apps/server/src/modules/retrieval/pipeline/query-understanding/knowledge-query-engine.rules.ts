/**
 * 负责：不依赖 LLM 的规则判定——作用域对象解析、作用域词收口、会话记忆提示词的取舍。
 * 不负责：LLM 结果的清洗（见 .analysis）、检索提示与查询串（见 .hints）、计划拼装（见 .plan）。
 * 被谁调用：knowledge-query-engine.plan.ts 的 assembleKnowledgeQueryPlan。
 */

import { uniqueStrings } from '../internal/dedupe.js'
import { compactKey, stripExtension, toNfkc } from '../internal/text.js'

import { extractStructuredHints, isStructuredExactTerm, isTaskOnlyTerm } from './knowledge-query-engine.terms.js'
import type {
  KnowledgeQueryAnalysis,
  ResolvedRetrievalScope,
  ResolvedRetrievalScopeObject,
  RagScopeMode
} from './knowledge-query-plan.types.js'

// ===== 1. 作用域词 =====

/** 作用域上限：再多就不是「用户点名的对象」，而是泛召回。 */
const SCOPE_TERM_LIMIT = 8
const SCOPE_OBJECT_LIMIT = 8

/**
 * 作用域词 = 实体 + 必须命中的约束词，去掉任务词与排除词，
 * 并让更长的同族编号吸收更短的（`PDF-ENE-01` 吸收 `ENE-01`）。
 *
 * `ruleExactTerms` 是规则层直接从 query 抽出的编号：LLM 分析关闭或没抽到实体时，
 * 靠它兜住"用户明明点名了文档"这种情况，否则作用域会退化成 unscoped。
 */
export function buildScopeTerms(
  analysis: KnowledgeQueryAnalysis | null,
  requiredTerms: string[],
  excludedTerms: string[] = [],
  ruleExactTerms: string[] = [],
  normalizedQuery = ''
): string[] {
  const entityTerms = [
    ...(analysis?.entities
      .filter((item) => item.kind === 'identifier' || item.kind === 'term')
      .map((item) => item.canonicalForm) ?? []),
    ...ruleExactTerms
  ]

  const excludedKeys = new Set(excludedTerms.map(compactKey))

  const terms = compactStructuredExactTerms(uniqueStrings([...entityTerms, ...requiredTerms])
    .filter((term) => !isTaskOnlyTerm(term))
    .filter((term) => !excludedKeys.has(compactKey(term))))
    .slice(0, SCOPE_TERM_LIMIT)

  // 「A 的责任人是 B 吗」里 B 是被验证的值，不是第二个作用域对象。
  // 断言校验天然只针对一个对象，留下第二个会把命中范围直接翻倍。
  if (terms.length > 1 && ASSERTION_QUERY_PATTERN.test(normalizedQuery)) {
    return terms.slice(0, 1)
  }

  return terms
}

// ===== 1.5 否定标识符 =====

/** 否定词到标识符之间允许的间隔：`不要进入 XXX`、`排除 XXX`、`exclude XXX`。 */
const NEGATION_PREFIX_PATTERN =
  /(?:不要|不需要|无需|不用|排除|除了|不含|不包括|不包含|忽略|without|exclude|ignore|not)[^，。；,;]{0,10}$/i

/**
 * 找出被否定的标识符：query 里标识符前紧邻否定词。
 * 只在标识符前 12 个字符内找否定词，且中间不许有标点——否则
 * 「不要进入 A，比较 B 和 C」会把 B、C 一起判成否定。
 */
export function extractNegatedIdentifiers(query: string, identifiers: string[]): string[] {
  const negated: string[] = []

  for (const identifier of identifiers) {
    const index = query.indexOf(identifier)
    if (index < 0) {
      continue
    }

    const prefix = query.slice(Math.max(0, index - 12), index)
    if (NEGATION_PREFIX_PATTERN.test(prefix)) {
      negated.push(identifier)
    }
  }

  return uniqueStrings(negated)
}

/**
 * 按分句剔除含排除对象的整句，得到真正用于召回的检索文本。
 *
 * 实现上不能按标点切分：`normalizeQueryText` 会把中文逗号归位成空格，
 * 到这一步时「，」已经不存在了。改为按位置回溯——找到标识符，
 * 往前找否定词起点，往后吞掉紧跟的标点/空白，整段删掉。
 */
export function stripNegatedClauses(query: string, excludedTerms: string[]): string {
  if (excludedTerms.length === 0) {
    return query
  }

  let result = query
  for (const term of excludedTerms) {
    const index = result.indexOf(term)
    if (index < 0) {
      continue
    }

    const windowStart = Math.max(0, index - 12)
    const prefix = result.slice(windowStart, index)
    const negation = NEGATION_PREFIX_PATTERN.exec(prefix)
    if (!negation) {
      continue
    }

    const start = windowStart + negation.index
    let end = index + term.length
    // 吞掉后面的标点与空白，避免留下「、， 」这类孤立符号污染检索词。
    while (end < result.length && /[，,。；;、\s]/.test(result[end] ?? '')) {
      end += 1
    }

    result = result.slice(0, start) + result.slice(end)
  }

  const trimmed = result.trim()

  // 整句都被否掉时不能再返回空串，否则检索层拿不到任何词。
  return trimmed || query
}

// ===== 1.6 意图修正 =====

/** 「这个字段是干什么用的」问的是用途，不是取值——不能走精确取值那条路。 */
const FIELD_PURPOSE_PATTERN =
  /(?:用于什么|用途|干什么用|作用是什么|分别用于|作用分别|是用来)/i

/** 是非问句：「X 的责任人是 risk_owner 吗」本质是断言校验，按对比处理。 */
const ASSERTION_QUERY_PATTERN = /(?:是|为|属于)[^？?。]{0,20}吗\s*[？?]?\s*$/i

/**
 * 用确定性规则修正 LLM 给出的任务类型。优先级：
 * 用途问法 > 是非问句 > 「说 fact_lookup 却没给字段」降级 > 原 task。
 *
 * 最后一条是因为模型常把「…最严重的风险是什么」标成 fact_lookup，
 * 但没有 requestedFields 就没有可锚定的槽位，实际只能走开放语义召回。
 */
export function refineQueryIntent(
  analysisTask: KnowledgeQueryAnalysis['task'] | undefined,
  normalizedQuery: string,
  requestedFieldCount: number
): KnowledgeQueryAnalysis['task'] | undefined {
  if (FIELD_PURPOSE_PATTERN.test(normalizedQuery)) {
    return 'procedure'
  }

  if (ASSERTION_QUERY_PATTERN.test(normalizedQuery)) {
    return 'comparison'
  }

  if (analysisTask === 'fact_lookup' && requestedFieldCount === 0) {
    return 'open_exploration'
  }

  return analysisTask
}

/** 编号族只留最具体的那条：被更长编号包含的短编号不再单独占位。 */
export function compactStructuredExactTerms(values: string[]): string[] {
  return values.filter((value, index) => {
    if (!isStructuredExactTerm(value)) {
      return true
    }

    const normalizedValue = value.toLowerCase()

    return !values.some((candidate, candidateIndex) => {
      if (candidateIndex === index || !isStructuredExactTerm(candidate)) {
        return false
      }

      const normalizedCandidate = candidate.toLowerCase()
      return (
        normalizedCandidate.length > normalizedValue.length &&
        normalizedCandidate.includes(normalizedValue)
      )
    })
  })
}

// ===== 2. 作用域解析 =====

/** 显式对象优先；query 里没有新对象时才回落到会话记忆对象。 */
export function resolveRetrievalScope(
  scopeTerms: string[],
  retrievalHints: string[],
  excludedTerms: string[] = []
): ResolvedRetrievalScope {
  const explicitObjects = extractScopeObjects(scopeTerms, 'explicit', excludedTerms)
  const memoryObjects = explicitObjects.length > 0
    ? []
    : extractScopeObjects(retrievalHints, 'memory', excludedTerms)
  const objects = explicitObjects.length > 0 ? explicitObjects : memoryObjects

  return { mode: resolveScopeMode(objects), objects }
}

function resolveScopeMode(objects: ResolvedRetrievalScopeObject[]): RagScopeMode {
  if (objects.length === 0) {
    return 'unscoped'
  }

  const source = objects[0]?.source ?? 'explicit'
  if (source === 'memory') {
    return objects.length === 1 ? 'memory_single' : 'memory_multi'
  }

  return objects.length === 1 ? 'explicit_single' : 'explicit_multi'
}

/** 从一组词里抽出结构化对象，按归一化键去重并丢掉排除词。 */
export function extractScopeObjects(
  values: string[],
  source: ResolvedRetrievalScopeObject['source'],
  excludedTerms: string[] = []
): ResolvedRetrievalScopeObject[] {
  const objects: ResolvedRetrievalScopeObject[] = []
  const seen = new Set<string>()
  const excludedKeys = new Set(excludedTerms.map(compactKey))

  for (const value of values) {
    for (const match of extractStructuredHints(value)) {
      const kind: ResolvedRetrievalScopeObject['kind'] = /\.[a-z0-9]{1,8}$/i.test(match)
        ? 'filename'
        : 'identifier'
      const key = compactKey(match)
      if (!key || seen.has(key) || excludedKeys.has(key)) {
        continue
      }

      seen.add(key)
      objects.push({ value: match, kind, source })
    }
  }

  return objects.slice(0, SCOPE_OBJECT_LIMIT)
}

// ===== 3. 会话记忆提示词过滤 =====

export type RetrievalHintFilter = {
  applied: string[]
  dropped: string[]
  conflict: boolean
}

/**
 * 本轮 query 出现新对象时，只保留与之兼容的记忆提示词：
 * 指向别的文档的、以及完全抽不出对象的提示词一律丢弃，避免跨文档串味。
 */
export function filterRetrievalHints(normalizedQuery: string, value?: string[]): RetrievalHintFilter {
  const hints = uniqueStrings(value ?? []).slice(0, SCOPE_OBJECT_LIMIT)
  const explicitIdentifiers = extractStructuredHints(normalizedQuery)
  if (explicitIdentifiers.length === 0) {
    return { applied: hints, dropped: [], conflict: false }
  }

  const applied: string[] = []
  const dropped: string[] = []

  for (const hint of hints) {
    if (isCompatibleRetrievalHint(hint, explicitIdentifiers)) {
      applied.push(hint)
    } else {
      dropped.push(hint)
    }
  }

  return { applied, dropped, conflict: dropped.length > 0 }
}

/** 提示词必须自带对象，且与 query 的某个对象互相包含才算同一对象。 */
function isCompatibleRetrievalHint(hint: string, explicitIdentifiers: string[]): boolean {
  const hintIdentifiers = extractStructuredHints(hint)
  if (hintIdentifiers.length === 0) {
    return false
  }

  return hintIdentifiers.some((identifier) => hasCompatibleIdentifier(identifier, explicitIdentifiers))
}

function hasCompatibleIdentifier(identifier: string, explicitIdentifiers: string[]): boolean {
  const normalizedIdentifier = normalizeIdentifier(identifier)
  return explicitIdentifiers.some((explicitIdentifier) => {
    const normalizedExplicit = normalizeIdentifier(explicitIdentifier)
    return (
      normalizedIdentifier === normalizedExplicit ||
      normalizedIdentifier.includes(normalizedExplicit) ||
      normalizedExplicit.includes(normalizedIdentifier)
    )
  })
}

/** 编号比对形态：NFKC + 去扩展名 + 小写。 */
function normalizeIdentifier(value: string): string {
  return stripExtension(toNfkc(value)).toLowerCase()
}
