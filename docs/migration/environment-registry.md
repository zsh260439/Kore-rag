# 环境登记（Kore-Rag）

按 `07` §8。多 lane 并行已启用，每个 lane 一个 Worktree、一个分支、一套端口与 schema。

## 0. 主工作区

| 项 | 值 |
|---|---|
| 仓库路径 | `C:\Users\123\Desktop\Kore-Rag` |
| 主分支 | `main` |
| 包管理器 | pnpm 11.28.12 / Node v24.20.0 |
| 测试运行器 | Vitest（单元/合同/架构） |

## 1. Lane 登记

| Lane | Worktree | 分支 | Owner | 后端端口 | 前端端口 | PG schema |
|---|---|---|---|---|---|---|
| integration | `Kore-Rag-worktrees\integration` | `integration-lane` | Integration Owner | 3100 | 5170 | `kore` |
| knowledge | `Kore-Rag-worktrees\knowledge` | `feat/knowledge-console` | Knowledge Owner | 3111 | 5181 | `kore`（2026-12-01 起与产品库同源；`kore_knowledge` 仅归档） |
| settings | `Kore-Rag-worktrees\settings` | `feat/settings-console` | Settings Owner | 3112 | 5182 | `kore_settings` |
| trace | `Kore-Rag-worktrees\trace` | `feat/trace-console` | Trace Owner | 3113 | 5183 | `kore_trace` |
| eval | `Kore-Rag-worktrees\eval` | `feat/eval-console` | Eval Owner | 3114 | 5184 | `kore_eval_lane`（测试另用 `kore_eval_test`） |

## 2. 隔离方式

端口与 schema 都由环境变量覆盖，代码里不再硬编码：

| 变量 | 作用 | 读取点 |
|---|---|---|
| `KORE_PORT` | 后端监听端口 | `apps/server/src/bootstrap/bootstrap.ts` |
| `VITE_PORT` | 前端 dev server 端口 | `apps/client/vite.config.ts` |
| `VITE_PREVIEW_PORT` | 前端 preview 端口 | `apps/client/vite.config.ts` |
| `KORE_SCHEMA` | PG schema | `apps/server/src/modules/retrieval/pg/kore-constants.ts` |
| `KORE_PG_URL` | PG 连接串（含库名） | 各入库脚本与检索装配 |
| `KORE_SOURCE_ROOT` | 只读原文件根目录（评测语料），默认 `docs/eval/frozen` | `knowledge.service.ts` 的 `resolveSourceFile` |
| `KORE_UPLOAD_ROOT` | 上传文件落盘根目录，默认仓库根 `uploads/`（已 gitignore） | `knowledge.service.ts` 的 `uploadRoot` |

各 lane 在自己 Worktree 根目录建 `.env.local`（已被 `.gitignore` 忽略），例如 knowledge lane：

```dotenv
KORE_PORT=3111
VITE_PORT=5181
KORE_SCHEMA=kore_knowledge
```

## 3. 共享资源

| 资源 | 规则 |
|---|---|
| PostgreSQL 实例 | 共用 `localhost:5433/KoreAi`，但每个 lane 用独立 schema，禁止跨 lane 读写 |
| 产品数据集 | **只有 `kore`**。`kore_knowledge` 是早期按评测集小块切出来的快照（0 向量），只用于 lane 隔离，**不得当作产品验收依据** |
| Redis/BullMQ | 当前未使用（队列为进程内内存实现） |
| 浏览器 profile | 各 lane 用独立 CDP 端口与 profile 目录 |
| pnpm store | 共用全局 store，`node_modules` 不共享 |

## 4. 共享文件所有权

以下文件只能由 Integration Owner 在 `integration-lane` 分支修改，其他 lane 只提 change request：

- `apps/server/src/bootstrap/http.adapter.ts`
- `apps/server/src/bootstrap/bootstrap.ts`
- `apps/server/src/app.module.ts`
- `apps/server/src/modules/chat/chat.module.ts`
- `apps/share-type/src/index.ts`、`apps/share-type/src/errors.ts`
- `vitest.config.ts`、`pnpm-workspace.yaml`、`package.json`
- `docs/plan/tasks.json`、`HANDOFF.md`

## 5. 已使用端口

| 端口 | 用途 |
|---|---|
| 5433 | PostgreSQL（Docker `KoreAi-paradedb`） |
| 6379 | Redis（Docker `KoreAi-redis`） |

