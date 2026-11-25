/**
 * 语料入库入口（A 分区）：当前指向原项目真实知识库迁移（scripts/migrate-original-kb.ts）。
 *
 * 用法：
 *   node node_modules/tsx/dist/cli.mjs scripts/ingest-kb.ts
 *   KORE_PG_URL=postgres://postgres:postgres@localhost:5433/KoreAi node .../ingest-kb.ts
 *
 * 口径详见 migrate-original-kb.ts：public 只读、kore 写入、幂等 + prune；
 * 有真实 embedding provider 时全量重嵌，无密钥则 embedding 恒 NULL 并诚实标注。
 */
import { fileURLToPath } from 'node:url'
import { runOriginalKbMigration } from './migrate-original-kb.js'

async function main(): Promise<void> {
  const report = await runOriginalKbMigration()
  console.log('[ingest-kb] 入库完成（原项目真实 KB 迁移）')
  console.log(`  kore 文档=${report.documents} 片段=${report.chunks}，prune 旧文档=${report.prunedDocuments}`)
  console.log(`  public 前后一致：${report.publicBefore.chunks === report.publicAfter.chunks ? '是' : '否'}`)
}

const invokedDirectly = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]

if (invokedDirectly) {
  main().catch((error) => {
    console.error('[ingest-kb] 入库失败:', error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  })
}
