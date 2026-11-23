import type { ChunkRow } from '../modules/retrieval/retrieval.types.js'

/**
 * 进程内 fixture 语料（G0-N2 解除前的内存适配器）。
 * 仅用于本地装配与集成联调：分数为固定 fixture 值，不代表真实 PG/pgvector 检索结果；
 * 真实库数据由 T-15 的 PG 适配器与集成测试提供。
 */
export const FIXTURE_CORPUS: ChunkRow[] = [
  {
    chunkId: 'c1',
    documentId: 'd1',
    revisionId: 'r1',
    indexVersionId: 'idx-7',
    knowledgeBaseId: 'kb-1',
    documentName: '冷链药品储运规范.md',
    ext: 'md',
    page: null,
    section: '2.1 温度要求',
    content: '冷链药品运输温度必须保持在 2-8 摄氏度，超温需立即隔离并记录。',
    documentRole: 'spec',
    tags: ['temperature'],
    bm25Score: 0.92,
    vectorDistance: 0.55,
    deletedAt: null
  },
  {
    chunkId: 'c2',
    documentId: 'd1',
    revisionId: 'r1',
    indexVersionId: 'idx-7',
    knowledgeBaseId: 'kb-1',
    documentName: '冷链药品储运规范.md',
    ext: 'md',
    page: null,
    section: '2.2 运输时长',
    content: '运输时长超过 24 小时需复核箱内温度记录并留存。',
    documentRole: 'spec',
    tags: ['temperature', 'duration'],
    bm25Score: 0.44,
    vectorDistance: 0.3,
    deletedAt: null
  },
  {
    chunkId: 'c3',
    documentId: 'd2',
    revisionId: 'r2',
    indexVersionId: 'idx-7',
    knowledgeBaseId: 'kb-1',
    documentName: '冷藏车作业指导.md',
    ext: 'md',
    page: null,
    section: '1 预冷',
    content: '冷藏车装车前必须预冷至规定温度区间，未预冷不得装货。',
    documentRole: null,
    tags: [],
    bm25Score: 0.2,
    vectorDistance: 0.05,
    deletedAt: null
  }
]
