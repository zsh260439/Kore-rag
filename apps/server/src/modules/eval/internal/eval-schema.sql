-- ============================================================================
-- kore-eval v1 — 评测台（KoreConsole）域表，2026-11-29 登记
-- ----------------------------------------------------------------------------
-- 隔离 schema：kore。绝不写 public。幂等：CREATE SCHEMA / TABLE / INDEX 均带 IF NOT EXISTS。
-- 字段与 koreai-app.html #kc-root 13 页一一对应（docs/eval/PRD.md §3、SPEC §3）。
--
-- 诚实标注：
--   * 本域只承载评测台的配置 / 索引快照 / 数据集 / 任务 / 指标 / 成本，不复制知识库文档。
--   * 文档库页直接读 kore.knowledge_bases / knowledge_documents（知识域真实数据）。
--   * eval_index_versions 是评测侧参数快照，与知识域 kore.index_versions 通过 label 关联，
--     不改动已验收的知识库契约。
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS kore;

-- 3.1 配置版本
CREATE TABLE IF NOT EXISTS kore.eval_config_versions (
  id uuid PRIMARY KEY,
  label varchar(20) NOT NULL,
  note text NOT NULL DEFAULT '',
  params jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by varchar(50) NOT NULL DEFAULT 'api',
  is_current boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE kore.eval_config_versions ALTER COLUMN created_by SET DEFAULT 'api';
CREATE UNIQUE INDEX IF NOT EXISTS eval_config_versions_label_idx ON kore.eval_config_versions (label);
CREATE UNIQUE INDEX IF NOT EXISTS eval_config_versions_current_idx
  ON kore.eval_config_versions (is_current) WHERE is_current;

-- 3.2 索引版本（评测侧参数快照）
CREATE TABLE IF NOT EXISTS kore.eval_index_versions (
  id uuid PRIMARY KEY,
  label varchar(20) NOT NULL,
  embedding varchar(100) NOT NULL,
  dimensions integer NOT NULL,
  chunk_size integer NOT NULL,
  overlap integer NOT NULL,
  splitter varchar(50) NOT NULL,
  document_count integer NOT NULL DEFAULT 0,
  chunk_count integer NOT NULL DEFAULT 0,
  storage_bytes bigint NOT NULL DEFAULT 0,
  status varchar(20) NOT NULL DEFAULT 'ok',
  is_current boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS eval_index_versions_label_idx ON kore.eval_index_versions (label);
CREATE UNIQUE INDEX IF NOT EXISTS eval_index_versions_current_idx
  ON kore.eval_index_versions (is_current) WHERE is_current;

-- 3.3 方案预设
CREATE TABLE IF NOT EXISTS kore.eval_presets (
  id varchar(50) PRIMARY KEY,
  name varchar(100) NOT NULL,
  model varchar(100) NOT NULL,
  judge varchar(100) NOT NULL,
  temperature numeric(4, 2) NOT NULL DEFAULT 0,
  max_tokens integer NOT NULL,
  note varchar(100) NOT NULL DEFAULT '',
  last_used_at timestamptz,
  sort_order integer NOT NULL DEFAULT 0
);

-- 3.4 数据集版本
CREATE TABLE IF NOT EXISTS kore.eval_dataset_versions (
  id uuid PRIMARY KEY,
  label varchar(20) NOT NULL,
  name varchar(200) NOT NULL,
  case_count integer NOT NULL DEFAULT 0,
  fact_count integer NOT NULL DEFAULT 0,
  multi_count integer NOT NULL DEFAULT 0,
  refusal_count integer NOT NULL DEFAULT 0,
  source varchar(200) NOT NULL DEFAULT '',
  gold_fact_count integer NOT NULL DEFAULT 0,
  judge_method varchar(100) NOT NULL DEFAULT '',
  split varchar(20) NOT NULL DEFAULT 'demo',
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_current boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE kore.eval_dataset_versions ADD COLUMN IF NOT EXISTS split varchar(20) NOT NULL DEFAULT 'demo';
ALTER TABLE kore.eval_dataset_versions ADD COLUMN IF NOT EXISTS meta jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE UNIQUE INDEX IF NOT EXISTS eval_dataset_versions_label_idx ON kore.eval_dataset_versions (label);
CREATE UNIQUE INDEX IF NOT EXISTS eval_dataset_versions_current_idx
  ON kore.eval_dataset_versions (is_current) WHERE is_current;

-- 3.5 数据集用例
CREATE TABLE IF NOT EXISTS kore.eval_cases (
  id uuid PRIMARY KEY,
  dataset_version_id uuid NOT NULL REFERENCES kore.eval_dataset_versions(id) ON DELETE CASCADE,
  case_key varchar(20) NOT NULL,
  question text NOT NULL,
  kind varchar(20) NOT NULL,
  answer text NOT NULL DEFAULT '',
  score numeric(5, 2),
  passed boolean,
  why text NOT NULL DEFAULT '',
  spans jsonb NOT NULL DEFAULT '[]'::jsonb,
  evidence jsonb NOT NULL DEFAULT '[]'::jsonb,
  query_type varchar(30) NOT NULL DEFAULT '',
  difficulty varchar(10) NOT NULL DEFAULT '',
  source_format varchar(30) NOT NULL DEFAULT '',
  source_doc_id varchar(20) NOT NULL DEFAULT '',
  source_file varchar(255) NOT NULL DEFAULT '',
  reference_contexts jsonb NOT NULL DEFAULT '[]'::jsonb,
  expected_behavior varchar(20) NOT NULL DEFAULT 'answer',
  sort_order integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS eval_cases_dataset_idx ON kore.eval_cases (dataset_version_id, sort_order);

-- 升级路径：已存在的旧表不因 CREATE TABLE IF NOT EXISTS 获得新列，逐列补齐后再建唯一索引。
ALTER TABLE kore.eval_cases ADD COLUMN IF NOT EXISTS case_key varchar(20) NOT NULL DEFAULT '';
ALTER TABLE kore.eval_cases ADD COLUMN IF NOT EXISTS query_type varchar(30) NOT NULL DEFAULT '';
ALTER TABLE kore.eval_cases ADD COLUMN IF NOT EXISTS difficulty varchar(10) NOT NULL DEFAULT '';
ALTER TABLE kore.eval_cases ADD COLUMN IF NOT EXISTS source_format varchar(30) NOT NULL DEFAULT '';
ALTER TABLE kore.eval_cases ADD COLUMN IF NOT EXISTS source_doc_id varchar(20) NOT NULL DEFAULT '';
ALTER TABLE kore.eval_cases ADD COLUMN IF NOT EXISTS source_file varchar(255) NOT NULL DEFAULT '';
ALTER TABLE kore.eval_cases ADD COLUMN IF NOT EXISTS reference_contexts jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE kore.eval_cases ADD COLUMN IF NOT EXISTS expected_behavior varchar(20) NOT NULL DEFAULT 'answer';
UPDATE kore.eval_cases SET expected_behavior = 'refuse'
 WHERE kind = 'refusal' AND expected_behavior = 'answer';
CREATE INDEX IF NOT EXISTS eval_cases_query_type_idx ON kore.eval_cases (query_type);
CREATE UNIQUE INDEX IF NOT EXISTS eval_cases_key_idx ON kore.eval_cases (dataset_version_id, case_key);

-- 3.6 Prompt 模板与版本
CREATE TABLE IF NOT EXISTS kore.eval_prompt_templates (
  key varchar(50) PRIMARY KEY,
  name varchar(100) NOT NULL,
  note varchar(200) NOT NULL DEFAULT '',
  body text NOT NULL,
  vars jsonb NOT NULL DEFAULT '[]'::jsonb,
  current_label varchar(20) NOT NULL,
  sort_order integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS kore.eval_prompt_versions (
  id uuid PRIMARY KEY,
  template_key varchar(50) NOT NULL REFERENCES kore.eval_prompt_templates(key) ON DELETE CASCADE,
  label varchar(20) NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS eval_prompt_versions_label_idx
  ON kore.eval_prompt_versions (template_key, label);

-- 3.7 评测任务
CREATE TABLE IF NOT EXISTS kore.eval_tasks (
  id varchar(32) PRIMARY KEY,
  status varchar(20) NOT NULL,
  progress integer NOT NULL DEFAULT 0,
  config_label varchar(20) NOT NULL,
  index_label varchar(20) NOT NULL,
  dataset_label varchar(20) NOT NULL,
  preset_id varchar(40) NOT NULL DEFAULT '',
  pass_rate numeric(5, 2),
  p95_seconds numeric(6, 2),
  cost_cny numeric(10, 4) NOT NULL DEFAULT 0,
  started_at timestamptz NOT NULL DEFAULT now(),
  stage varchar(50) NOT NULL DEFAULT '',
  finished_at timestamptz
);
ALTER TABLE kore.eval_tasks ADD COLUMN IF NOT EXISTS preset_id varchar(40) NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS eval_tasks_started_idx ON kore.eval_tasks (started_at DESC);

-- 3.8 指标版本
CREATE TABLE IF NOT EXISTS kore.eval_metric_versions (
  id varchar(20) PRIMARY KEY,
  sha varchar(40) NOT NULL,
  kind varchar(50) NOT NULL,
  case_count integer NOT NULL,
  tokens_label varchar(20) NOT NULL,
  cost_cny numeric(10, 4) NOT NULL,
  duration_ms integer NOT NULL,
  metrics jsonb NOT NULL,
  opt text NOT NULL DEFAULT '',
  files text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS eval_metric_versions_created_idx ON kore.eval_metric_versions (created_at);

-- 3.9 逐题结果
CREATE TABLE IF NOT EXISTS kore.eval_case_runs (
  id uuid PRIMARY KEY,
  task_id varchar(32) NOT NULL REFERENCES kore.eval_tasks(id) ON DELETE CASCADE,
  case_id uuid NOT NULL REFERENCES kore.eval_cases(id) ON DELETE CASCADE,
  run_id varchar(64),
  status varchar(20) NOT NULL,
  score numeric(5, 2),
  passed boolean,
  why text NOT NULL DEFAULT '',
  judge_usage jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS eval_case_runs_task_idx ON kore.eval_case_runs (task_id);

-- 3.9.1 链路 span（Case 审查瀑布；无 trace 的 case 回落到通用 span 模板）
CREATE TABLE IF NOT EXISTS kore.eval_trace_spans (
  id bigserial PRIMARY KEY,
  case_key varchar(20) NOT NULL DEFAULT '',
  task_id varchar(32) NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  name varchar(50) NOT NULL,
  ms integer NOT NULL DEFAULT 0,
  note text NOT NULL DEFAULT '',
  input text NOT NULL DEFAULT '',
  output text NOT NULL DEFAULT '',
  tokens integer NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS eval_trace_spans_key_idx
  ON kore.eval_trace_spans (case_key, sort_order);

-- 3.10 活动
CREATE TABLE IF NOT EXISTS kore.eval_activity_events (
  id bigserial PRIMARY KEY,
  seed_key varchar(80) NOT NULL DEFAULT '',
  occurred_at timestamptz NOT NULL DEFAULT now(),
  message text NOT NULL,
  kind varchar(20) NOT NULL,
  entity_type varchar(30) NOT NULL DEFAULT '',
  entity_id varchar(64) NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS eval_activity_events_time_idx ON kore.eval_activity_events (occurred_at DESC);
ALTER TABLE kore.eval_activity_events ADD COLUMN IF NOT EXISTS seed_key varchar(80) NOT NULL DEFAULT '';
CREATE UNIQUE INDEX IF NOT EXISTS eval_activity_events_seed_idx
  ON kore.eval_activity_events (seed_key) WHERE seed_key <> '';

-- 3.11 待办
CREATE TABLE IF NOT EXISTS kore.eval_todos (
  id uuid PRIMARY KEY,
  seed_key varchar(80) NOT NULL DEFAULT '',
  severity varchar(10) NOT NULL DEFAULT 'info',
  title varchar(200) NOT NULL,
  detail text NOT NULL DEFAULT '',
  target_page varchar(30) NOT NULL DEFAULT '',
  action_label varchar(50) NOT NULL DEFAULT '',
  needs_action boolean NOT NULL DEFAULT false,
  resolved_at timestamptz,
  sort_order integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS eval_todos_open_idx ON kore.eval_todos (sort_order) WHERE resolved_at IS NULL;
ALTER TABLE kore.eval_todos ADD COLUMN IF NOT EXISTS seed_key varchar(80) NOT NULL DEFAULT '';
ALTER TABLE kore.eval_todos ADD COLUMN IF NOT EXISTS needs_action boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS eval_todos_seed_idx ON kore.eval_todos (seed_key) WHERE seed_key <> '';

-- 3.12 用量与单价
CREATE TABLE IF NOT EXISTS kore.eval_usage_records (
  id bigserial PRIMARY KEY,
  seed_key varchar(80) NOT NULL DEFAULT '',
  run_id varchar(64) NOT NULL DEFAULT '',
  task_id varchar(32) NOT NULL DEFAULT '',
  operation varchar(30) NOT NULL,
  provider varchar(100) NOT NULL DEFAULT '',
  model varchar(100) NOT NULL DEFAULT '',
  input_tokens bigint NOT NULL DEFAULT 0,
  output_tokens bigint NOT NULL DEFAULT 0,
  cost_micros bigint NOT NULL DEFAULT 0,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS eval_usage_records_time_idx ON kore.eval_usage_records (occurred_at DESC);
ALTER TABLE kore.eval_usage_records ADD COLUMN IF NOT EXISTS seed_key varchar(80) NOT NULL DEFAULT '';
CREATE UNIQUE INDEX IF NOT EXISTS eval_usage_records_seed_idx
  ON kore.eval_usage_records (seed_key) WHERE seed_key <> '';

-- 3.12.1 每日支出柱（Demo 成本页 14 根柱，与按 operation 的月度归集是两条独立口径）
CREATE TABLE IF NOT EXISTS kore.eval_cost_days (
  day date PRIMARY KEY,
  cost_cny numeric(10, 2) NOT NULL,
  complete boolean NOT NULL DEFAULT true
);

-- 3.12.2 月度汇总（Demo 页头的「评测 run」「单题均价」「较上月」「预测月末」四条口径；不在前端推算）
CREATE TABLE IF NOT EXISTS kore.eval_cost_months (
  month varchar(7) PRIMARY KEY,
  run_count integer,
  cost_per_question_cny numeric(10, 4),
  month_over_month_cny numeric(10, 2),
  forecast_cny numeric(10, 2),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE kore.eval_cost_months ADD COLUMN IF NOT EXISTS run_count integer;
ALTER TABLE kore.eval_cost_months ADD COLUMN IF NOT EXISTS cost_per_question_cny numeric(10, 4);

CREATE TABLE IF NOT EXISTS kore.eval_price_versions (
  id uuid PRIMARY KEY,
  operation varchar(30) NOT NULL,
  provider varchar(100) NOT NULL,
  model varchar(100) NOT NULL,
  unit_price_cny numeric(12, 6) NOT NULL,
  unit_label varchar(50) NOT NULL,
  month_usage_label varchar(50) NOT NULL DEFAULT '',
  month_cost_cny numeric(10, 4),
  is_current boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS eval_price_versions_current_idx
  ON kore.eval_price_versions (operation, is_current) WHERE is_current;

ALTER TABLE kore.eval_price_versions ADD COLUMN IF NOT EXISTS month_usage_label varchar(50) NOT NULL DEFAULT '';
ALTER TABLE kore.eval_price_versions ADD COLUMN IF NOT EXISTS month_cost_cny numeric(10, 4);
