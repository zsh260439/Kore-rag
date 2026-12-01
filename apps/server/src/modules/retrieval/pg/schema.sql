-- ============================================================================
-- kore v1 — 示例知识库「Kore 规范库」生产/示例 schema（D-32 任务二）
-- ----------------------------------------------------------------------------
-- 隔离 schema：kore。绝不写入 public（public.knowledge_chunks 既有 61 行为只读参照，
-- 不得增删改）。列名对齐既有检索 SQL 构造器（bm25-search.ts / vector-search.ts），
-- 构造器不随本迁移改写。
--
-- 版本：kore v1（2026-11-23 登记）。迁移清单见 docs/evidence/BACKEND-INTEGRATION.md §3。
--
-- 诚实标注：
--   * embedding 为 vector(8) 预留列；本期无真实 embedding provider，入库恒为 NULL，
--     向量通道静默空返回，不编造向量。
--   * 本脚本幂等：CREATE SCHEMA / TABLE / INDEX 均带 IF NOT EXISTS；重复执行不产生重复表。
--     行级幂等由入库脚本按内容哈希 upsert 保证（scripts/ingest-kb.ts）。
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS kore;

CREATE TABLE IF NOT EXISTS kore.knowledge_bases (
  id uuid PRIMARY KEY,
  name varchar(100) NOT NULL,
  description varchar(500),
  status varchar(20) NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 既有库补列：CREATE TABLE IF NOT EXISTS 不会修改已存在的表。
ALTER TABLE kore.knowledge_bases ADD COLUMN IF NOT EXISTS description varchar(500);

-- KB 当前生效的索引版本指针；构建成功才切换，历史 run 仍读其绑定的 manifest（02 §6.2）。
ALTER TABLE kore.knowledge_bases ADD COLUMN IF NOT EXISTS current_index_version_id uuid;

-- 构建中的目标版本：只在重建期间有值，用于让文档状态/块数逐篇更新；
-- 搜索仍读 current_index_version_id，整库切完才切过去。
ALTER TABLE kore.knowledge_bases ADD COLUMN IF NOT EXISTS building_index_version_id uuid;

CREATE TABLE IF NOT EXISTS kore.knowledge_document_revisions (
  id uuid PRIMARY KEY,
  document_id uuid NOT NULL,
  source_hash varchar(64),
  chunk_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS kore.knowledge_documents (
  id uuid PRIMARY KEY,
  knowledge_base_id uuid NOT NULL REFERENCES kore.knowledge_bases(id),
  name varchar(255) NOT NULL,
  ext varchar(50),
  -- 默认值不能是 indexed：登记时还没有 revision 与 chunk，自称已索引会与 0 块矛盾。
  status varchar(20) NOT NULL DEFAULT 'processing',
  deleted_at timestamptz,
  active_revision_id uuid REFERENCES kore.knowledge_document_revisions(id),
  source_path text,
  size_bytes bigint,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE kore.knowledge_documents ADD COLUMN IF NOT EXISTS source_path text;
ALTER TABLE kore.knowledge_documents ADD COLUMN IF NOT EXISTS size_bytes bigint;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_schema = 'kore' AND constraint_name = 'fk_revision_document'
  ) THEN
    ALTER TABLE kore.knowledge_document_revisions
      ADD CONSTRAINT fk_revision_document
      FOREIGN KEY (document_id) REFERENCES kore.knowledge_documents(id);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS kore.index_versions (
  id uuid PRIMARY KEY,
  knowledge_base_id uuid NOT NULL REFERENCES kore.knowledge_bases(id),
  label varchar(100) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 不可变 manifest：构建该版本时的解析 / 切块 / 向量参数快照。
-- 只有版本级快照能回答「这一版的 46 个块是怎么切出来的」；当前运行配置会被后续修改，
-- 不能反推历史版本。缺列时服务层整体返回 null，不拿运行配置冒充快照。
ALTER TABLE kore.index_versions ADD COLUMN IF NOT EXISTS parser varchar(100);
ALTER TABLE kore.index_versions ADD COLUMN IF NOT EXISTS chunk_strategy varchar(100);
ALTER TABLE kore.index_versions ADD COLUMN IF NOT EXISTS chunk_size integer;
ALTER TABLE kore.index_versions ADD COLUMN IF NOT EXISTS chunk_overlap integer;
ALTER TABLE kore.index_versions ADD COLUMN IF NOT EXISTS embedding_model varchar(200);
ALTER TABLE kore.index_versions ADD COLUMN IF NOT EXISTS embedding_dimensions integer;
ALTER TABLE kore.index_versions ADD COLUMN IF NOT EXISTS distance_metric varchar(50);

-- 不可变 manifest：每个 IndexVersion 固定引用每个文档当时的 revision，不被后续重建回写。
CREATE TABLE IF NOT EXISTS kore.index_version_items (
  index_version_id uuid NOT NULL REFERENCES kore.index_versions(id),
  document_id uuid NOT NULL REFERENCES kore.knowledge_documents(id),
  revision_id uuid NOT NULL REFERENCES kore.knowledge_document_revisions(id),
  PRIMARY KEY (index_version_id, document_id)
);

-- 回填：无指针的 KB 指向最近创建的版本；manifest 按该版本现有 chunks 去重推导。
UPDATE kore.knowledge_bases kb
   SET current_index_version_id = latest.id
  FROM (
    SELECT DISTINCT ON (knowledge_base_id) knowledge_base_id, id
      FROM kore.index_versions
     ORDER BY knowledge_base_id, created_at DESC, id DESC
  ) latest
 WHERE kb.id = latest.knowledge_base_id AND kb.current_index_version_id IS NULL;

CREATE TABLE IF NOT EXISTS kore.knowledge_chunks (
  id uuid PRIMARY KEY,
  document_id uuid NOT NULL REFERENCES kore.knowledge_documents(id),
  revision_id uuid NOT NULL REFERENCES kore.knowledge_document_revisions(id),
  index_version_id uuid NOT NULL REFERENCES kore.index_versions(id),
  knowledge_base_id uuid NOT NULL REFERENCES kore.knowledge_bases(id),
  document_name varchar(255),
  ext varchar(50),
  page integer,
  primary_title varchar(255),
  section_path text,
  block_types text,
  content text NOT NULL,
  char_count integer NOT NULL DEFAULT 0,
  token_count integer,
  content_hash varchar(64),
  source_kind varchar(50),
  document_role varchar(50),
  tags jsonb NOT NULL DEFAULT '[]'::jsonb,
  bm25_score double precision,
  -- 文档内分块顺序；游标分页按 (sequence, id) 稳定推进，跨页不缺不重。
  sequence integer NOT NULL DEFAULT 0,
  -- 维度对齐当前真实 embedding 模型（1024）；模型维度漂移时由 reconcileEmbeddingDimension 按配置重建。
  embedding vector(1024),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- BM25（pg_search）：中文分词 chinese_compatible，与 T-15 验证口径一致。
CREATE INDEX IF NOT EXISTS knowledge_chunks_bm25_idx ON kore.knowledge_chunks
  USING bm25 (
    id,
    knowledge_base_id,
    document_id,
    document_name,
    content,
    section_path
  ) WITH (key_field = 'id', search_tokenizer = 'chinese_compatible');

ALTER TABLE kore.knowledge_chunks ADD COLUMN IF NOT EXISTS sequence integer NOT NULL DEFAULT 0;
ALTER TABLE kore.knowledge_chunks ADD COLUMN IF NOT EXISTS primary_title varchar(255);
ALTER TABLE kore.knowledge_chunks ADD COLUMN IF NOT EXISTS block_types text;
ALTER TABLE kore.knowledge_chunks ADD COLUMN IF NOT EXISTS char_count integer NOT NULL DEFAULT 0;
ALTER TABLE kore.knowledge_chunks ADD COLUMN IF NOT EXISTS token_count integer;
ALTER TABLE kore.knowledge_chunks ADD COLUMN IF NOT EXISTS content_hash varchar(64);
ALTER TABLE kore.knowledge_chunks ADD COLUMN IF NOT EXISTS source_kind varchar(50);

-- 回填放在 knowledge_chunks 建表之后：空库首次执行时该表此前尚不存在。
INSERT INTO kore.index_version_items (index_version_id, document_id, revision_id)
SELECT DISTINCT c.index_version_id, c.document_id, c.revision_id
  FROM kore.knowledge_chunks c
ON CONFLICT DO NOTHING;

-- 向量 HNSW 预留：本期 embedding 恒 NULL，部分索引不收录任何行；待真实 embedding provider 落地后启用。
CREATE INDEX IF NOT EXISTS knowledge_chunks_embedding_hnsw_idx ON kore.knowledge_chunks
  USING hnsw (embedding vector_cosine_ops) WHERE embedding IS NOT NULL;
