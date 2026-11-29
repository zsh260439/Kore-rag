-- ============================================================================
-- kore-settings v1 — 运行设置配置版本（2026-11-29）
-- ----------------------------------------------------------------------------
-- 全局与单库共用一张版本表：scope 为 'global' 或知识库 uuid。
-- KB 行只保存显式 override（与全局不同的键），有效值在读取时合并。
-- 隔离 schema：kore；幂等：CREATE TABLE / INDEX 均带 IF NOT EXISTS。
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS kore;

CREATE TABLE IF NOT EXISTS kore.runtime_settings_versions (
  id uuid PRIMARY KEY,
  scope varchar(64) NOT NULL,
  version integer NOT NULL,
  values jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_current boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS runtime_settings_versions_scope_version_idx
  ON kore.runtime_settings_versions (scope, version);
CREATE UNIQUE INDEX IF NOT EXISTS runtime_settings_versions_current_idx
  ON kore.runtime_settings_versions (scope) WHERE is_current;
