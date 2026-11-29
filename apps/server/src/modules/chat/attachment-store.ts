import { randomUUID } from 'node:crypto'
import { API_ERROR } from '@kore/share-type'
import type { AttachmentRecord, AttachmentUploadBody } from '@kore/share-type'
import type { RuntimeStore } from './persistence/runtime-store.js'

/** D-13 上传硬上限 50MB；共享契约语义，本期不得调大。 */
export const MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024

export type AttachmentUploadResult =
  | { ok: true; record: AttachmentRecord }
  | { ok: false; code: string; message: string }

/**
 * 附件登记表：校验与元数据快照不变。接入 RuntimeStore 后元数据落 PG
 * （storage='pg-meta-only'）；文件内容仍不落盘、不解析、不进索引管线。
 * 未接存储时为进程内存 fixture（storage='memory-fixture'），重启丢失。
 */
export class AttachmentStore {
  private readonly memory: AttachmentRecord[] = []

  constructor(
    private readonly now: () => string,
    private readonly store?: RuntimeStore,
    private readonly idFactory?: () => string
  ) {}

  private get storageLabel(): AttachmentRecord['storage'] {
    return this.store?.storage ?? 'memory-fixture'
  }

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

    const record: AttachmentRecord = {
      // 附件 id 是 PG 主键且写入为 upsert；进程内自增会在重启后覆盖旧记录。
      id: this.idFactory ? this.idFactory() : `att-${randomUUID()}`,
      name,
      sizeBytes: input.sizeBytes,
      ext: extensionOf(name),
      uploadedAt: this.now(),
      storage: this.storageLabel
    }
    this.memory.push(record)
    void this.store?.saveAttachment(record)
    return { ok: true, record }
  }

  async list(): Promise<AttachmentRecord[]> {
    return this.store === undefined ? [...this.memory] : this.store.listAttachments()
  }
}

function extensionOf(name: string): string | null {
  const dot = name.lastIndexOf('.')
  if (dot <= 0 || dot === name.length - 1) return null
  return name.slice(dot + 1).toLowerCase()
}
