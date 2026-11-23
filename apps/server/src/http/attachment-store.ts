import { API_ERROR } from '@kore/share-type'
import type { AttachmentRecord, AttachmentUploadBody } from '@kore/share-type'

/** D-13 上传硬上限 50MB；共享契约语义，本期不得调大。 */
export const MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024

export type AttachmentUploadResult =
  | { ok: true; record: AttachmentRecord }
  | { ok: false; code: string; message: string }

/**
 * 附件登记表：本期仅进程内内存 fixture 登记元数据，不落盘、不解析内容，重启丢失。
 * 文件存储 / 解析 / 索引管线待真实 storage 与 embedding provider 落地后接入。
 */
export class AttachmentStore {
  private readonly records: AttachmentRecord[] = []
  private sequence = 0

  constructor(private readonly now: () => string) {}

  upload(input: AttachmentUploadBody): AttachmentUploadResult {
    const name = typeof input.name === 'string' ? input.name.trim() : ''
    if (!name) {
      return { ok: false, code: API_ERROR.invalidInput, message: '附件名称不能为空' }
    }
    if (typeof input.sizeBytes !== 'number' || !Number.isFinite(input.sizeBytes) || input.sizeBytes < 0) {
      return { ok: false, code: API_ERROR.invalidInput, message: '附件大小不合法' }
    }
    if (input.sizeBytes > MAX_ATTACHMENT_BYTES) {
      return { ok: false, code: API_ERROR.invalidInput, message: '附件大小超过 50MB 上限' }
    }

    this.sequence += 1
    const record: AttachmentRecord = {
      id: `att-${this.sequence}`,
      name,
      sizeBytes: input.sizeBytes,
      ext: extensionOf(name),
      uploadedAt: this.now(),
      storage: 'memory-fixture'
    }
    this.records.push(record)
    return { ok: true, record }
  }

  list(): AttachmentRecord[] {
    return [...this.records]
  }
}

function extensionOf(name: string): string | null {
  const dot = name.lastIndexOf('.')
  if (dot <= 0 || dot === name.length - 1) return null
  return name.slice(dot + 1).toLowerCase()
}
