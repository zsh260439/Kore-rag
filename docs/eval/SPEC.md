# Kore-Rag 评测台（KoreConsole）技术 SPEC

版本：v1.0
日期：2026-11-29
对应产品文档：`docs/eval/PRD.md`
规则正文：`docs/migration/`（本文件只写评测域实现契约）

## 1. 权威顺序

1. 用户最新明确决定。
2. `docs/eval/PRD.md` 与本文件。
3. 基准 HTML `#kc-root` 的最终 computed style / DOM / 交互。
4. `docs/migration/02` §9/§10、`03` §7/§8、`06` 指标口径。

## 2. 目录与分层

```
apps/share-type/src/
  eval.ts                    # 评测域共享契约（唯一类型来源）
apps/server/src/modules/eval/
  eval.controller.ts         # 输入边界校验 + 错误映射
  eval.service.ts            # 真实 SQL 读写与聚合
  eval.module.ts             # 装配根
  internal/
    eval-schema.sql          # kore.eval_* 建表（幂等）
    eval-seed.ts             # 与 Demo 字段对齐的种子（仅开发/演示库）
    eval-metrics.ts          # vpass 等纯函数（06 §7）
apps/client/src/
  api/eval.ts                # 前端只读/写入封装
  components/console/eval/   # 13 页 + 弹窗 + 共享子组件
```

约束：

- 共享类型只放 `apps/share-type`，前后端与测试消费同一份。
- 纯业务逻辑单文件 ≤ 400 行；超出按职责拆分。
- 单次使用逻辑就近内联，不提前抽象。
- 外部不可信数据只在 controller 边界校验一次。
- 不使用无业务处理的 `try/catch`；`getJson` 等既有边界封装除外。

## 3. 数据模型（`kore` schema）

所有表 `CREATE TABLE IF NOT EXISTS`，与既有 `kore.*` 同库同 schema，不触碰 `public`。

### 3.1 配置版本 `eval_config_versions`

| 列 | 类型 | 说明 |
|---|---|---|
| `id` | uuid PK | |
| `label` | varchar(20) | `v3` 形式，服务端生成 |
| `note` | text | 版本备注（`阈值 0.35 · 生成 1200`） |
| `params` | jsonb | `{topK, rerank, rerankTopN, threshold, rewrite, model, temperature, maxTokens, judge}` |
| `created_by` | varchar(50) | 作者缩写（`RT`） |
| `is_current` | boolean | 同表唯一当前版本（部分唯一索引） |
| `created_at` | timestamptz | |

### 3.2 索引版本 `eval_index_versions`

| 列 | 类型 | 说明 |
|---|---|---|
| `id` | uuid PK | |
| `label` | varchar(20) | `v7` |
| `embedding` | varchar(100) | `Qwen3-Embedding-0.6B` |
| `dimensions` | integer | `1024` |
| `chunk_size` | integer | `420` |
| `overlap` | integer | `60` |
| `splitter` | varchar(50) | `section` |
| `document_count` | integer | `30` |
| `chunk_count` | integer | `1284` |
| `storage_bytes` | bigint | 表脚「存储」 |
| `status` | varchar(20) | `ok` / `dirty` / `err` |
| `is_current` | boolean | 唯一当前 |
| `created_at` | timestamptz | |

> 说明：知识库模块的 `kore.index_versions` 只存 `id/kb_id/label/created_at`，不承载评测参数。评测索引版本是本表的独立快照，二者通过 `label` 与 KB 关联，避免改动已验收的知识库契约。

### 3.3 方案预设 `eval_presets`

`id`、`name`、`model`、`judge`、`temperature`、`max_tokens`、`note`、`last_used_at`、`sort_order`。

### 3.4 数据集版本 `eval_dataset_versions`

`id`、`label`(`v4`)、`name`、`case_count`、`fact_count`、`multi_count`、`refusal_count`、`source`、`gold_fact_count`、`judge_method`、`is_current`、`created_at`。

### 3.5 数据集用例 `eval_cases`

`id`、`dataset_version_id`、`question`、`kind`(`fact`/`multi`/`refusal`)、`answer`、`score`(numeric, nullable)、`passed`(boolean, nullable)、`why`、`spans` jsonb、`evidence` jsonb、`sort_order`。

### 3.6 Prompt 模板 `eval_prompt_templates` / 版本 `eval_prompt_versions`

模板：`key`(`answer`/`judge`/`analysis`)、`name`、`note`、`body`、`vars` jsonb、`current_label`、`sort_order`。
版本：`id`、`template_key`、`label`、`body`、`created_at`。

### 3.7 评测任务 `eval_tasks`

`id`(`E-1042`)、`status`(`running`/`ok`/`err`/`stop`)、`progress`(0–100)、`config_label`、`index_label`、`dataset_label`、`pass_rate`(nullable)、`p95_seconds`(nullable)、`cost_cny`(numeric)、`started_at`、`stage`、`finished_at`。

### 3.8 指标版本 `eval_metric_versions`

`id`(`v6`)、`sha`、`kind`、`case_count`、`tokens_label`、`cost_cny`、`duration_ms`、`metrics` jsonb（十一项）、`opt`、`files`、`created_at`。

### 3.9 逐题结果 `eval_case_runs`

`task_id`、`case_id`、`run_id`、`status`、`score`、`passed`、`why`、`judge_usage` jsonb。

### 3.10 活动 `eval_activity_events`

`id`、`occurred_at`、`message`、`kind`、`entity_type`、`entity_id`。

