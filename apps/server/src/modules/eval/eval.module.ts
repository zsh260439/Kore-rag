import type { Pool } from 'pg'
import { EvalController } from './eval.controller.js'
import { EvalService } from './eval.service.js'

export interface EvalModuleDeps {
  pool: Pool
  schema: string
}

/** eval 模块装配根：service 持有 SQL，controller 只做入口校验与错误映射。 */
export function createEvalModule(deps: EvalModuleDeps) {
  const service = new EvalService(deps)
  const controller = new EvalController(service)
  return { service, controller }
}
