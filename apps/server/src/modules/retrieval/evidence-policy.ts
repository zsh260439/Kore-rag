import type { GateResult } from '@kore/share-type'
import type { Candidate, EvidenceRequirement, HitSignal } from './retrieval.types.js'

const IDENTIFIER_PATTERN = /[A-Za-z]+[-_/]?\d+(?:\.\d+)?|\d+(?:\.\d+)?[-–~]\d+(?:\.\d+)?/g

/** 只提取结构化编号（标准号、版本号、区间），不做关键词抽取，避免与检索重复。 */
export function extractStructuredTerms(query: string): string[] {
  const matched = query.match(IDENTIFIER_PATTERN) ?? []
  return [...new Set(matched.map((term) => term.toUpperCase()))]
}

/** 结构化信号：编号全覆优先，同族异号下沉，排除词下沉；全部是确定性计数。 */
export function computeHitSignal(
  chunk: Pick<Candidate, 'documentName' | 'content'>,
  structuredTerms: string[],
  excludedTerms: string[]
): HitSignal {
  const name = chunk.documentName.toLowerCase()
  const text = `${name} ${chunk.content.toLowerCase()}`
  const normalizedTerms = structuredTerms.map((term) => term.toLowerCase())
  const termMatches = normalizedTerms.filter((term) => text.includes(term)).length
  const documentNameMatches = normalizedTerms.filter((term) => name.includes(term)).length

  return {
    structuredFullCoverage: normalizedTerms.length > 0 && termMatches === normalizedTerms.length ? 1 : 0,
    structuredTermMatches: termMatches,
    siblingIdentifierConflicts: countSiblingConflicts(text, structuredTerms),
    fullCoverage: normalizedTerms.length > 0 && termMatches === normalizedTerms.length ? 1 : 0,
    termMatches,
    documentNameMatches,
    excludedMatches: excludedTerms.filter((term) => text.includes(term.toLowerCase())).length
  }
}

function countSiblingConflicts(text: string, structuredTerms: string[]): number {
  let conflicts = 0

  for (const term of structuredTerms) {
    const parts = /^([A-Za-z]+)[-_/]?(\d+)$/.exec(term)
    if (parts === null) continue

    const [, prefix, number] = parts
    const family = new RegExp(`${prefix}[-_/]?(\\d+)`, 'gi')
    for (const match of text.matchAll(family)) {
      if (match[1] !== number) conflicts += 1
    }
  }

  return conflicts
}

/**
 * 确定性证据门禁：只有“完全没有证据”才 blocked。
 * 需求未满足属于 degraded，由回答披露缺失，不替用户决定不能回答。
 */
export function evaluateGate(
  candidates: Candidate[],
  kept: Candidate[],
  requirements: EvidenceRequirement[]
): GateResult {
  if (kept.length === 0) {
    return {
      status: 'blocked',
      coverage: null,
      scopeCoverage: null,
      factCoverage: null,
      matchedRequirementIds: [],
      missingRequirementIds: requirements.map((requirement) => requirement.id),
      reasonCodes: [candidates.length === 0 ? 'no_evidence' : 'no_evidence_after_filter']
    }
  }

  const matchedRequirementIds: string[] = []
  const missingRequirementIds: string[] = []

  for (const requirement of requirements) {
    const satisfied = kept.some((candidate) => {
      const text = `${candidate.documentName}${candidate.content}`
      return requirement.terms.every((term) => text.includes(term))
    })
    const bucket = satisfied ? matchedRequirementIds : missingRequirementIds
    bucket.push(requirement.id)
  }

  const factCoverage =
    requirements.length === 0
      ? null
      : Number(((matchedRequirementIds.length / requirements.length) * 100).toFixed(2))

  return {
    status: missingRequirementIds.length === 0 ? 'pass' : 'degraded',
    coverage: factCoverage,
    scopeCoverage: null,
    factCoverage,
    matchedRequirementIds,
    missingRequirementIds,
    reasonCodes: missingRequirementIds.length === 0 ? [] : ['requirements_missing']
  }
}
