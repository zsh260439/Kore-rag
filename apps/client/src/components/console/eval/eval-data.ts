import type { IndexVersionSummary, KnowledgeDocumentSummary } from '@kore/share-type'

export interface EvalDocumentRow {
  id: string
  name: string
  chunks: number
  indexed: boolean
  statusLabel: string
  updatedAt: string
}

export interface EvalIndexVersionRow {
  id: string
  label: string
  chunks: number
  documentCount: number
  createdAt: string
  current: boolean
  ready: boolean
  statusLabel: string
}

export function documentRows(documents: KnowledgeDocumentSummary[]): EvalDocumentRow[] {
  return documents.map((doc) => ({
    id: doc.id,
    name: doc.name,
    chunks: doc.chunkCount,
    indexed: doc.status === 'indexed',
    statusLabel: doc.status === 'indexed' ? '已索引' : '未索引',
    updatedAt: doc.updatedAt
  }))
}

export function sumChunks(documents: KnowledgeDocumentSummary[]): number {
  return documents.reduce((sum, doc) => sum + doc.chunkCount, 0)
}

export function countIndexed(documents: KnowledgeDocumentSummary[]): number {
  return documents.filter((doc) => doc.status === 'indexed').length
}

export function indexVersionRows(versions: IndexVersionSummary[]): EvalIndexVersionRow[] {
  return [...versions]
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    .map((version, position) => ({
      id: version.id,
      label: version.label,
      chunks: version.chunkCount,
      documentCount: version.documentCount,
      createdAt: version.createdAt,
      current: position === 0,
      ready: version.status === 'ready',
      statusLabel: version.status === 'ready' ? '就绪' : '待构建'
    }))
}

export function knowledgeSubtitle(
  documents: KnowledgeDocumentSummary[],
  versions: IndexVersionSummary[]
): string {
  const latest = indexVersionRows(versions)[0]
  return `${documents.length} 篇 · ${sumChunks(documents)} chunks · 索引 ${latest ? latest.label : '—'}`
}

export function indexSubtitle(
  documents: KnowledgeDocumentSummary[],
  versions: IndexVersionSummary[]
): string {
  const latest = indexVersionRows(versions)[0]
  return `当前 ${latest ? latest.label : '—'} · ${documents.length} 篇文档 · ${sumChunks(documents)} chunks`
}
