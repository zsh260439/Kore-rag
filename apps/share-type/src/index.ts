export * from './run.js'
export * from './trace.js'

/** API 层错误码；与 HTTP status 的映射在 HTTP 装配阶段实现。 */
export const API_ERROR = {
  invalidRunOptions: 'INVALID_RUN_OPTIONS',
  invalidInput: 'INVALID_INPUT',
  planUnsupportedRoute: 'PLAN_UNSUPPORTED_ROUTE',
  evidenceInsufficient: 'EVIDENCE_INSUFFICIENT',
  cancelled: 'CANCELLED'
} as const

export type ApiErrorCode = (typeof API_ERROR)[keyof typeof API_ERROR]
