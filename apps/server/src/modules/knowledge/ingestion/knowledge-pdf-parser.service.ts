/**
 * 负责：PDF 解析的路由与 MinerU 编排——原生文本层、版面解析（MinerU 云端 / 本地）、VLM 补强与缺页回填。
 * 不负责：原生文本层实现（knowledge-document.pdf）、OCR 调用（knowledge-document.pdf-ocr）、
 *         版面判定与归档解析（knowledge-pdf-routing / mineru-content-list.parser）。
 * 被谁调用：knowledge-document.parser 的 pdf handler（经 ParseKnowledgeDocumentOptions.parsePdf）。
 *
 * 逐字迁移自基准 `knowledge-pdf-parser.service.ts`，仅做两处适配：
 * 1. Nest ConfigService → 构造入参 `PdfParseContext`（配置由集成侧在入口解析一次）。
 * 2. 去掉 `UnprocessableEntityException`，改为抛带中文原因的普通 Error。
 */

import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import JSZip from 'jszip'

import {
  decidePdfParser,
  downloadMineruArchive,
  enhanceRiskyMineruPagesWithVlm,
  fetchMineruResource,
  getMineruErrorMessage,
  inspectPdf,
  mergeMissingNativePages,
  wait,
  withParser
} from './knowledge-pdf-routing.js'
import {
  DEFAULT_MINERU_API_BASE_URL,
  DEFAULT_MINERU_TIMEOUT_MS,
  MINERU_POLL_INTERVAL_MS
} from './knowledge-pdf-parser.types.js'
import type { MineruApiResponse, MineruBatchResult, PdfParseContext } from './knowledge-pdf-parser.types.js'
import { parseMarkdownDocument, parsePdfDocument } from './knowledge-document.parser.js'
import type { ParsedDocument, ParseKnowledgeDocumentOptions } from './knowledge-document.parser.js'
import { parseMineruContentList, parseMineruContentListV2 } from './mineru-content-list.parser.js'

export class KnowledgePdfParserService {
  constructor(private readonly context: PdfParseContext) {}

  async parse(buffer: Buffer, options: ParseKnowledgeDocumentOptions): Promise<ParsedDocument> {
    const mode = this.context.mode
    if (mode === 'native') {
      return withParser(await parsePdfDocument(buffer, options), 'native', ['forced_native'])
    }

    if (mode === 'mineru') {
      try {
        return withParser(await this.parseWithMineru(buffer, options), 'mineru', ['forced_mineru'])
      } catch (error) {
        throw new Error(getMineruErrorMessage(error))
      }
    }

    const inspection = await inspectPdf(buffer)
    const decision = decidePdfParser(inspection)
    if (!decision.useMineru || !this.hasMineruProvider()) {
      const reasons = decision.useMineru ? [...decision.reasons, 'mineru_unavailable'] : decision.reasons
      return withParser(await parsePdfDocument(buffer, options), 'native', reasons)
    }

    try {
      return withParser(await this.parseWithMineru(buffer, options), 'mineru', decision.reasons)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error'
      console.warn(`[KnowledgePDF] MinerU failed, using native parser: ${message}`)
      return withParser(
        await parsePdfDocument(buffer, options),
        'native',
        [...decision.reasons, 'mineru_failed']
      )
    }
  }

  private async parseWithMineru(
    buffer: Buffer,
    options: ParseKnowledgeDocumentOptions
  ): Promise<ParsedDocument> {
    const archive = this.context.mineru?.localEndpoint
      ? await this.requestLocalMineru(buffer)
      : await this.requestMineruCloud(buffer)
    const zip = await JSZip.loadAsync(archive)
    await this.saveMineruDebugFiles(zip, buffer)
    const parsed = await this.parseMineruArchive(zip)
    const enhanced = await enhanceRiskyMineruPagesWithVlm(buffer, parsed, options)
    const native = await parsePdfDocument(buffer, { ...options, ocrImage: undefined })
    return mergeMissingNativePages(enhanced, native)
  }

  /** 本地 MinerU 服务（基准 `MINERU_BASE_URL`）：表单直传，直接拿 zip。 */
  private async requestLocalMineru(buffer: Buffer): Promise<Uint8Array> {
    const endpoint = this.context.mineru?.localEndpoint
    if (!endpoint) {
      throw new Error('MINERU_BASE_URL is not configured')
    }

    const form = new FormData()
    form.append('files', new Blob([new Uint8Array(buffer)], { type: 'application/pdf' }), 'document.pdf')
    form.append('return_md', 'true')
    form.append('return_content_list', 'true')
    form.append('return_middle_json', 'true')
    form.append('return_model_output', 'true')
    form.append('response_format_zip', 'true')

    const response = await fetch(endpoint, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(this.context.mineru?.timeoutMs ?? DEFAULT_MINERU_TIMEOUT_MS)
    })

    if (!response.ok) {
      throw new Error(`MinerU returned HTTP ${response.status}`)
    }

