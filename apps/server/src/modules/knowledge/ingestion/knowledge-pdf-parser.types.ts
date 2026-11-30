/**
 * 负责：PDF 解析的模式、检查结果、路由决策等类型，以及 MinerU / VLM 的常量。
 * 不负责：任何解析逻辑。
 * 被谁调用：knowledge-pdf-parser.service 与 knowledge-pdf-routing。
 */

export type PdfParserMode = 'auto' | 'native' | 'mineru'

export type PdfInspection = {
  pageCount: number
  blankPageCount: number
  invalidCharacterRatio: number
  imagePageRatio: number
  tableLineRatio: number
  shortLineRatio: number
  densePageRatio: number
}

export type PdfRouteDecision = {
  useMineru: boolean
  reasons: string[]
}

export type MineruApiResponse<T> = {
  code: number
  msg: string
  data?: T
}

export type MineruBatchResult = {
  state: string
  full_zip_url?: string
  err_msg?: string
}

/**
 * MinerU 凭据；由集成侧从只读 env 文件解析后注入，解析层不直接读 process.env。
 * `localEndpoint` 非空表示优先走本地 MinerU 服务（基准 `MINERU_BASE_URL`），
 * 为空才走云端 API（基准 `MINERU_API_KEY`）。
 */
export type MineruConfig = {
  apiKey: string | null
  apiBaseUrl: string
  modelVersion: 'pipeline' | 'vlm'
  timeoutMs: number
  localEndpoint: string | null
}

/** 一次 PDF 解析的路由上下文：模式、MinerU 凭据、调试目录。 */
export type PdfParseContext = {
  mode: PdfParserMode
  mineru: MineruConfig | null
  debugDir: string | null
}

export const DEFAULT_MINERU_TIMEOUT_MS = 180_000
export const DEFAULT_MINERU_API_BASE_URL = 'https://mineru.net/api/v4'
export const MINERU_POLL_INTERVAL_MS = 2_000
export const VLM_ENHANCEMENT_WIDTH = 1600
