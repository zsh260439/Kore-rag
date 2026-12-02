// @vitest-environment happy-dom
import { vi } from 'vitest'
import { mount } from '@vue/test-utils'
import TraceConsole from './TraceConsole.vue'

const apiMock = vi.hoisted(() => ({
  fetchRuns: vi.fn(),
  fetchRunDetail: vi.fn(),
  rerunRun: vi.fn(),
  push: vi.fn(),
}))

export const api = apiMock
vi.mock('@/api/runs', () => ({
  fetchRuns: apiMock.fetchRuns,
  fetchRunDetail: apiMock.fetchRunDetail,
  rerunRun: apiMock.rerunRun,
}))
vi.mock('@/composables/use-toast', () => ({ useToast: () => ({ push: api.push }) }))
vi.mock('@/components/ui/AppIcon.vue', () => ({ default: { template: '<i />' } }))
vi.mock('@/components/ui/button', () => ({
  Button: { template: '<button v-bind="$attrs"><slot /></button>' },
}))
vi.mock('@/components/ui/empty', () => ({
  Empty: { template: '<div><slot /></div>' },
  EmptyHeader: { template: '<div><slot /></div>' },
  EmptyTitle: { template: '<div><slot /></div>' },
  EmptyDescription: { template: '<div><slot /></div>' },
}))

export const run = (runId: string, query: string, status = 'ok') => ({
  runId,
  conversationId: `conv-${runId}`,
  mode: 'rag' as const,
  think: false,
  processKind: 'dots' as const,
  status,
  query,
  narrativeVersion: null,
  startedAt: '2026-11-26T10:00:00.000Z',
  model: 'qwen-max',
})

export const payload = (runId: string) => ({
  trace: {
    id: runId,
    started: '2026-11-26T10:00:00.000Z',
    user: 'local-user',
    ws: 'Kore-Rag',
    model: 'qwen-max',
    q: '温度要求是多少',
    rewritten: null,
    stopEnum: 'sufficient_evidence',
    ans: '答案 [1]',
    tin: 120,
    tout: 80,
    ttft: 268,
    candidateCount: 32,
    recalled: 18,
    kept: 6,
    cites: 1,
    citedDocumentCount: 1,
    gate: { status: 'pass', coverage: null, scopeCoverage: null, factCoverage: null, matchedRequirementIds: [], missingRequirementIds: [], reasonCodes: [] },
  },
  stages: [
    { name: '检索', service: 'retriever', ms: 120, start: 0, status: 'ok', span: `${runId}-s01`, params: {}, input: {}, output: {}, error: null, subs: [] },
  ],
  hits: [],
  citations: [],
  citationErrors: [],
  error: null as { code: string; message: string; stage: string | null } | null,
})

export const payloadWithSubs = (runId: string) => ({
  ...payload(runId),
  stages: [
    {
      name: '检索',
      service: 'retriever',
      ms: 120,
      start: 0,
      status: 'ok',
      span: `${runId}-s01`,
      params: {},
      input: {},
      output: {},
      error: null,
      subs: [
        { name: 'bm25', service: 'search', ms: 40, start: 0, status: 'ok', span: `${runId}-s01.1`, params: {}, input: {}, output: {}, error: null, subs: [] },
      ],
    },
    { name: '生成', service: 'llm', ms: 200, start: 120, status: 'ok', span: `${runId}-s02`, params: {}, input: {}, output: {}, error: null, subs: [] },
  ],
})

export const hit = (n: number, kept: boolean) => ({
  n,
  chunkId: `chunk-${n}`,
  documentId: `doc-${n}`,
  revisionId: 'rev-1',
  indexVersionId: 'idx-1',
  doc: n === 1 ? '手册.pdf' : '规格.docx',
  ext: 'pdf',
  page: n,
  section: `第 ${n} 节`,
  text: n === 1 ? '片段正文 1，阈值 4 小时。' : '片段正文 2，第 2 节规定阈值 4 小时。',
  bm25: 0.9,
  vec: 0.8,
  rrf: 0.02,
  ce: 0.7,
  kept,
  drop: kept ? null : 'low_score',
  matchedBy: ['bm25'],
})

export const payloadWithHits = (runId: string) => ({
  ...payload(runId),
  retrieval: { candidateLimit: 54, attempts: [{ ms: 264 }] },
  hits: [hit(1, true), hit(2, false)],
})

export function mountConsole(props: Record<string, unknown> = {}) {
  return mount(TraceConsole, { attachTo: document.body, props })
}

export const evalCase = (overrides: Record<string, unknown> = {}) => ({
  id: 'Q01',
  question: 'P1 告警的首次响应时限和止损时限分别是多少？',
  kind: 'fact' as const,
  score: 1,
  passed: true,
  answer: '5 分钟首次响应，30 分钟止损。',
  why: '',
  datasetLabel: 'ops-v3',
  taskId: 'E-1041',
  runId: null,
  answerKind: 'answer' as const,
  spans: [],
  evidence: [],
  ...overrides,
})


