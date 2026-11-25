import { readFileSync } from 'node:fs'
import { normalizeLlmBaseUrl } from './llm-json.js'

/**
 * LLM provider 配置解析（环境边界层）。
 * 配置项名称与原项目 .env.local 保持一致；密钥只在进程内读取，不写日志、不入库、不提交。
 * 可选 `KORE_PROVIDER_ENV_FILE` 指向只读 env 文件路径（如原项目 .env.local），
 * 已存在于 process.env 的显式注入优先于文件值。
 */

export const LLM_ENV_API_KEY = 'LLM_API_KEY'
export const LLM_ENV_BASE_URL = 'LLM_BASE_URL'
export const LLM_ENV_MODEL = 'LLM_MODEL'
export const LLM_ENV_TIMEOUT_MS = 'LLM_TIMEOUT_MS'
export const LLM_ENV_MAX_TOKENS = 'LLM_MAX_TOKENS'
export const PROVIDER_ENV_FILE = 'KORE_PROVIDER_ENV_FILE'

/** 单轮生成超时（迁移自原项目 AGENT_STEP_TIMEOUT_MS=10s）。 */
export const DEFAULT_LLM_TIMEOUT_MS = 10_000
/** 未显式配置时的输出上限。 */
export const DEFAULT_LLM_MAX_TOKENS = 1024

export interface LlmProviderConfig {
  apiKey: string
  baseUrl: string | null
  model: string
  timeoutMs: number
  maxTokens: number
  /** apiKey 与 model 同时齐备才算已配置；缺任一项走诚实降级，不静默真实调用。 */
  configured: boolean
}

type EnvSource = Record<string, string | undefined>

/** 纯函数：从环境字典解析 provider 配置，便于单测注入。 */
export function parseLlmProviderConfig(env: EnvSource): LlmProviderConfig {
  const apiKey = env[LLM_ENV_API_KEY]?.trim() ?? ''
  const model = env[LLM_ENV_MODEL]?.trim() ?? ''
  const baseUrl = normalizeLlmBaseUrl(env[LLM_ENV_BASE_URL])
  const timeoutMs = parsePositiveInt(env[LLM_ENV_TIMEOUT_MS], DEFAULT_LLM_TIMEOUT_MS)
  const maxTokens = parsePositiveInt(env[LLM_ENV_MAX_TOKENS], DEFAULT_LLM_MAX_TOKENS)

  return {
    apiKey,
    baseUrl,
    model,
    timeoutMs,
    maxTokens,
    configured: Boolean(apiKey && model)
  }
}

/** 只读解析 env 文件：忽略注释/空行，取首个 `=` 分割，去掉首尾引号与空白。 */
export function loadEnvFile(path: string): EnvSource {
  const source = readFileSync(path, 'utf8')
  const parsed: EnvSource = {}

  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eqIndex = line.indexOf('=')
    if (eqIndex === -1) continue
    const key = line.slice(0, eqIndex).trim()
    const value = stripQuotes(line.slice(eqIndex + 1).trim())
    if (key) parsed[key] = value
  }

  return parsed
}

/** 装配时解析：process.env 优先；KORE_PROVIDER_ENV_FILE 指向的文件只作兜底来源。 */
export function resolveLlmProviderConfig(): LlmProviderConfig {
  const envFilePath = process.env[PROVIDER_ENV_FILE]?.trim()
  const fileEnv = envFilePath ? loadEnvFile(envFilePath) : {}
  const merged: EnvSource = { ...fileEnv, ...process.env }
  return parseLlmProviderConfig(merged)
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value?.trim() ?? '', 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

function stripQuotes(value: string): string {
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    return value.slice(1, -1)
  }
  return value
}
