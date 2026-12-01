-- T-15 真实 PG/pgvector 集成测试 schema（隔离 schema：kore_rag_test）。
-- 仅用于集成测试自建自清理；不触碰 public 下既有 Demo 表。
-- 列名对齐检索 SQL 构造器（bm25-search.ts / vector-search.ts），构造器不随本迁移改写。

DROP SCHEMA IF EXISTS kore_rag_test CASCADE;
CREATE SCHEMA kore_rag_test;

CREATE TABLE kore_rag_test.knowledge_bases (
  id uuid PRIMARY KEY,
  name varchar(100) NOT NULL,
  description varchar(500),
  status varchar(20) NOT NULL DEFAULT 'active',
  current_index_version_id uuid,
  building_index_version_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE kore_rag_test.knowledge_document_revisions (
  id uuid PRIMARY KEY,
  document_id uuid NOT NULL,
  source_hash varchar(64),
  chunk_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE kore_rag_test.knowledge_documents (
  id uuid PRIMARY KEY,
  knowledge_base_id uuid NOT NULL REFERENCES kore_rag_test.knowledge_bases(id),
  name varchar(255) NOT NULL,
  ext varchar(50),
  -- 与主 schema 一致：登记时还没有 revision / chunk，默认不能自称已索引
  status varchar(20) NOT NULL DEFAULT 'processing',
  deleted_at timestamptz,
  active_revision_id uuid REFERENCES kore_rag_test.knowledge_document_revisions(id),
  source_path text,
  size_bytes bigint,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE kore_rag_test.knowledge_document_revisions
  ADD CONSTRAINT fk_revision_document
  FOREIGN KEY (document_id) REFERENCES kore_rag_test.knowledge_documents(id);

CREATE TABLE kore_rag_test.index_versions (
  id uuid PRIMARY KEY,
  knowledge_base_id uuid NOT NULL REFERENCES kore_rag_test.knowledge_bases(id),
  label varchar(100) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE kore_rag_test.index_version_items (
  index_version_id uuid NOT NULL REFERENCES kore_rag_test.index_versions(id),
  document_id uuid NOT NULL REFERENCES kore_rag_test.knowledge_documents(id),
  revision_id uuid NOT NULL REFERENCES kore_rag_test.knowledge_document_revisions(id),
  PRIMARY KEY (index_version_id, document_id)
);

CREATE TABLE kore_rag_test.knowledge_chunks (
  id uuid PRIMARY KEY,
  document_id uuid NOT NULL REFERENCES kore_rag_test.knowledge_documents(id),
  revision_id uuid NOT NULL REFERENCES kore_rag_test.knowledge_document_revisions(id),
  index_version_id uuid NOT NULL REFERENCES kore_rag_test.index_versions(id),
  knowledge_base_id uuid NOT NULL REFERENCES kore_rag_test.knowledge_bases(id),
  document_name varchar(255),
  ext varchar(50),
  page integer,
  section_path text,
  content text NOT NULL,
  sequence integer NOT NULL DEFAULT 0,
  primary_title varchar(255),
  block_types text,
  char_count integer NOT NULL DEFAULT 0,
  token_count integer,
  content_hash varchar(64),
  source_kind varchar(50),
  document_role varchar(50),
  tags jsonb NOT NULL DEFAULT '[]'::jsonb,
  bm25_score double precision,
  embedding vector(8),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX knowledge_chunks_bm25_idx ON kore_rag_test.knowledge_chunks
  USING bm25 (
    id,
    knowledge_base_id,
    document_id,
    document_name,
    content,
    section_path
  ) WITH (key_field = 'id', search_tokenizer = 'chinese_compatible');

CREATE INDEX knowledge_chunks_embedding_hnsw_idx ON kore_rag_test.knowledge_chunks
  USING hnsw (embedding vector_cosine_ops) WHERE embedding IS NOT NULL;
