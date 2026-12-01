/**
 * 负责：评测演示种子的数据类型定义。
 * 不负责：任何种子数据或写入逻辑。
 * 被谁调用：seed/* 数据文件与 eval-seed 汇总出口。
 */
import type { EvalMetrics } from '@kore/share-type'

export interface SeedMetricVersion { id: string; sha: string; kind: string; caseCount: number; tokensLabel: string; costCny: number; durationMs: number; metrics: EvalMetrics; opt: string; files: string; createdAt: string }
export interface SeedRun { id: string; status: string; progress: number; configLabel: string; indexLabel: string; datasetLabel: string; passRate: number | null; p95Seconds: number | null; costCny: number; startedAt: string; stage: string }
export interface SeedConfigVersion { label: string; note: string; createdBy: string; current: boolean; createdAt: string }
export interface SeedIndexVersion { label: string; embedding: string; dimensions: number; chunkSize: number; overlap: number; documentCount: number; chunkCount: number; storageBytes: number; status: string; current: boolean; createdAt: string }
export interface SeedPreset { id: string; name: string; model: string; judge: string; temperature: number; maxTokens: number; note: string; lastUsedAt: string; sortOrder: number }
export interface SeedDataset { label: string; name: string; caseCount: number; factCount: number; multiCount: number; refusalCount: number; source: string; goldFactCount: number; judgeMethod: string; current: boolean; createdAt: string }
export interface SeedPromptVariable { key: string; value: string }
export interface SeedPromptHistory { label: string; createdAt: string }
export interface SeedPrompt { key: string; name: string; note: string; version: string; body: string; variables: SeedPromptVariable[]; history: SeedPromptHistory[]; sortOrder: number }
export interface SeedCase { key: string; kind: string; question: string; answer: string; score: number; passed: boolean; why: string; evidence: Array<{ document: string; snippet: string; score: number }>; sortOrder: number }
export interface SeedSpan { name: string; ms: number; note: string; input: string; output: string; tokens: number }
export interface SeedTrace { id: string; caseKey: string; taskId: string; spans: SeedSpan[] }
export interface SeedDoc { name: string; pages: number; chunks: number; status: string; updatedAt: string }
export interface SeedPrice { operation: string; provider: string; model: string; unitPriceCny: number; unitLabel: string; monthUsageLabel: string; monthCostCny: number }
export interface SeedActivity { seedKey: string; occurredAt: string; message: string; kind: string }
export interface SeedTodo { seedKey: string; severity: string; title: string; detail: string; targetPage: string; actionLabel: string; needsAction: boolean; sortOrder: number }
export interface SeedCostDay { date: string; costCny: number; complete: boolean }
