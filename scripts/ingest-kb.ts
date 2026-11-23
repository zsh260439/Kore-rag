/**
 * 真实语料入库脚本（D-32 任务二）：把 docs/migration/*.md 解析切块后写入独立 schema `kore`。
 *
 * 用法：
 *   node node_modules/tsx/dist/cli.mjs scripts/ingest-kb.ts
 *   KORE_PG_URL=postgres://postgres:postgres@localhost:5433/KoreAi node .../ingest-kb.ts
 *
 * 口径：
 *   - 只读 docs/migration，不改动任何源文档；写库范围仅限 kore schema，public 既有数据不触碰。
 *   - 幂等：KB / 索引版本 / 文档 / 修订 / 片段主键均由内容确定性派生（sha1 → UUID v5 形状），
 *     重复执行 ON CONFLICT DO NOTHING / DO UPDATE，不产生重复片段。
 *   - embedding 恒 NULL：本期无真实 embedding provider，向量通道静默空返回，不编造向量。
 *   - 表形状沿用 T-15 已验证契约，检索 SQL 构造器不随本脚本改写。
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { createPgPool, pruneStaleRevisions } from '@kore/server'
import {
  DEFAULT_PG_URL,
  KORE_INDEX_VERSION_ID,
  KORE_INDEX_LABEL,
  KORE_KB_ID,
  KORE_KB_NAME,
  KORE_SCHEMA
} from '../apps/server/src/modules/retrieval/pg/kore-constants.js'

const CHUNK_MAX_CHARS = 800
const DOCS_DIR = fileURLToPath(new URL('../docs/migration', import.meta.url))
const SCHEMA_SQL = fileURLToPath(new URL('../apps/server/src/modules/retrieval/pg/schema.sql', import.meta.url))

interface Section {
  path: string
  lines: string[]
}

/** 按 # / ## / ### / #### 标题切分章节，保留标题面包屑作为 section_path。 */
function parseMarkdown(text: string): Section[] {
  const sections: Section[] = []
  const stack: string[] = []
  let current: Section = { path: '', lines: [] }

  const flush = () => {
    if (current.lines.some((line) => line.trim())) sections.push(current)
  }

  for (const raw of text.split(/\r?\n/)) {
    const heading = /^(#{1,4})\s+(.*)$/.exec(raw)
    if (heading) {
      flush()
      const level = heading[1].length
      stack.length = Math.min(stack.length, level - 1)
      stack[level - 1] = heading[2].trim()
      current = { path: stack.filter(Boolean).join(' / '), lines: [] }
    } else {
      current.lines.push(raw)
    }
  }
  flush()
  return sections
}

function splitOversized(text: string): string[] {
  const parts = text.split(/(?<=。|！|？|\n)/).filter((part) => part.trim())
  const out: string[] = []
  let buf = ''
  for (const part of parts) {
    if (buf.length + part.length <= CHUNK_MAX_CHARS) {
      buf += part
      continue
    }
    if (buf) out.push(buf.trim())
    buf = part.length <= CHUNK_MAX_CHARS ? part : part.slice(0, CHUNK_MAX_CHARS)
  }
  if (buf.trim()) out.push(buf.trim())
  return out
}

/** 章节内按段落累积到约 800 字符；超长段落按句号/换行二次切分。 */
function chunkSection(section: Section): string[] {
  const paragraphs = section.lines.map((line) => line.trim()).filter(Boolean)
  const chunks: string[] = []
  let buf = ''
  for (const para of paragraphs) {
    if (!buf) {
      buf = para
      continue
    }
    if (buf.length + 1 + para.length <= CHUNK_MAX_CHARS) {
      buf += `\n${para}`
    } else {
      chunks.push(buf)
      buf = para
    }
  }
  if (buf) chunks.push(buf)
  return chunks.flatMap((chunk) => (chunk.length <= CHUNK_MAX_CHARS ? [chunk] : splitOversized(chunk)))
}

/** sha1 派生确定性 UUID（v5 形状），保证同一内容重复入库主键一致。 */
function uuid5Like(namespace: string, name: string): string {
  const hash = createHash('sha1').update(`${namespace}::${name}`).digest('hex')
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`
}

async function main(): Promise<void> {
  const connectionString = process.env.KORE_PG_URL ?? DEFAULT_PG_URL
  const pool = createPgPool(connectionString)

  try {
    const schemaSql = readFileSync(SCHEMA_SQL, 'utf8')
    await pool.query(schemaSql)

    await pool.query(
      `INSERT INTO ${KORE_SCHEMA}.knowledge_bases (id, name, status)
       VALUES ($1, $2, 'active')
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, updated_at = now()`,
      [KORE_KB_ID, KORE_KB_NAME]
    )
    await pool.query(
      `INSERT INTO ${KORE_SCHEMA}.index_versions (id, knowledge_base_id, label)
       VALUES ($1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET label = EXCLUDED.label`,
      [KORE_INDEX_VERSION_ID, KORE_KB_ID, KORE_INDEX_LABEL]
    )

    const files = readdirSync(DOCS_DIR).filter((name) => name.endsWith('.md')).sort()
    let documentCount = 0
    let chunkCount = 0

    for (const fileName of files) {
      const filePath = join(DOCS_DIR, fileName)
      const content = readFileSync(filePath, 'utf8')
      const sourceHash = createHash('sha256').update(content).digest('hex')
      const docId = uuid5Like('doc', `${KORE_KB_ID}:${fileName}`)
      const revisionId = uuid5Like('rev', `${docId}:${sourceHash}`)
      const ext = '.md'

      const chunks = parseMarkdown(content).flatMap((section) =>
        chunkSection(section).map((text) => ({ sectionPath: section.path, text }))
      )

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        await client.query(
          `INSERT INTO ${KORE_SCHEMA}.knowledge_documents
             (id, knowledge_base_id, name, ext, status, active_revision_id, created_at, updated_at)
           VALUES ($1, $2, $3, $4, 'indexed', NULL, now(), now())
           ON CONFLICT (id) DO UPDATE SET
             name = EXCLUDED.name, ext = EXCLUDED.ext, status = 'indexed',
             deleted_at = NULL, updated_at = now()`,
          [docId, KORE_KB_ID, fileName, ext]
        )
        await client.query(
          `INSERT INTO ${KORE_SCHEMA}.knowledge_document_revisions
             (id, document_id, source_hash, chunk_count, created_at)
           VALUES ($1, $2, $3, $4, now())
           ON CONFLICT (id) DO UPDATE SET source_hash = EXCLUDED.source_hash, chunk_count = EXCLUDED.chunk_count`,
          [revisionId, docId, sourceHash, chunks.length]
        )

        for (const chunk of chunks) {
          const chunkId = uuid5Like('chunk', `${revisionId}:${chunk.sectionPath}:${chunk.text}`)
          await client.query(
            `INSERT INTO ${KORE_SCHEMA}.knowledge_chunks
               (id, document_id, revision_id, index_version_id, knowledge_base_id,
                document_name, ext, page, section_path, content, document_role, tags, embedding)
             VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, $8, $9, 'spec', $10, NULL)
             ON CONFLICT (id) DO NOTHING`,
            [
              chunkId,
              docId,
              revisionId,
              KORE_INDEX_VERSION_ID,
              KORE_KB_ID,
              fileName,
              ext,
              chunk.sectionPath || null,
              chunk.text,
              JSON.stringify(['migration-doc'])
            ]
          )
        }
        await pruneStaleRevisions(client, KORE_SCHEMA, docId, revisionId)
        await client.query(
          `UPDATE ${KORE_SCHEMA}.knowledge_documents SET active_revision_id = $2, updated_at = now() WHERE id = $1`,
          [docId, revisionId]
        )
        await client.query('COMMIT')
        documentCount += 1
        chunkCount += chunks.length
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      } finally {
        client.release()
      }
    }

    const kbRows = await pool.query(`SELECT count(*)::int AS n FROM ${KORE_SCHEMA}.knowledge_bases`)
    const docRows = await pool.query(`SELECT count(*)::int AS n FROM ${KORE_SCHEMA}.knowledge_documents`)
    const chunkRows = await pool.query(`SELECT count(*)::int AS n FROM ${KORE_SCHEMA}.knowledge_chunks`)
    const indexes = await pool.query(
      `SELECT indexname FROM pg_indexes WHERE schemaname = $1 AND indexdef ILIKE '%bm25%'`,
      [KORE_SCHEMA]
    )

    console.log('[ingest-kb] 入库完成')
    console.log(`  schema: ${KORE_SCHEMA}`)
    console.log(`  知识库数: ${kbRows.rows[0].n}`)
    console.log(`  文档数: ${docRows.rows[0].n}（本次扫描 ${documentCount} 个 .md）`)
    console.log(`  片段数: ${chunkRows.rows[0].n}（本次切块 ${chunkCount}）`)
    console.log(`  BM25 索引: ${indexes.rows.map((row) => row.indexname).join(', ') || '(未创建)'}`)
    console.log('  embedding: 恒 NULL（无真实 embedding provider，向量通道本期禁用）')
  } finally {
    await pool.end()
  }
}

const invokedDirectly = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]

if (invokedDirectly) {
  main().catch((error) => {
    console.error('[ingest-kb] 入库失败:', error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  })
}