    return new Uint8Array(await response.arrayBuffer())
  }

  private async requestMineruCloud(buffer: Buffer): Promise<Uint8Array> {
    const mineru = this.context.mineru
    if (!mineru?.apiKey) {
      throw new Error('MINERU_API_KEY is not configured')
    }

    const baseUrl = mineru.apiBaseUrl
    const dataId = createHash('sha256').update(buffer).digest('hex').slice(0, 32)
    const submission = await this.requestMineruApi<{
      batch_id: string
      file_urls: string[]
    }>(`${baseUrl}/file-urls/batch`, mineru.apiKey, {
      method: 'POST',
      body: JSON.stringify({
        files: [{ name: 'document.pdf', data_id: dataId }],
        model_version: mineru.modelVersion,
        enable_formula: true,
        enable_table: true,
        language: 'ch'
      })
    })
    const uploadUrl = submission.file_urls[0]
    if (!uploadUrl) {
      throw new Error('MinerU did not return a file upload URL')
    }

    const upload = await fetchMineruResource('file upload', uploadUrl, {
      method: 'PUT',
      body: new Uint8Array(buffer),
      signal: AbortSignal.timeout(mineru.timeoutMs)
    })
    if (!upload.ok) {
      throw new Error(`MinerU file upload returned HTTP ${upload.status}`)
    }

    const deadline = Date.now() + mineru.timeoutMs
    while (Date.now() < deadline) {
      const status = await this.requestMineruApi<{
        extract_result: MineruBatchResult[]
      }>(`${baseUrl}/extract-results/batch/${submission.batch_id}`, mineru.apiKey)
      const result = status.extract_result[0]
      if (result?.state === 'done' && result.full_zip_url) {
        return downloadMineruArchive(result.full_zip_url, mineru.timeoutMs)
      }
      if (result?.state === 'failed') {
        throw new Error(result.err_msg || 'MinerU extraction failed')
      }
      await wait(MINERU_POLL_INTERVAL_MS)
    }

    throw new Error('MinerU extraction timed out')
  }

  private async requestMineruApi<T>(
    url: string,
    apiKey: string,
    init: RequestInit = {}
  ): Promise<T> {
    const response = await fetchMineruResource('API request', url, {
      ...init,
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...init.headers
      },
      signal: AbortSignal.timeout(this.context.mineru?.timeoutMs ?? DEFAULT_MINERU_TIMEOUT_MS)
    })
    if (!response.ok) {
      throw new Error(`MinerU API returned HTTP ${response.status}`)
    }

    const payload = await response.json() as MineruApiResponse<T>
    if (payload.code !== 0 || !payload.data) {
      throw new Error(payload.msg || `MinerU API returned code ${payload.code}`)
    }
    return payload.data
  }

  private async parseMineruArchive(zip: JSZip): Promise<ParsedDocument> {
    const entries = Object.values(zip.files).filter((entry) => !entry.dir)
    const contentListV2 = entries.find((entry) => entry.name.toLowerCase().endsWith('content_list_v2.json'))
    if (contentListV2) {
      return parseMineruContentListV2(await contentListV2.async('string'))
    }

    const contentList = entries.find((entry) => entry.name.toLowerCase().endsWith('content_list.json'))
    if (contentList) {
      return parseMineruContentList(await contentList.async('string'))
    }

    const markdownEntry = entries.find(
      (entry) => !entry.dir && entry.name.toLowerCase().endsWith('.md')
    )
    if (!markdownEntry) {
      throw new Error('MinerU response does not contain Markdown')
    }

    const parsed = await parseMarkdownDocument(await markdownEntry.async('string'))
    return {
      ...parsed,
      fileType: 'pdf',
      sourceKind: 'pdf-mineru'
    }
  }

  private async saveMineruDebugFiles(zip: JSZip, buffer: Buffer): Promise<void> {
    const entries = Object.values(zip.files).filter((entry) =>
      !entry.dir && /_(?:middle|model|layout)\.json$/i.test(entry.name)
    )
    if (entries.length === 0) {
      return
    }

    const root = this.context.debugDir || resolve(process.cwd(), 'storage', 'mineru-debug')
    const documentDir = resolve(root, createHash('sha256').update(buffer).digest('hex').slice(0, 16))

    try {
      await mkdir(documentDir, { recursive: true })
      await Promise.all(entries.map(async (entry) => {
        const fileName = entry.name.replace(/\\/g, '/').split('/').at(-1) ?? 'mineru-debug.json'
        await writeFile(resolve(documentDir, fileName), await entry.async('nodebuffer'))
      }))
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error'
      console.warn(`[KnowledgePDF] MinerU debug files were not saved: ${message}`)
    }
  }

  private hasMineruProvider(): boolean {
    // 与基准一致：本地服务地址或云端密钥任一存在即可用。
    return Boolean(this.context.mineru?.localEndpoint || this.context.mineru?.apiKey)
  }
}

/** 对外契约保持原样：这两个判定函数仍从本模块导出，测试与调用方无需改路径。 */
export { mergeMissingNativePages, shouldEnhancePdfPageWithVlm } from './knowledge-pdf-routing.js'

export { DEFAULT_MINERU_API_BASE_URL }
