/** API 层错误码；与 HTTP status 的映射在 HTTP 装配阶段实现。 */
export const API_ERROR = {
  invalidRunOptions: 'INVALID_RUN_OPTIONS',
  invalidInput: 'INVALID_INPUT',
  planUnsupportedRoute: 'PLAN_UNSUPPORTED_ROUTE',
  evidenceInsufficient: 'EVIDENCE_INSUFFICIENT',
  providerError: 'PROVIDER_ERROR',
  providerTimeout: 'PROVIDER_TIMEOUT',
  emptyModelResponse: 'EMPTY_MODEL_RESPONSE',
  cancelled: 'CANCELLED',
  runNotFound: 'RUN_NOT_FOUND',
  notFound: 'NOT_FOUND',
  indexBuildPending: 'INDEX_BUILD_PENDING',
  buildInProgress: 'BUILD_IN_PROGRESS',
  payloadTooLarge: 'PAYLOAD_TOO_LARGE',
  unsupportedMediaType: 'UNSUPPORTED_MEDIA_TYPE'
} as const

export type ApiErrorCode = (typeof API_ERROR)[keyof typeof API_ERROR]
