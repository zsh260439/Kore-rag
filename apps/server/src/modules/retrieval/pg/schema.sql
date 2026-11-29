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
  status varchar(20) NOT NULL DEFAULT 'indexed',
  deleted_at timestamptz,
  active_revision_id uuid REFERENCES kore.knowledge_document_revisions(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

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

CREATE TABLE IF NOT EXISTS kore.knowledge_chunks (
  id uuid PRIMARY KEY,
  document_id uuid NOT NULL REFERENCES kore.knowledge_documents(id),
  revision_id uuid NOT NULL REFERENCES kore.knowledge_document_revisions(id),
  index_version_id uuid NOT NULL REFERENCES kore.index_versions(id),
  knowledge_base_id uuid NOT NULL REFERENCES kore.knowledge_bases(id),
  document_name varchar(255),
  ext varchar(50),
  page integer,
  section_path text,
  content text NOT NULL,
  document_role varchar(50),
  tags jsonb NOT NULL DEFAULT '[]'::jsonb,
  bm25_score double precision,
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

-- 向量 HNSW 预留：本期 embedding 恒 NULL，部分索引不收录任何行；待真实 embedding provider 落地后启用。
CREATE INDEX IF NOT EXISTS knowledge_chunks_embedding_hnsw_idx ON kore.knowledge_chunks
  USING hnsw (embedding vector_cosine_ops) WHERE embedding IS NOT NULL;
