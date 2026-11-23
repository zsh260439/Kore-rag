import type { MessageCitation } from '../types/thread'

const MARKER = /\[\[(\d+)\]\]/g

/** 正文中出现过的引用编号，按首次出现顺序去重。 */
export function markerCitationNumbers(text: string): number[] {
  const seen = new Set<number>()
  const out: number[] = []
  for (const match of text.matchAll(MARKER)) {
    const n = Number(match[1])
    if (!seen.has(n)) {
      seen.add(n)
      out.push(n)
    }
  }
  return out
}

/** 按编号升序整理引用；非法编号条目剔除，不补造序号。 */
export function orderedCitations(citations: MessageCitation[]): MessageCitation[] {
  return citations
    .filter((citation) => Number.isFinite(citation.n))
    .slice()
    .sort((left, right) => left.n - right.n)
}

export function citationByNumber(citations: MessageCitation[], n: number): MessageCitation | undefined {
  return citations.find((citation) => citation.n === n)
}

/** 正文角标里没有对应引用条目的编号（悬空 / 越界），按出现顺序去重。 */
export function danglingMarkerNumbers(text: string, citations: MessageCitation[]): number[] {
  return markerCitationNumbers(text).filter((n) => !citationByNumber(citations, n))
}

/** 引用标题：优先真实文档名，依次回退章节、documentId，都缺时落 —，不臆造。 */
export function citationTitle(citation: MessageCitation): string {
  return citation.documentName ?? citation.section ?? citation.documentId ?? '—'
}

/** 引用副信息：章节在前，只拼接真实存在的页码 / 版本 / 片段信息，缺项不占位。 */
export function citationMeta(citation: MessageCitation): string {
  const parts: string[] = []
  if (citation.section) parts.push(citation.section)
  if (citation.page !== null) parts.push(`第 ${citation.page} 页`)
  if (citation.revisionId) parts.push(`修订 ${citation.revisionId}`)
  if (citation.indexVersionId) parts.push(`索引 ${citation.indexVersionId}`)
  if (citation.chunkId) parts.push(citation.chunkId)
  return parts.join(' · ')
}
