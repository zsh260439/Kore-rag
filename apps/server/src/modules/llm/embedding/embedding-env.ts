import { existsSync, readFileSync } from 'node:fs'

/**
 * Embedding provider 配置解析：进程环境变量优先，缺失项可由只读 env 文件补齐。
 * env 文件路径由 KORE_PROVIDER_ENV_FILE 指向（原项目 .env.local 绝对路径）；
 * 本模块只读引用，不复制文件进仓库、不回传密钥值。
 */
export interface EmbeddingEnv {
  readonly available: boolean
  readonly apiKey: string
  readonly baseUrl: string
  readonly model: string
  readonly dimensions: number
  /** 配置来源说明，仅记录到证据/日志，不含密钥。 */
  readonly source: 'process-env' | 'env-file' | 'none'
}

const FALLBACK: EmbeddingEnv = {
  available: false,
  apiKey: '',
  baseUrl: '',
  model: '',
  dimensions: 0,
  source: 'none'
}

/** 解析 KEY=VALUE 行：去掉首尾引号与空白，忽略注释与空行；不做插值展开。 */
function parseEnvFile(path: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const raw of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq <= 0) continue
    const key = line.slice(0, eq).trim()
    let value = line.slice(eq + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    out[key] = value
  }
  return out
}

/**
 * 解析 embedding 配置。进程环境变量已存在的项不被 env 文件覆盖（override:false 语义）。
 * 任一必备项缺失即返回 available=false 的空配置，由装配层选用 null 实现并诚实标注。
 */
export function resolveEmbeddingEnv(env: NodeJS.ProcessEnv = process.env): EmbeddingEnv {
  const file = env.KORE_PROVIDER_ENV_FILE && existsSync(env.KORE_PROVIDER_ENV_FILE)
    ? parseEnvFile(env.KORE_PROVIDER_ENV_FILE)
    : {}

  const pick = (key: string): string => env[key]?.trim() || file[key] || ''
  const apiKey = pick('EMBEDDING_API_KEY')
  const baseUrl = pick('EMBEDDING_BASE_URL').replace(/\/embeddings\/?$/, '')
  const model = pick('EMBEDDING_MODEL')
  const dimensions = Number(pick('EMBEDDING_DIMENSIONS'))

  if (!apiKey || !baseUrl || !model || !Number.isInteger(dimensions) || dimensions <= 0) {
    return FALLBACK
  }

  return {
    available: true,
    apiKey,
    baseUrl,
    model,
    dimensions,
    source: env.EMBEDDING_API_KEY ? 'process-env' : 'env-file'
  }
}
