export * from './modules/retrieval/retrieval.types.js'
export { RetrievalService, RetrievalScopeError } from './modules/retrieval/retrieval.service.js'
export type { RetrievalClock } from './modules/retrieval/retrieval.service.js'
export { DEFAULT_RETRIEVAL_CONFIG, HARD_LIMITS, RRF_K_DEFAULT, clampConfig } from './modules/retrieval/retrieval.constants.js'
export { buildBm25Sql } from './modules/retrieval/bm25-search.js'
export type { SqlStatement } from './modules/retrieval/bm25-search.js'
export { buildVectorSql, cosineSimilarity } from './modules/retrieval/vector-search.js'
export { fuseChannels } from './modules/retrieval/fusion.js'
export { rerankCandidates } from './modules/retrieval/reranker.js'
export type { RerankOptions } from './modules/retrieval/reranker.js'
export { buildEvidence } from './modules/retrieval/context-builder.js'
export { computeHitSignal, evaluateGate, extractStructuredTerms } from './modules/retrieval/evidence-policy.js'
export { PgRetrievalPort } from './modules/retrieval/pg/pg-retrieval-port.js'
export { createPgPool } from './modules/retrieval/pg/pg-connection.js'
export { pruneStaleRevisions } from './modules/retrieval/pg/prune-revisions.js'

export { createFixedPlan, decideRoute } from './modules/query/fixed-plan.js'
export type { PlanInput } from './modules/query/fixed-plan.js'
export { rewriteOnce } from './modules/query/rewrite.service.js'

export { RagRunExecutor } from './modules/runs/rag-run-executor.js'
export type { AnswerGenerator, GenerateInput, GenerateResult, Planner, RagRunDeps, RunExecution } from './modules/runs/rag-run-executor.js'
export { RunEventWriter, TERMINAL_EVENT_TYPES, toNdjson } from './modules/runs/run-event-writer.js'
export type { RunEvent, RunEventType } from './modules/runs/run-event-writer.js'
export { buildGapAnswer, buildRunPayload, mapCitations } from './modules/runs/internal/run-payload.js'
export type { CitationMapping, CitationScope, PayloadInput } from './modules/runs/internal/run-payload.js'
export { buildNarrative, projectProcess } from './modules/runs/internal/process-narrative.js'
export type { NarrativeFacts, ProcessNarrative, ProcessView } from './modules/runs/internal/process-narrative.js'
export { RunTracker } from './modules/runs/run-tracker.js'
export type { TrackedRun, RunView } from './modules/runs/run-tracker.js'

export { RunQueue } from './modules/chat/run-queue.js'
export type { EnqueueInput, QueuedRun, QueueStatus, RunQueueDeps } from './modules/chat/run-queue.js'
export type { ChatSource } from './modules/chat/chat.types.js'

export { effectiveQuery, normalizeQueryText } from './common/query-text.js'

export { createChatModule } from './modules/chat/chat.module.js'
export type { ChatModuleConfig, RealPgConfig } from './modules/chat/chat.module.js'
export { ChatController } from './modules/chat/chat.controller.js'
export type { HttpResponse } from './modules/chat/chat.controller.js'
export { AttachmentStore, MAX_ATTACHMENT_BYTES } from './modules/chat/attachment-store.js'
export type { AttachmentUploadResult } from './modules/chat/attachment-store.js'
export { summarizeConversations, summarizeRuns, listConversationMessages } from './modules/chat/history-read-model.js'

export type { RuntimeStore, PersistedRun } from './modules/chat/persistence/runtime-store.js'
export { MemoryRuntimeStore } from './modules/chat/persistence/memory-runtime-store.js'
export { PgRuntimeStore } from './modules/chat/persistence/pg-runtime-store.js'

export { createKnowledgeModule } from './modules/knowledge/knowledge.module.js'
export { KnowledgeController } from './modules/knowledge/knowledge.controller.js'
export {
  KnowledgeService,
  KnowledgeNotFoundError,
  IndexBuilderPendingError
} from './modules/knowledge/knowledge.service.js'
export type { IndexBuilderPort } from './modules/knowledge/knowledge.service.js'
export type { IndexBuildResult } from '@kore/share-type'

export { createAppModule } from './app.module.js'
export { createHttpServer } from './bootstrap/http.adapter.js'
export { startServer, DEFAULT_PORT } from './bootstrap/bootstrap.js'