### 3.11 待办 `eval_todos`

`id`、`severity`(`warn`/`err`/`info`)、`title`、`detail`、`target_page`、`action_label`、`resolved_at`、`sort_order`。

### 3.12 成本 `eval_usage_records` / `eval_price_versions`

用量：`id`、`run_id`、`task_id`、`operation`(`generation`/`judge`/`embedding`/`rerank`)、`provider`、`model`、`input_tokens`、`output_tokens`、`cost_micros`、`occurred_at`。
单价：`id`、`operation`、`provider`、`model`、`unit_price_cny`、`unit_label`、`created_at`、`is_current`。

## 4. API 契约

统一前缀 `/api`，响应 `{ ok: true, ... }` 或 `{ ok: false, status, code, message }`。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/eval/overview` | 当前指标版本、最近 run、成本构成、这一版规模 |
| GET | `/api/eval/metric-versions` | 指标版本列表（折线点） |
| GET | `/api/eval/metric-versions/:id` | 版本详情（十一项 + 权重 + delta） |
| GET | `/api/eval/activities` | 活动列表 |
| GET | `/api/eval/todos` | 待办列表 |
| GET | `/api/eval/tasks` | 任务列表（支持 `status` 筛选） |
| POST | `/api/eval/tasks` | 新建 run（body: config/index/dataset label + preset） |
| GET | `/api/eval/tasks/:id` | run 详情（阶段耗时、绑定版本、成本） |
| POST | `/api/eval/tasks/:id/cancel` | 中断 |
| POST | `/api/eval/tasks/:id/resume` | 续跑 |
| GET | `/api/eval/report` | 当前报告（分布、分层、失分归因） |
| GET | `/api/eval/cases` | Case 列表（支持 `pass` 筛选） |
| GET | `/api/eval/cases/:id` | Case 详情（答案、spans、证据） |
| GET | `/api/eval/config` | 当前配置 + 版本列表 + 预设 |
| PUT | `/api/eval/config/draft` | 保存草稿（生成新版本） |
| POST | `/api/eval/config/rollback` | 回退到指定版本 |
| GET | `/api/eval/index-versions` | 索引版本列表 |
| POST | `/api/eval/index-versions` | 创建索引版本 |
| POST | `/api/eval/index-versions/:id/activate` | 设为当前 |
| GET | `/api/eval/prompts` | 模板列表 + 当前正文 + 变量 |
| PUT | `/api/eval/prompts/:key` | 保存新版本 |
| POST | `/api/eval/prompts/:key/rollback` | 回退 |
| GET | `/api/eval/datasets` | 数据集版本 + 当前元信息 |
| POST | `/api/eval/datasets/import` | 导入用例（写新版本） |
| GET | `/api/eval/docs` | 文档库（复用知识域真实数据） |
| GET | `/api/eval/cost` | 用量汇总 + 每日 + 按 run 归集 |
| GET | `/api/eval/prices` | 单价版本 |
| POST | `/api/eval/prices/sync` | 同步单价（生成新版本） |

## 5. 指标计算

`vpass`、层分、`case score`、`pass` 全部按 `docs/migration/06` §6–§8 在服务端计算：

- 权重：recallK .16 / ctxRecall .12 / mrr .10 / ctxPrec .10 / ndcg .08 / faith .12 / ansRel .08 / halluc .08 / p95 .08 / costPerQ .04 / fallback .04。
- `score(key)`：比率类原值；`mrr`/`ndcg` ×100；`halluc` 取 `100-value`；`p95` 用 `clamp100((14-v)/8*100)`；`costPerQ` 用 `clamp100((0.030-v)/0.018*100)`；`fallback` 用 `clamp100((1-v/10)*100)`。
- 任一必需指标为 null → `vpass = null`，UI 显示 `—` 并给出缺项原因。

## 6. 前端实现约束

- Vue SFC 固定 `<template>` → `<script>` → `<style>`；新增组件保持 `sfc-order.test.ts` 绿色。
- 只用 Tailwind `@theme` token 与已安装 shadcn-vue 组件，不引入第二套组件库。
- 评测域字体栈（`--eval-sans` / `--eval-mono`）留在模块 scoped style。
- 页面不自行计算业务指标，只格式化服务端值。
- 每个页面单一职责组件；共享子组件（状态徽标、空态、表格壳）放 `components/console/eval/shared/`。

## 7. TDD

顺序固定：先写真实断言失败的 RED，再最小实现转 GREEN，最后重构。

- 数据层：schema 幂等、聚合 SQL 正确、`vpass` 公式、null 语义。
- API 层：状态码、错误码、边界校验、写入回读。
- 前端层：导航状态、字段映射、空态、交互（新建 run / 回退 / 筛选）。
- 视觉层：computed style 断言 + CDP 截图比对。

禁止：删断言、放宽正确断言、mock 被测核心逻辑、改基线让测试变绿。

## 8. 验收命令

```
node node_modules/vitest/vitest.mjs run --reporter=dot --pool=threads
pnpm typecheck
pnpm --filter @kore/client build
node scripts/console-acceptance.mjs
```

## 9. 审查

实现完成后由子 Agent 独立审查：

1. 逐页对照 Demo 字段/按钮/位置，列出遗漏与错位。
2. 扫 `CODEGEN_RULES`：过度防御、重复校验、无意义可选链、冗余 `try/catch`、超 400 行文件。
3. 检查是否有 mock 业务数字、前端计算指标、`—` 缺失。
4. 发现问题即返工，返工后重跑 §8 全部命令。
