/**
 * 负责：从进程环境（可回落到只读 env 文件）解析入库阶段的 PDF 路由 / MinerU / OCR 配置。
 * 不负责：任何解析逻辑；密钥只在本模块内读取，不写日志、不入库、不返回给调用方以外的层。
 * 被谁调用：集成侧的解析装配（scripts/rebuild-kb-chunks.ts、后续上传入口）。
 *
 * 与基准的差异：基准用 Nest ConfigService + KnowledgeConfigService 逐次读取，
 * 这里在入口解析一次并冻结成纯对象，解析层不直接读 process.env。
 */

import { existsSync, readFileSync } from 'node:fs'

import type { RuntimeSettingsValues } from '@kore/share-type'
import type { MineruConfig, PdfParseContext } from './knowledge-pdf-parser.types.js'
import { DEFAULT_MINERU_API_BASE_URL, DEFAULT_MINERU_TIMEOUT_MS } from './knowledge-pdf-parser.types.js'
import type { DocumentOcrImageHandler, DocumentOcrResult } from './knowledge-document.types.js'

const DEFAULT_OCR_TIMEOUT_MS = 30_000
const DEFAULT_MAX_OCR_IMAGES_PER_DOCUMENT = 20

/** `OCR_ENABLED` 与基准一致：未设置视为开启，显式 false/0/no/off 才关闭。 */
function parseEnabledFlag(value: string | undefined): boolean {
  if (value === undefined) {
    return true
  }

  return !['false', '0', 'no', 'off'].includes(value.trim().toLowerCase())
}

/** 解析 KEY=VALUE 行：去引号与空白，忽略注释；不做插值。 */
function parseEnvFile(path: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const raw of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq <= 0) continue
    out[line.slice(0, eq).trim()] = line.slice(eq + 1).trim()
  }
  return out
}

/** 环境读取器：process.env 优先，KORE_PROVIDER_ENV_FILE 指向的文件只作兜底。 */
export type EnvReader = (key: string) => string | undefined

export function createEnvReader(env: NodeJS.ProcessEnv = process.env): EnvReader {
  const file = env.KORE_PROVIDER_ENV_FILE && existsSync(env.KORE_PROVIDER_ENV_FILE)
    ? parseEnvFile(env.KORE_PROVIDER_ENV_FILE)
    : {}
  return (key: string) => {
    const value = env[key]?.trim() || file[key]?.trim()
    return value ? value : undefined
  }
}

/**
 * 用当前生效设置覆盖 OCR 三项配置：开关、服务地址、模型。
 * 其余键（API Key、超时、图片上限）仍只从环境读取——密钥不进设置库。
 * 设置里留空或缺失时回落到环境值，避免「没配过」反而把已有环境配置关掉。
 */
export function createSettingsOcrEnv(
  read: EnvReader,
  values: RuntimeSettingsValues
): EnvReader {
  const settingKey: Record<string, string> = {
    OCR_ENABLED: 'ocr.enabled',
    OCR_BASE_URL: 'ocr.baseUrl',
    OCR_MODEL: 'ocr.model'
  }
  return (key) => {
    const name = settingKey[key]
    if (name === undefined) return read(key)
    const value = values[name]
    if (typeof value === 'boolean') return String(value)
    if (typeof value === 'string' && value.trim() !== '') return value
    return read(key)
  }
}

export function resolveMineruConfig(read: EnvReader): MineruConfig | null {
  const apiKey = read('MINERU_API_KEY') ?? null
  const baseUrl = read('MINERU_BASE_URL')?.replace(/\/+$/, '') ?? null
  // 与基准 hasMineruProvider 一致：本地服务或云端密钥任一存在即视为已配置。
  if (!apiKey && !baseUrl) {
    return null
  }

  const timeout = Number(read('MINERU_TIMEOUT_MS'))
  return {
    apiKey,
    apiBaseUrl: (read('MINERU_API_BASE_URL') ?? DEFAULT_MINERU_API_BASE_URL).replace(/\/+$/, ''),
    modelVersion: read('MINERU_MODEL_VERSION')?.toLowerCase() === 'pipeline' ? 'pipeline' : 'vlm',
    timeoutMs: Number.isFinite(timeout) && timeout > 0 ? Math.floor(timeout) : DEFAULT_MINERU_TIMEOUT_MS,
    localEndpoint: baseUrl
      ? baseUrl.endsWith('/file_parse') ? baseUrl : `${baseUrl}/file_parse`
      : null
  }
}

export function resolvePdfParseContext(read: EnvReader): PdfParseContext {
  const mode = read('PDF_PARSER_MODE')?.toLowerCase()
  return {
    mode: mode === 'native' || mode === 'mineru' ? mode : 'auto',
    mineru: resolveMineruConfig(read),
    debugDir: read('MINERU_DEBUG_DIR') ?? null
  }
}

/**
 * OCR 图片识别回调：与基准同一套提示词与两次尝试策略。
 * 未配置时返回 not_configured，由解析层如实标注，不编造识别结果。
 */
