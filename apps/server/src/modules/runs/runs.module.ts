import type { RetrievalService } from '../retrieval/retrieval.service.js'
import type { AnswerGenerator, Planner, RagRunDeps } from './rag-run-executor.js'
import { RagRunExecutor } from './rag-run-executor.js'
import { RunsService } from './runs.service.js'

export interface RunsModuleDeps {
  retrieval: RetrievalService
  generator: AnswerGenerator
  planner: Planner
  rewrite: (query: string) => string | null
  config: RagRunDeps['config']
  configProvider?: RagRunDeps['configProvider']
  now: () => string
  nowMs: () => number
  onEvent?: RagRunDeps['onEvent']
}

/**
 * run 模块装配根：组装执行器与 run 服务门面。事件写入 / 载荷投影 / 过程叙事等
 * 私有实现收在 internal/，对外只暴露执行器与服务。
 */
export function createRunsModule(deps: RunsModuleDeps) {
  const executor = new RagRunExecutor(deps)
  const service = new RunsService(executor)
  return { executor, service }
}
