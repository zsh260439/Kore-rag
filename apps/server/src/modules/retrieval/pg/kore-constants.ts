/**
 * kore schema 示例库固定标识与连接默认值。
 * 入库脚本（scripts/ingest-kb.ts）与服务端真实检索装配共用同一组常量，
 * 保证默认路径命中的 KB / 索引版本与入库数据一致；可用环境变量覆盖连接串。
 */
/** 默认 kore schema；各 lane 用 KORE_SCHEMA 覆盖，避免共用同一批表。 */
export const KORE_SCHEMA = process.env.KORE_SCHEMA ?? 'kore'

/** 示例知识库「Kore 规范库」固定主键（入库幂等 upsert 锚点）。 */
export const KORE_KB_ID = '10000000-0000-4000-8000-000000000001'

/** 示例库索引版本固定主键（kore v1）。 */
export const KORE_INDEX_VERSION_ID = '20000000-0000-4000-8000-000000000001'

export const KORE_KB_NAME = 'Kore 规范库'
export const KORE_INDEX_LABEL = 'kore-v1'

/** 默认连接串；测试 / 本地开发可用 KORE_PG_URL 覆盖，代码内不硬编码密钥。 */
export const DEFAULT_PG_URL = 'postgres://postgres:postgres@localhost:5433/KoreAi'