## 6. 已知测试约束

多个集成测试文件会直接读写同一 schema 并执行 `DELETE`。并行执行时存在偶发的计数断言竞争：

```
knowledge.console.integration.test.ts  → 断言 controller 计数 == 直连 SQL 计数
pg.real-kb.integration.test.ts         → 同一 schema 内 INSERT / DELETE
pg.retrieval.integration.test.ts       → 同一 schema 内建表与写入
```

两次查询之间若有其他测试文件写入，计数会不一致。这是既有问题，与 lane 拆分无关。

规避方式：lane 内跑全量测试时加 `--no-file-parallelism`，或只跑本 lane 相关文件。是否在代码层加隔离（例如每个测试文件用独立 schema）待用户决定。

### 6.1 索引重建的验收范围

整库重建的真实耗时（2026-12-01 实测）：冒烟集 41 篇约 **1.9 分钟**，同口径外推全量集 500 篇约 **23 分钟**。

- 日常验收只在冒烟集（40 篇）上跑重建，**不要对全量集发起整库重建**。
- 单篇调试用 `documentIds` 只重建那一篇，不要拿整库重建当调试手段。
- 全量集若确实要换版本，按「后台任务 + 进度轮询」单独排期，不要走同步 HTTP。

## 7. 反代与探针的 Host 约束

后端只接受回环 `Host`（`localhost` / `127.0.0.1` / `[::1]`），其余一律 `421`，用于阻断 DNS rebinding。

- nginx 必须 `proxy_set_header Host 127.0.0.1:3100;`（按 lane 端口替换）；透传公网域名会让全站返回 `421`。
- 容器/负载均衡健康探针不能用非回环 Host，否则探针失败。
- `KORE_HOST` 若改为 `::1`，需同步放行 IPv6 监听（`[::1]` 已在白名单内）。

## 8. 当前基线（2026-12-01 15:40）

五个 lane 的 worktree 全部指向同一提交 `3b4941e`（`main` = `integration-lane` = `feat/*`），作为并行开发的共同起点：

- `pnpm typecheck`：share-type / server / client 全部 0 错误。
- 全量测试：**117 文件 / 1043 通过 / 1 跳过**。
- 每个 worktree 都已执行 `pnpm install --frozen-lockfile`，`jszip` / `@vue-office/docx` 等新依赖均已就位。
- 产品数据集为 `kore`：2 库 / 540 文档 / 8631 片段 / 8631 条向量（1024 维）/ 过期绑定 0 / 孤儿片段 0。

### 8.1 每个 lane 只能改自己的目录

| Lane | 独占目录 |
|---|---|
| knowledge | `apps/client/src/components/console/knowledge/`、`apps/client/src/api/knowledge.ts`、`apps/client/src/api/kb-stats.ts`、`apps/server/src/modules/knowledge/`、`apps/server/tests/knowledge.*` |
| settings | `apps/client/src/components/console/settings/`、`apps/client/src/api/settings.ts`、`apps/server/src/modules/settings/`、`apps/server/tests/settings.*` |
| trace | `apps/client/src/components/console/trace/`、`apps/client/src/api/runs.ts`、`scripts/verify-trace-v4.mjs` |
| eval | `apps/client/src/components/console/eval/`、`apps/client/src/api/eval.ts`、`apps/client/src/api/eval-knowledge.ts`、`apps/server/src/modules/eval/`、`apps/server/tests/eval.*` |

### 8.2 禁止修改的文件

以下文件任何功能 lane 都不得直接改；需要变更时在回复里提出，由 Integration Owner 统一处理：

- `apps/server/src/bootstrap/http.adapter.ts`、`bootstrap.ts`、`app.module.ts`
- `apps/server/src/modules/chat/chat.module.ts`
- `apps/share-type/**`
- `apps/client/src/App.vue`、`apps/client/src/styles/theme.css`
- `vitest.config.ts`、`pnpm-workspace.yaml`、`package.json`、`pnpm-lock.yaml`
- `docs/plan/tasks.json`、`docs/plan/TASKS.md`、`HANDOFF.md`、本文件

### 8.3 跨 lane 契约缺口（不要自行补）

- 评测 Case → 链路追踪的来源条（`data-trace-eval-context`）由 trace lane 实现，eval lane 不要自己造。
- 任何 lane 发现别的模块缺东西，只在回复里报告，不要跨目录改。
