import assert from 'node:assert/strict'
import { test } from 'vitest'

import { KnowledgePdfParserService } from '../../src/modules/knowledge/ingestion/knowledge-pdf-parser.service.js'
import type { PdfParseContext } from '../../src/modules/knowledge/ingestion/knowledge-pdf-parser.types.js'
import { createMinimalPdf } from '../fixtures/minimal-pdf.js'

function context(overrides: Partial<PdfParseContext> = {}): PdfParseContext {
  return { mode: 'auto', mineru: null, debugDir: null, ...overrides }
}

test('forced native mode never calls MinerU and reports the reason', async () => {
  const service = new KnowledgePdfParserService(context({ mode: 'native' }))
  const parsed = await service.parse(
    createMinimalPdf(['Alert threshold is 20 mm and the control value is 30 mm.']),
    {}
  )

  assert.equal(parsed.parser?.engine, 'native')
  assert.deepEqual(parsed.parser?.reasons, ['forced_native'])
  assert.match(parsed.rawContent, /Alert threshold is 20 mm/)
})

test('auto mode without MinerU credentials degrades to native instead of failing', async () => {
  const service = new KnowledgePdfParserService(context())
  const parsed = await service.parse(
    createMinimalPdf(['Settlement reached 11.4 mm at ring 44.']),
    {}
  )

  assert.equal(parsed.parser?.engine, 'native')
  assert.equal(parsed.blocks.length > 0, true)
})

test('a risky PDF with unreachable MinerU falls back to native and records mineru_failed', async () => {
  // 空白页会命中 decidePdfParser 的 blank_pages，从而真的走 MinerU 分支。
  const service = new KnowledgePdfParserService(
    context({
      mineru: { apiKey: 'probe', apiBaseUrl: 'http://127.0.0.1:9', modelVersion: 'vlm', timeoutMs: 300, localEndpoint: null }
    })
  )
  const parsed = await service.parse(createMinimalPdf([]), {})

  assert.equal(parsed.parser?.engine, 'native')
  assert.ok(parsed.parser?.reasons.includes('mineru_failed'))
})

test('a risky PDF without MinerU credentials records mineru_unavailable', async () => {
  const service = new KnowledgePdfParserService(context())
  const parsed = await service.parse(createMinimalPdf([]), {})

  assert.equal(parsed.parser?.engine, 'native')
  assert.ok(parsed.parser?.reasons.includes('mineru_unavailable'))
})

test('a local MinerU endpoint alone counts as a configured provider', async () => {
  // 基准 hasMineruProvider：本地服务地址或云端密钥任一存在即可用。
  const service = new KnowledgePdfParserService(
    context({
      mineru: {
        apiKey: null,
        apiBaseUrl: 'http://127.0.0.1:9',
        modelVersion: 'vlm',
        timeoutMs: 300,
        localEndpoint: 'http://127.0.0.1:9/file_parse'
      }
    })
  )
  const parsed = await service.parse(createMinimalPdf([]), {})

  assert.equal(parsed.parser?.engine, 'native')
  assert.ok(parsed.parser?.reasons.includes('mineru_failed'))
})

test('missing OCR configuration is reported, not invented', async () => {
  const service = new KnowledgePdfParserService(context())
  const parsed = await service.parse(createMinimalPdf([]), {
    ocrImage: async () => ({ status: 'not_configured', message: 'OCR 配置未生效：OCR_API_KEY' })
  })

  assert.equal(parsed.sourceKind, 'pdf-visual')
  assert.equal(parsed.blocks.length, 0)
  assert.equal(parsed.ocr?.status, 'not_configured')
})

test('forced mineru mode surfaces the upstream failure instead of silently using native', async () => {
  const service = new KnowledgePdfParserService(
    context({
      mode: 'mineru',
      mineru: { apiKey: 'probe', apiBaseUrl: 'http://127.0.0.1:9', modelVersion: 'vlm', timeoutMs: 300, localEndpoint: null }
    })
  )

  await assert.rejects(() => service.parse(createMinimalPdf(['probe']), {}), /MinerU/)
})
