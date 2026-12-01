import { randomUUID } from 'node:crypto'
import type { Pool } from 'pg'

/**
 * 知识库隔离 schema：列与 `modules/retrieval/pg/schema.sql` 对齐到服务层实际读取的字段。
 * 只建 knowledge.service 会查询的列，避免测试 DDL 与真实表结构漂移。
 */
export async function createIsolatedKnowledgeSchema(pool: Pool, prefix: string): Promise<string> {
  const schema = `${prefix}_${randomUUID().replace(/-/g, '')}`
  await pool.query(`CREATE SCHEMA ${schema}`)
  await pool.query(`
    CREATE TABLE ${schema}.knowledge_bases (
      id uuid PRIMARY KEY,
      name varchar(100) NOT NULL,
      description varchar(500),
      status varchar(20) NOT NULL,
      current_index_version_id uuid,
      building_index_version_id uuid,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE ${schema}.knowledge_documents (
      id uuid PRIMARY KEY,
      knowledge_base_id uuid NOT NULL,
      name varchar(255) NOT NULL,
      ext varchar(50),
      status varchar(20) NOT NULL,
      deleted_at timestamptz,
      active_revision_id uuid,
      source_path text,
      size_bytes bigint,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE ${schema}.knowledge_document_revisions (
      id uuid PRIMARY KEY,
      document_id uuid NOT NULL,
      source_hash varchar(64),
      chunk_count integer NOT NULL DEFAULT 0,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE ${schema}.index_versions (
      id uuid PRIMARY KEY,
      knowledge_base_id uuid NOT NULL,
      label varchar(100) NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      parser varchar(100),
      chunk_strategy varchar(100),
      chunk_size integer,
      chunk_overlap integer,
      embedding_model varchar(200),
      embedding_dimensions integer,
      distance_metric varchar(50)
    );
    CREATE TABLE ${schema}.index_version_items (
      index_version_id uuid NOT NULL,
      document_id uuid NOT NULL,
      revision_id uuid NOT NULL,
      PRIMARY KEY (index_version_id, document_id)
    );
    CREATE TABLE ${schema}.knowledge_chunks (
      id uuid PRIMARY KEY,
      document_id uuid NOT NULL,
      revision_id uuid NOT NULL,
      index_version_id uuid NOT NULL,
      knowledge_base_id uuid NOT NULL,
      content text NOT NULL,
      page integer,
      primary_title varchar(255),
      section_path text,
      block_types text,
      char_count integer NOT NULL DEFAULT 0,
      token_count integer,
      content_hash varchar(64),
      source_kind varchar(50),
      document_name varchar(255),
      ext varchar(50),
      document_role varchar(50),
      tags jsonb NOT NULL DEFAULT '[]'::jsonb,
      embedding vector(1024),
      created_at timestamptz NOT NULL DEFAULT now(),
      sequence integer NOT NULL DEFAULT 0
    )
  `)
  return schema
}

export async function dropIsolatedKnowledgeSchema(pool: Pool, schema: string): Promise<void> {
  await pool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`)
}
