/**
 * 负责：文档层的纯判定与哈希——缺源文件判定、定时同步到期判定、分块内容哈希。
 * 不负责：数据库、调度、解析。
 * 被谁调用：knowledge-document.service；测试直接引用这三个函数。
 */

import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'

import type { StructuredBlock } from './knowledge-document.parser.js'

/** 源文件被外部删掉时，fs 抛的 ENOENT。 */
export function isMissingSourceFileError(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT'
}

/** 定时同步是否到期。lastSyncAt 为 0/未设置时视为到期。 */
export function isKnowledgeSyncDue(
  lastSyncAt: number,
  intervalHours: number,
  now = Date.now()
): boolean {
  return !lastSyncAt || now - lastSyncAt >= intervalHours * 60 * 60 * 1000
}

type HashableBlock = Pick<StructuredBlock, 'blockType' | 'title' | 'pageNumber' | 'level' | 'sectionPath'>

/**
 * 分块内容哈希：正文 + 结构签名 + embedding 指纹。
 * 换 embedding 模型会改指纹，从而让所有分块失效、触发重建——这是有意为之。
 */
export function createKnowledgeChunkHash(
  content: string,
  blocks: HashableBlock[],
  embeddingFingerprint = ''
): string {
  const structure = blocks.map(({ blockType, title, pageNumber, level, sectionPath }) => ({
    blockType,
    title,
    pageNumber,
    level,
    sectionPath
  }))
  return createHash('sha256')
    .update(JSON.stringify({ content, structure, embeddingFingerprint }))
    .digest('hex')
}

/** 源文件内容哈希，用于判断"文件被改过"。 */
export async function hashFile(storagePath: string): Promise<string> {
  return createHash('sha256').update(await readFile(storagePath)).digest('hex')
}
