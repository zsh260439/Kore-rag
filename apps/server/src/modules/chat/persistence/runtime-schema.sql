-- ============================================================================
-- kore-runtime v1 — run / 事件 / 附件元数据运行时表（C 分区持久化，2026-11-24 登记）
-- ----------------------------------------------------------------------------
-- 隔离 schema：kore。绝不写入 public（public.knowledge_chunks 既有 61 行为只读参照，
-- 不得增删改）。本脚本幂等：CREATE SCHEMA / TABLE / INDEX 均带 IF NOT EXISTS。
--
-- 诚实标注：
--   * 会话 / 消息历史不建独立表：仍由 runs 行按 conversationId 分组配对派生
--     （history-read-model.ts），与既有读模型口径一致；重启后从 kore.runs 读回。
--   * 附件只持久化元数据（名称 / 大小 / 扩展名 / 时间 / 存储标记），文件内容仍不落盘、
--     不解析、不进索引管线；storage='pg-meta-only' 如实标注。
--   * 队列等待项（QUEUE-01 chat_message_queue）本期仍为进程内内存，未建表；
--     重启后等待中的排队项不可恢复，终态 / 历史 run 不受影响。
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS kore;

CREATE TABLE IF NOT EXISTS kore.runs (
  run_id varchar(64) PRIMARY KEY,
  queue_id varchar(64) NOT NULL,
  conversation_id varchar(128) NOT NULL,
  source varchar(10) NOT NULL DEFAULT 'real',
  status varchar(10) NOT NULL DEFAULT 'run',
  snapshot jsonb NOT NULL,
  payload jsonb,
  model varchar(100),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS runs_conversation_id_idx ON kore.runs (conversation_id);

CREATE TABLE IF NOT EXISTS kore.run_events (
  id bigserial PRIMARY KEY,
  run_id varchar(64) NOT NULL REFERENCES kore.runs(run_id) ON DELETE CASCADE,
  seq integer NOT NULL,
  type varchar(30) NOT NULL,
  occurred_at timestamptz NOT NULL,
  data jsonb NOT NULL,
  UNIQUE (run_id, seq)
);

CREATE TABLE IF NOT EXISTS kore.chat_attachments (
  id varchar(64) PRIMARY KEY,
  name varchar(255) NOT NULL,
  size_bytes bigint NOT NULL,
  ext varchar(50),
  uploaded_at timestamptz NOT NULL,
  storage varchar(20) NOT NULL
);
