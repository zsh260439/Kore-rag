/**
 * 负责：知识文档处理链路的共享常量——队列名、回收站保留期与额度。
 * 不负责：任何逻辑。
 * 被谁调用：document.service / maintenance.service / rebuild.processor / cleanup.processor / knowledge.module；
 *            放这里是为了让服务与维护类都不必互相 import 就能拿到同一份队列名（否则形成 ESM 循环）。
 */

export const KNOWLEDGE_DOCUMENT_CLEANUP_QUEUE = 'knowledge-document-cleanup'
export const KNOWLEDGE_DOCUMENT_REBUILD_QUEUE = 'knowledge-document-rebuild'

/** 回收站保留 7 天；purgeAfter 与修订过期时间共用同一口径。 */
export const TRASH_RETENTION_MS = 7 * 24 * 60 * 60 * 1000
export const TRASH_QUOTA_BYTES = 5 * 1024 ** 3
