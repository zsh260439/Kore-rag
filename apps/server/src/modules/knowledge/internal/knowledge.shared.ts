/**
 * 负责：knowledge 模块共享的表名、路径边界与 KB 存在性校验。
 * 不负责：任何业务查询或状态派生。
 * 被谁调用：knowledge.service / documents / build / stats / search 子服务。
 */
import { statSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import type { Pool } from 'pg'
import { KnowledgeNotFoundError } from './knowledge.errors.js'

export interface KnowledgeTables {
  kb: string
  doc: string
  chunk: string
  iv: string
  revision: string
  items: string
}

export function knowledgeTables(schema: string): KnowledgeTables {
  return {
    kb: `${schema}.knowledge_bases`,
    doc: `${schema}.knowledge_documents`,
    chunk: `${schema}.knowledge_chunks`,
    iv: `${schema}.index_versions`,
    revision: `${schema}.knowledge_document_revisions`,
    items: `${schema}.index_version_items`
  }
}

/** 原文件根目录：只接受落在这里的路径，避免把任意本地文件暴露成下载。 */
export function sourceRoot(): string {
  return resolve(process.env.KORE_SOURCE_ROOT ?? 'C:/Users/123/Desktop/Kore-Rag/docs/eval/frozen')
}

/** 上传文件目录：与冻结评测集分开，避免重建脚本把用户上传的文件当评测语料清掉。 */
export function uploadRoot(): string {
  return resolve(process.env.KORE_UPLOAD_ROOT ?? 'uploads')
}

/** 把入库路径解析成本地绝对路径；越界或非文件返回 null。 */
export function resolveSourceFile(sourcePath: unknown): string | null {
  if (typeof sourcePath !== 'string') return null
  const path = resolve(sourcePath)
  const allowed = [sourceRoot(), uploadRoot()].some((root) => path === root || path.startsWith(root + sep))
  if (!allowed) return null
  try {
    return statSync(path).isFile() ? path : null
  } catch {
    return null
  }
}

export async function assertKbExists(pool: Pool, tables: KnowledgeTables, kbId: string): Promise<void> {
  const result = await pool.query(`SELECT id FROM ${tables.kb} WHERE id = $1 AND status <> 'deleted'`, [kbId])
  if (result.rows.length === 0) throw new KnowledgeNotFoundError()
}

export function extensionOf(name: string): string | null {
  const dot = name.lastIndexOf('.')
  if (dot <= 0 || dot === name.length - 1) return null
  return name.slice(dot + 1).toLowerCase()
}