export function createOcrImageHandler(read: EnvReader): DocumentOcrImageHandler {
  const enabled = parseEnabledFlag(read('OCR_ENABLED'))
  const apiKey = read('OCR_API_KEY')
  const baseUrl = read('OCR_BASE_URL')?.replace(/\/+$/, '')
  const model = read('OCR_MODEL')
  const timeoutValue = Number(read('OCR_TIMEOUT_MS'))
  const timeoutMs = Number.isFinite(timeoutValue) && timeoutValue > 0 ? Math.floor(timeoutValue) : DEFAULT_OCR_TIMEOUT_MS
  const maxImagesValue = Number(read('OCR_MAX_IMAGES_PER_DOCUMENT'))
  let remainingImages = Number.isFinite(maxImagesValue) && maxImagesValue > 0
    ? Math.floor(maxImagesValue)
    : DEFAULT_MAX_OCR_IMAGES_PER_DOCUMENT

  const endpoint = baseUrl
    ? baseUrl.endsWith('/chat/completions') ? baseUrl : `${baseUrl}/chat/completions`
    : null

  return async (image) => {
    if (!enabled || !endpoint || !apiKey || !model) {
      const missing = [
        !enabled && 'OCR_ENABLED',
        !endpoint && 'OCR_BASE_URL',
        !apiKey && 'OCR_API_KEY',
        !model && 'OCR_MODEL'
      ].filter(Boolean).join('、')
      return { status: 'not_configured', message: `OCR 配置未生效：${missing}` }
    }

    if (remainingImages <= 0) {
      return { status: 'limit_reached' }
    }
    remainingImages -= 1

    try {
      const primary = await requestOcrText(endpoint, apiKey, model, image, timeoutMs)
      const secondary = shouldRetryStructuredOcr(primary)
        ? await requestOcrText(endpoint, apiKey, model, image, timeoutMs, [
            '请从上到下、从左到右逐字抄录整张图片，包括卡片、图表标题、流程框和底部说明框。',
            '如果图片中有 ACTION CODE、处置代码、code、编号等字段，必须把字段名和旁边或下方的大写连字符值单独输出。',
            '不要把百分比或 hours/minutes 这类时间窗口误当成代码。'
          ].join('\n'))
        : null

      const text = mergeOcrText(primary, secondary)
      return text ? { status: 'success', text } : { status: 'empty', message: 'OCR 未识别到文字' }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error'
      console.warn(`[KnowledgeOCR] request failed: ${message}`)
      return { status: 'failed', message: 'OCR 服务调用失败或超时' }
    }
  }
}

async function requestOcrText(
  endpoint: string,
  apiKey: string,
  model: string,
  image: { buffer: Buffer; mimeType: string; sourceName: string },
  timeoutMs: number,
  extraInstruction?: string
): Promise<string | null> {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      messages: [
        {
          role: 'system',
          content: [
            '你是知识库入库阶段的 OCR 引擎。',
            '只输出图片中真实可见的文字。',
            '保持原有换行、编号、表格字段和值；图片中有表格、卡片或多列布局时，按 Markdown 表格输出字段和值。',
            '英文大写编号、连字符代码、百分比、日期、金额、时间窗口是高优先级机器值，必须逐字保留，不要把相邻列的值串列。',
            '不要解释、不要总结、不要补全不可见内容。',
            extraInstruction
          ].filter(Boolean).join('\n')
        },
        {
          role: 'user',
          content: [
            { type: 'text', text: `识别这张图片中的文字，来源：${image.sourceName}` },
            {
              type: 'image_url',
              image_url: {
                url: `data:${image.mimeType};base64,${image.buffer.toString('base64')}`,
                detail: 'high'
              }
            }
          ]
        }
      ]
    }),
    signal: AbortSignal.timeout(timeoutMs)
  })

  if (!response.ok) {
    console.warn(`[KnowledgeOCR] HTTP ${response.status}`)
    throw new Error(`OCR service returned HTTP ${response.status}`)
  }

  const payload = await response.json() as {
    choices?: Array<{ message?: { content?: unknown } }>
  }
  return normalizeOcrText(payload.choices?.[0]?.message?.content)
}

function normalizeOcrText(content: unknown): string | null {
  if (typeof content !== 'string') {
    return null
  }

  const text = content
    .replace(/^```(?:text|txt|markdown)?\s*/i, '')
    .replace(/```$/i, '')
    .trim()

  if (!text || /^(没有|无法|未识别|no text|unable)/i.test(text)) {
    return null
  }

  return text
}

function mergeOcrText(primary: string | null, secondary: string | null): string | null {
  if (!primary) {
    return secondary
  }

  if (!secondary || primary.includes(secondary)) {
    return primary
  }

  if (secondary.includes(primary)) {
    return secondary
  }

  return `${primary}\n\n${secondary}`
}

function shouldRetryStructuredOcr(text: string | null): boolean {
  if (!text) {
    return false
  }

  const normalized = text.toLowerCase()
  const mentionsStructuredCode = normalized.includes('action code') || text.includes('处置代码')
  const hasMachineCode = /\b[A-Z]{2,}(?:-[A-Z0-9]{2,})+\b/.test(text)

  return mentionsStructuredCode && !hasMachineCode
}

export type { DocumentOcrResult }
