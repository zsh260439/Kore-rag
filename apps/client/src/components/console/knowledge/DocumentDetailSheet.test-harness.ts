// @vitest-environment happy-dom
import { vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type {
  IndexVersionManifest,
  IndexVersionSummary,
  KnowledgeBaseStats,
  KnowledgeDocumentSummary
} from '@kore/share-type'
import DocumentDetailSheet from './DocumentDetailSheet.vue'

const apiMock = vi.hoisted(() => ({
  fetchDocumentChunks: vi.fn(),
  fetchKbStats: vi.fn<() => Promise<KnowledgeBaseStats | null>>(async () => null),
  documentFileUrl: vi.fn((_kb: string, _doc: string, download: boolean) =>
    `/api/file?download=${download}`,
  ),
  setCurrentIndexVersion: vi.fn<
    () => Promise<{ ok: true; indexVersionId: string } | { ok: false; status: number; code: string; message: string }>
  >(async () => ({ ok: true, indexVersionId: 'iv2' })),
}))
export const api = apiMock
vi.mock('@/api/knowledge', () => ({
  fetchDocumentChunks: apiMock.fetchDocumentChunks,
  fetchKbStats: apiMock.fetchKbStats,
  documentFileUrl: apiMock.documentFileUrl,
  setCurrentIndexVersion: apiMock.setCurrentIndexVersion,
}))

export const document: KnowledgeDocumentSummary = {
  id: 'd1',
  knowledgeBaseId: 'kb1',
  name: '冷链规范.md',
  ext: 'md',
  status: 'indexed',
  chunkCount: 2,
  charCount: 1400,
  sourceKind: 'text',
  createdAt: '2026-11-20T00:00:00.000Z',
  updatedAt: '2026-11-21T00:00:00.000Z'
}

export const firstPage = {
  ok: true as const,
  document,
  currentIndexVersionId: 'iv1',
  totalChunks: 2,
  nextCursor: '0:c1',
  originalText: '温控\n冷藏车厢保持 2-8 摄氏度',
  documentFacts: {
    fileName: '冷链规范.md',
    fileType: 'md',
    fileSizeBytes: null,
    updatedAt: '2026-11-21T00:00:00.000Z',
    contentHash: 'abc123',
    fileAvailable: true,
    sourceLabel: '本地',
    knowledgeBaseName: '召回冒烟集 · 40 份文档'
  },
  chunks: [
    {
      id: 'c1',
      sequence: 0,
      page: 2,
      section: '温控',
      primaryTitle: '冷链规范',
      blockTypes: 'paragraph',
      content: '冷藏车厢保持 2-8 摄氏度',
      charCount: 12,
      tokenCount: null,
      contentHash: 'def456',
      sourceKind: 'eval'
    }
  ]
}

export const secondPage = {
  ok: true as const,
  document,
  currentIndexVersionId: 'iv1',
  totalChunks: 2,
  nextCursor: null,
  originalText: '温控\n冷藏车厢保持 2-8 摄氏度\n\n异常放行需双人复核',
  documentFacts: {
    fileName: '冷链规范.md',
    fileType: 'md',
    fileSizeBytes: null,
    updatedAt: '2026-11-21T00:00:00.000Z',
    contentHash: 'abc123',
    fileAvailable: true,
    sourceLabel: '本地',
    knowledgeBaseName: '召回冒烟集 · 40 份文档'
  },
  chunks: [
    {
      id: 'c2',
      sequence: 1,
      page: null,
      section: null,
      primaryTitle: '冷链规范',
      blockTypes: null,
      content: '异常放行需双人复核',
      charCount: 8,
      tokenCount: null,
      contentHash: 'aaa111',
      sourceKind: 'eval'
    }
  ]
}

export const mountSheet = () =>
  mount(DocumentDetailSheet, { props: { kbId: 'kb1', document } })

export const sheetSource = () =>
  readFileSync(join(__dirname, 'DocumentDetailSheet.vue'), 'utf8') +
  readFileSync(join(__dirname, 'DocumentDetailSheet.css'), 'utf8')

export const kbStats = (indexVersions: (IndexVersionSummary & { manifest: IndexVersionManifest | null })[]): KnowledgeBaseStats => ({
  kbId: 'kb1',
  documentCount: 1,
  chunkCount: 2,
  indexVersionCount: indexVersions.length,
  documents: { indexed: 1, processing: 0, failed: 0, deleted: 0 },
  indexVersions,
  averageChunks: 2,
  readyPercent: 100,
  chunkSize: null,
  currentIndexVersionId: indexVersions.at(-1)?.id ?? null,
})

export const version = (
  id: string,
  label: string,
  chunkCount: number,
  createdAt: string,
  manifest: IndexVersionManifest | null = null,
): IndexVersionSummary & { manifest: IndexVersionManifest | null } => ({
  id,
  label,
  createdAt,
  documentCount: 1,
  chunkCount,
  status: chunkCount > 0 ? 'ready' : 'dirty',
  manifest,
})

export function resetApi(): void {
  api.fetchDocumentChunks.mockReset()
  api.fetchKbStats.mockReset()
  api.fetchKbStats.mockResolvedValue(null)
  api.setCurrentIndexVersion.mockReset()
  api.setCurrentIndexVersion.mockResolvedValue({ ok: true, indexVersionId: 'iv2' })
}

