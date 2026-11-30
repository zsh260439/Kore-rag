import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'vitest'

import {
  createEnvReader,
  createOcrImageHandler,
  resolveMineruConfig,
  resolvePdfParseContext
} from '../../src/modules/knowledge/ingestion/knowledge-ingestion-config.js'

test('PDF parser mode falls back to auto for unknown values', () => {
  const values: Record<string, string> = { PDF_PARSER_MODE: 'something-else' }
  assert.equal(resolvePdfParseContext((key) => values[key]).mode, 'auto')
})

test('MinerU stays unavailable when no API key is configured', () => {
  assert.equal(resolveMineruConfig(() => undefined), null)
  assert.equal(resolvePdfParseContext(() => undefined).mineru, null)
})

test('a local MinerU base URL configures the provider without a cloud API key', () => {
  const values: Record<string, string> = { MINERU_BASE_URL: 'http://127.0.0.1:8000/' }
  const mineru = resolveMineruConfig((key) => values[key])

  assert.equal(mineru?.apiKey, null)
  assert.equal(mineru?.localEndpoint, 'http://127.0.0.1:8000/file_parse')
  assert.equal(resolvePdfParseContext((key) => values[key]).mineru !== null, true)
})

test('an already suffixed MinerU endpoint is not doubled', () => {
  const values: Record<string, string> = { MINERU_BASE_URL: 'http://127.0.0.1:8000/file_parse' }
  assert.equal(resolveMineruConfig((key) => values[key])?.localEndpoint, 'http://127.0.0.1:8000/file_parse')
})

test('MinerU config normalises the base URL and rejects a non-positive timeout', () => {
  const values: Record<string, string> = {
    MINERU_API_KEY: 'probe-key',
    MINERU_API_BASE_URL: 'https://mineru.example/api/v4///',
    MINERU_TIMEOUT_MS: '-1',
    MINERU_MODEL_VERSION: 'pipeline'
  }
  const mineru = resolveMineruConfig((key) => values[key])

  assert.equal(mineru?.apiBaseUrl, 'https://mineru.example/api/v4')
  assert.equal(mineru?.modelVersion, 'pipeline')
  assert.equal(mineru?.timeoutMs, 180_000)
})

test('a provider env file fills gaps without overriding process env', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kore-env-'))
  const file = join(dir, '.env.local')
  writeFileSync(file, ['OCR_API_KEY=from-file', 'OCR_MODEL=file-model', 'OCR_BASE_URL=https://file.example/v2'].join('\n'))

  const read = createEnvReader({
    KORE_PROVIDER_ENV_FILE: file,
    OCR_MODEL: 'process-model'
  } as NodeJS.ProcessEnv)

  assert.equal(read('OCR_API_KEY'), 'from-file')
  assert.equal(read('OCR_MODEL'), 'process-model')
})

test('OCR handler reports not_configured instead of calling a half-configured provider', async () => {
  const handler = createOcrImageHandler((key) => (key === 'OCR_API_KEY' ? 'probe' : undefined))
  const result = await handler({ buffer: Buffer.from('x'), mimeType: 'image/png', sourceName: 'p1' })

  assert.equal(result.status, 'not_configured')
  assert.match(result.message ?? '', /OCR_BASE_URL/)
})

test('OCR_ENABLED=false disables OCR even when every credential is present', async () => {
  const values: Record<string, string> = {
    OCR_ENABLED: 'false',
    OCR_API_KEY: 'probe',
    OCR_BASE_URL: 'https://ocr.example/v2',
    OCR_MODEL: 'probe-model'
  }
  const handler = createOcrImageHandler((key) => values[key])
  const result = await handler({ buffer: Buffer.from('x'), mimeType: 'image/png', sourceName: 'p1' })

  assert.equal(result.status, 'not_configured')
  assert.match(result.message ?? '', /OCR_ENABLED/)
})

test('OCR stays enabled when OCR_ENABLED is unset', async () => {
  const values: Record<string, string> = {
    OCR_API_KEY: 'probe',
    OCR_BASE_URL: 'https://ocr.example/v2',
    OCR_MODEL: 'probe-model'
  }
  const originalFetch = globalThis.fetch
  globalThis.fetch = (async () => new Response(JSON.stringify({
    choices: [{ message: { content: '识别文本' } }]
  }), { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch

  try {
    const handler = createOcrImageHandler((key) => values[key])
    const result = await handler({ buffer: Buffer.from('x'), mimeType: 'image/png', sourceName: 'p1' })

    assert.equal(result.status, 'success')
    assert.equal(result.text, '识别文本')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('OCR handler stops after the configured per-document image budget', async () => {
  const values: Record<string, string> = {
    OCR_API_KEY: 'probe',
    OCR_BASE_URL: 'https://ocr.example/v2',
    OCR_MODEL: 'probe-model',
    OCR_MAX_IMAGES_PER_DOCUMENT: '1'
  }
  const originalFetch = globalThis.fetch
  globalThis.fetch = (async () => new Response(JSON.stringify({
    choices: [{ message: { content: '识别文本' } }]
  }), { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch

  try {
    const handler = createOcrImageHandler((key) => values[key])
    const image = { buffer: Buffer.from('x'), mimeType: 'image/png', sourceName: 'p1' }

    const first = await handler(image)
    const second = await handler(image)

    assert.equal(first.status, 'success')
    assert.equal(second.status, 'limit_reached')
  } finally {
    globalThis.fetch = originalFetch
  }
})
