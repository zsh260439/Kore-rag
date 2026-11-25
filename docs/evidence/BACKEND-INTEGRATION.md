# BACKEND-INTEGRATION — 后端对接接口说明（T-13 / T-15 / T-12 / D-32）

> 适用范围：`apps/server`（含 `apps/share-type` 契约）。本文只描述当前代码真实落地的行为；未接入的能力按 `06 §1.3` 标 `null` / `—`，不编造检索数字、排名或耗时。
> 冻结边界（D-25 / D-30 后仍生效）：KB-only 固定 RAG；`attempts` 恒为 1；无 recovery 策略、无 Agentic 动态工具、无二次检索；Web/mixed 路由与 Agentic lane 仍冻结，仅保留契约字段。
> D-32 批次：服务端模块自治布局重构 + 真实 markdown 语料入库（schema `kore`）+ 默认聊天路径切真实 BM25 检索；fixture 仅作显式回退。

## 1. 服务启动与端口

- 预留端口：**3101**（`environment-registry.md` 的 rag-backend lane），常量 `DEFAULT_PORT`（`apps/server/src/bootstrap/bootstrap.ts`）。
- 启动入口：`startServer(port = 3101)`，内部 `createChatModule()` 装配默认模块（real 真实路径）→ `createHttpServer(controller)` → `server.listen(port)`。根装配 `createAppModule()`（`src/app.module.ts`）整合各业务模块；`bootstrap/` 仅做入口监听装配。
- 当前仓库未提供独立的 server 启动脚本（`apps/server/package.json` 无 `start` 命令）；本地联调由测试、入库脚本或后续入口调用 `startServer`。
- 运行时：内置 `node:http` 适配器；控制器不感知传输协议，后续接 Nest 平台只替换适配器层（`bootstrap/http.adapter.ts`），控制器/模块边界不变。未安装 Nest/Express/Fastify 运行时依赖，也未引入 Nest DI。

## 2. 适配器落地状态（如实标注，不含糊）

### 2.1 D-32 模块自治布局

`apps/server/src/modules/` 下按业务功能模块自治，每个模块固定三件套 `*.controller.ts` / `*.service.ts` / `*.module.ts`；私有依赖收进模块内部子文件夹：

| 模块 | 目录 | 边界说明 |
| --- | --- | --- |
| runs | `modules/runs/` | 执行器 `rag-run-executor.ts`、公开契约 `run-tracker.ts` / `run-event-writer.ts`；私有 `internal/`：`run-payload.ts`、`process-narrative.ts` |
| retrieval | `modules/retrieval/` | 检索编排服务与算法；PG 适配器 `pg/`，内存 fixture 适配器 `fixture/` |
| chat | `modules/chat/` | HTTP 控制器、队列、附件登记、历史读模型、chat 服务 |
| query | `modules/query/` | 固定计划与确定性口语改写门面 |
| llm | `modules/llm/`（S2 分区） | 生成器 / embedding 端口；本分区只按既有路径与名字 import，不读改内部 |
| agent | `modules/agent/` | 冻结边界占位（T-16）：不实现 planner / recovery / 动态工具 |

跨模块共享仅留 `src/common/`；旧 `src/http/`、`src/pg/` 顶层目录已下沉，不再残留。

### 2.2 装配适配器对照

| 层 | 默认 HTTP 路径（real）实际使用的适配器 | fixture 回退（显式 `?source=fixture`） |
| --- | --- | --- |
| 检索端口 `RetrievalPort` | **真实 PG**：`PgRetrievalPort`，schema `kore`，BM25（pg_search `chinese_compatible`）通道打示例 KB；`embed` 恒返回 `null`，向量通道静默空返回 | 内存 `createFixtureRetrievalPort(FIXTURE_CORPUS)`，3 行固定语料（`fixture/fixture-corpus.ts`） |
| 答案生成 `AnswerGenerator` | **`llm.defaultGenerator`**（C 分区接线，2026-11-24）：provider 已配置为真实 LLM；未配置时诚实降级抽取式 `ExtractiveGenerator`（`model='extractive-evidence'`，不调外部 LLM）。详见 §9.3 与 `REAL-LLM.md` | 内存 `createFixtureGenerator()`，模型标记 `fixture-llm`，usage / ttft / genMs 为脚本值 |
| run 登记 / 事件 | **PG 持久化**（C 分区，2026-11-24）：`RunTracker` 存活项留进程 Map（AbortController / settled promise / live 缓冲），run 行 / 事件 / 终态 payload 经 `RuntimeStore` 落 `kore.runs` / `kore.run_events`；重启后历史从存储读回。fixture / 无 DB 回退内存实现 | 内存 `MemoryRuntimeStore`（fixture 路径强制） |
| 会话 / 消息历史 | **PG runs 派生只读视图**：由 `kore.runs` 行按 `conversationId` 分组配对生成（`history-read-model.ts`，输入投影为 `RunView`）；仍无独立会话/消息表，重启后历史从 runs 读回 | 同左（内存派生） |
| 附件登记 | **PG 元数据**：`AttachmentStore` 经 `RuntimeStore` 写 `kore.chat_attachments`；只登记元数据，不落盘、不解析内容；real 路径 `storage='pg-meta-only'` | 内存 `MemoryRuntimeStore`，`storage='memory-fixture'` |

fixture 诚实标注：

- fixture 语料的 `bm25Score` / `vectorDistance` 是固定 fixture 值，**不代表**真实 PG/pgvector 的 rank 或距离；排序由融合层按位置计算。
- fixture 生成器：`model = 'fixture-llm'`；`usage.input = 120`，`output` 按输出片段脚本累加，`total` 为脚本求和；`ttftMs = 12`、`genMs = 48`、`chunks` 按片段数计；这些不是真实 provider 计量。
- 无真实来源的字段保持 `null`：如 `QueryTrace.analysis = null`、`RunPayload.agentic = null`；空召回保留真实 0，不补造命中数。

## 3. 真实 PG 连接与 schema（T-15 / D-32）

### 3.1 连接事实

- 容器：`KoreAi-paradedb`，PostgreSQL 18.4。
- 连接串默认：`postgres://postgres:postgres@localhost:5433/KoreAi`；可用环境变量 `KORE_PG_URL` 覆盖。
- 已装扩展：`vector 0.8.2`、`pg_search 0.24.1`（BM25）、`postgis 3.6.4`。
- 驱动：`pg ^8.23.1`，类型 `@types/pg ^8.23.1`；连接池工厂 `createPgPool(connectionString)`，`max = 4`，连接串由环境/配置注入，代码内不硬编码密钥。
- 主机无 `psql`；核查经 `docker exec KoreAi-paradedb psql -U postgres -d KoreAi -c "..."` 或 Node `pg` 直连。

### 3.2 schema 版本与迁移清单

本期共两份隔离 schema，**写库范围仅限各自 schema，`public` 既有数据不增删改**（实测 `public.knowledge_chunks` 基线 61 行保持不变）。

**kore v1（生产 / 示例 KB，`modules/retrieval/pg/schema.sql`）**

- 版本登记：`kore v1`（2026-11-23，D-32）。脚本幂等：`CREATE SCHEMA / TABLE / INDEX` 均带 `IF NOT EXISTS`；行级幂等由入库脚本按内容哈希 upsert 保证。
- 固定标识：知识库 `10000000-0000-4000-8000-000000000001`（名称「Kore 规范库」）；索引版本 `20000000-0000-4000-8000-000000000001`（label `kore-v1`）。
- 表（列名对齐既有检索 SQL 构造器，构造器不随本迁移改写）：
  - `knowledge_bases(id, name, status, created_at, updated_at)`
  - `knowledge_document_revisions(id, document_id, source_hash, chunk_count, created_at)`
  - `knowledge_documents(id, knowledge_base_id, name, ext, status, deleted_at, active_revision_id, created_at, updated_at)`
  - `index_versions(id, knowledge_base_id, label, created_at)`
  - `knowledge_chunks(id, document_id, revision_id, index_version_id, knowledge_base_id, document_name, ext, page, section_path, content, document_role, tags jsonb, bm25_score, embedding vector(8), created_at)`
- 索引：
  - BM25：`knowledge_chunks_bm25_idx`，`USING bm25 (id, knowledge_base_id, document_id, document_name, content, section_path)`，`key_field='id'`，`search_tokenizer='chinese_compatible'`。
  - 向量：`knowledge_chunks_embedding_hnsw_idx`，`USING hnsw (embedding vector_cosine_ops) WHERE embedding IS NOT NULL`（预留；本期 `embedding` 恒 NULL，索引不收录行）。
- 诚实标注：`embedding vector(8)` 为预留列，本期无真实 embedding provider，入库恒 NULL，向量通道静默空返回，不编造向量。

**kore_rag_test（集成测试隔离 schema，`modules/retrieval/pg/test-schema.sql`）**

- 脚本开头 `DROP SCHEMA IF EXISTS kore_rag_test CASCADE`，测试自建自清理；`afterAll` 再次 `DROP SCHEMA ... CASCADE`。表形状与 `kore v1` 一致，专供 T-15 检索端口 scope/active/manifest 过滤验证。

### 3.3 PG 适配器行为

- SQL 文本与参数完全复用既有构造器：`buildBm25Sql(query)`（`bm25-search.ts`）、`buildVectorSql(query, embedding)`（`vector-search.ts`）；适配器只负责连接、`search_path` 隔离（`SET search_path TO <schema>, public`）与行映射，不新增检索规则、不做第二轮检索。
- 向量通道：`embed(query)` 返回 `null` 时静默空返回；返回向量后走 `buildVectorSql`。默认真实路径 `embed` 恒为 `() => null`（同步签名；S2 的 async embedding 端口未在此接线）。
- 检索过滤：KB、document、indexVersion 三处 scope 同时命中；仅返回未删除、活跃文档当前修订、manifest 包含的片段（与构造器既有规则一致）。
- 查询塑形（`common/query-text.ts` 的 `shapeQueryText`）：进 BM25 前抽取 CJK 词组与字母/数字 token，剥离最小清单内的疑问/停用虚词（多少/什么/怎么/如何/哪些/请/一下/吗/呢/的/了 等）；只做词法清理，无同义词扩展、无第二轮检索、不改写既有 `buildBm25Sql`/`buildVectorSql` 构造器。fixture 端口匹配不读 query 文本，回退语义不受塑形影响。
- 已知口径（T-15 记录）：BM25 长查询 conjunction 缺词会空匹配；入库文案保持原文，不做同义词扩展。

### 3.4 示例 KB 入库（`scripts/ingest-kb.ts`）

- 用法：`node node_modules/tsx/dist/cli.mjs scripts/ingest-kb.ts`；连接串可用 `KORE_PG_URL` 覆盖。
- 数据源：`docs/migration/*.md`（只读，不改动源文档）；按 `# / ## / ### / ####` 标题切章节，章节内按段落累积约 800 字符切块，超长段落按句号/换行二次切分。
- 写入 `kore` schema：KB / 索引版本 / 文档 / 修订 / 片段；`document_name` 落真实文件名；`document_role='spec'`，`tags=['migration-doc']`，`page=null`，`embedding=NULL`。
- 幂等：主键由 `sha1(namespace:name)` 派生 UUID（v5 形状），重复执行 `ON CONFLICT DO NOTHING / DO UPDATE`，不产生重复片段。内容哈希 `source_hash` 为 sha256；文件内容变更后产生新修订，当前修订片段插入后，`pruneStaleRevisions`（`pg/prune-revisions.ts`）在同一事务内清理该文档非活跃修订的旧片段与旧修订行（外键顺序：先删 chunks 再删 revisions，最后回写 `active_revision_id`）；仅作用于 `kore` schema，`public` 不碰。脚本被 import 时不自动执行入库（直接调用入口才跑 `main()`）。
- 实测（2026-11-24，本地 PG 18.4）：知识库 **1**、文档 **14**、片段 **334**（全部属活跃修订，非活跃残留 **0**，修订 **14**）；BM25 索引 `knowledge_chunks_bm25_idx`；连续复跑片段数保持 **334**（幂等成立）。

## 4. HTTP 端点

所有请求/响应体除流接口外均为 `application/json`；请求体上限 1 MiB，非法 JSON 返回 400。

### 4.1 发送消息（受理 / 排队）

`POST /api/conversations/:conversationId/messages?source=real|fixture`

- 可选查询参数 `source`：`real`（缺省，真实 PG + 抽取式生成器）/ `fixture`（内存语料 + fixture 生成器，`model='fixture-llm'`）；缺省或非法值按装配默认来源处理。
- 可选请求头：`Idempotency-Key: <uuid>`（当前解析并透传，尚未做幂等去重）。
- 请求体 `SendMessageBody`：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `clientMessageId` | string | 是 | 缺失 → 400 `INVALID_INPUT` |
| `query` | string | 是 | 空白 → 400 `INVALID_INPUT`；入库前 `trim()` |
| `mode` | `'rag' \| 'agentic'` | 否 | 默认 `'rag'` |
| `think` | boolean | 否 | 默认 `false` |
| `web` | boolean | 否 | 默认 `false`；Web 通道冻结，字段保留 |
| `rewrite` | boolean | 否 | 默认 `false` |
| `kbIds` | string[] | 否 | 缺省：real 路径落示例 KB 固定 ID；fixture 路径落 `kb-1` |
| `documentIds` | string[] | 否 | 默认 `[]` |
| `attachments` | `{ id: string; name: string; sizeBytes: number }[]` | 否 | 默认 `[]` |
| `clientConfigVersion` | number | — | 客户端配置版本号（服务端快照另以服务端 `configVersion` 为准） |

响应：

- **201** 已受理并派发：`{ ok: true, snapshot: RunSnapshot }`
- **202** 同一会话存在活跃 run，进入等待队列：`QueueSnapshot`
  - `{ queueId, conversationId, runId, status: 'wait' | 'run', position, mode, think, processKind, enqueuedAt }`
  - `processKind` 由 `mode/think` 唯一决定：`agentic → reasoning`；`rag + think → template`；`rag + !think → dots`。
- **400** 校验失败：`{ ok: false, status: 400, code, message }`
  - `INVALID_INPUT`：缺 `clientMessageId` / `query` 空白 / 请求体非法 JSON。
  - `INVALID_RUN_OPTIONS`：`mode=agentic` 且 `think=false`（不静默改成 true；该 run 不登记）。
- **500** 队列派发失败：`{ ok: false, status: 500, code: 'PROVIDER_ERROR', message }`。

`RunSnapshot` 字段：`runId, conversationId, clientMessageId, mode, think, web, rewrite, kbIds, documentIds, query, attachments, configVersion, indexVersions, promptVersion, narrativeVersion`。`narrativeVersion`：仅 `mode=rag && think=true` 时为 `narrative-v1`，否则 `null`。

### 4.2 订阅事件流（NDJSON）

`POST /api/chat/stream`

- 请求体：`{ runId: string }`。
- 响应 **200**：`Content-Type: application/x-ndjson`，每行一个 `RunEvent`。存活 run：先 `listEvents` 回放内存缓冲，再 `subscribe` 逐条推送后续 live 事件，终态到达后结束响应、自动解绑；历史 / 未知 run 回退控制器一次性回放已持久化事件。底层订阅契约见 §9.2。
- **400** `INVALID_INPUT`：缺少 `runId`。
- **404** `RUN_NOT_FOUND`：`runId` 未登记。

事件信封 `RunEvent`：

```json
{ "v": 1, "runId": "...", "seq": 1, "type": "run.accepted", "occurredAt": "ISO-8601", "data": { } }
```

- `seq` 从 1 单调递增；`occurredAt` 为 ISO 时间串。
- 事件类型：`run.accepted`、`stage.started`、`stage.completed`、`route.decided`、`process.narrative`、`retrieval.completed`、`evidence.completed`、`citations.ready`、`answer.delta`、`heartbeat`、`stream.metrics`、`run.completed`、`run.failed`、`run.cancelled`。
- 序列约定：首事件 `run.accepted`（固化 mode/think/config/index/prompt）；过程/检索/证据/引用/增量事件按真实执行穿插；**末事件必须是终态**，三选一互斥：`run.completed` / `run.failed` / `run.cancelled`。终态之后再写事件会被写入器拒绝。
- `answer.delta` 是唯一最终回答正文流；思考文本通道与答案分开（Agentic 思考文本当前冻结，不产生假 reasoning）。

### 4.3 取消 run

`POST /api/runs/:runId/cancel`

- 请求体：`{ reason?: string }`；`reason` 仅记录，不改变停止语义。
- **200**：`{ ok: true, runId, cancelled: true }`。
- **404** `RUN_NOT_FOUND`：`runId` 未登记。
- 语义：对活跃 run 的 `AbortController` 触发 abort；终态由执行器落定，不在这里直接改终态。取消后 tracker 状态为 `stopped`，末事件为 `run.cancelled`；已持久化事件保留。

### 4.4 查询 run 状态与 payload

`GET /api/runs/:runId`

- **200**：`{ ok: true, status: RunStatus, payload: RunPayload | null }`
  - `RunStatus`：`'run' | 'ok' | 'err' | 'stopped'`。
  - 运行中 `payload` 为 `null`；终态后返回完整 `RunPayload`（`mode/think/processKind/narrativeVersion/trace/query/retrieval/generation/stages/hits/citations/citationErrors/agentic/error`）。RAG 下 `agentic` 恒为 `null`。
- **404** `RUN_NOT_FOUND`：`runId` 未登记。

`Citation` 字段（`share-type/trace.ts`）：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `n` | number | 引用编号，与命中表 kept 序号一一对应 |
| `chunkId` / `documentId` / `revisionId` / `indexVersionId` | string | 命中片段与版本定位 |
| `page` | number \| null | 页码；无来源为 null |
| `section` | string \| null | 章节路径；无来源为 null |
| `text` | string | 片段正文 |
| `documentName` | string \| null（可选） | 命中片段所属真实文档名；无真实文档名来源时为 null，不编造。真实路径取 SQL `d.name`；fixture 路径按语料真值，缺名为 null |
| `score` | number \| null（可选） | 检索分数；真实路径取 BM25 分数（`pg_search` rank），无分数来源时为 null，不编造 |

### 4.5 会话列表

`GET /api/conversations`

- **200**：`{ ok: true, conversations: ConversationSummary[] }`，按 `updatedAt` 倒序。
- `ConversationSummary` 字段：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `conversationId` | string | 会话标识 |
| `title` | string | 由首条用户 query 截断（≤40 字符）；无持久化标题来源，不补造 |
| `mode` | `'rag' \| 'agentic'` | 组内首条 run 的模式 |
| `think` | boolean | 组内首条 run 的深度思考开关 |
| `processKind` | `'dots' \| 'template' \| 'reasoning'` | 由 mode/think 唯一决定 |
| `lastStatus` | `RunStatus` | 组内最后一条 run 状态 |
| `runCount` | number | 组内 run 数 |
| `messageCount` | number | `runCount × 2`（每条 run 派生 user + assistant 一条） |
| `startedAt` | string \| null | 首条 run 首事件时间；无事件为 null |
| `updatedAt` | string \| null | 末条 run 首事件时间；无事件为 null |

- 诚实标注：列表由 `kore.runs` 行分组派生，无独立会话表；重启后从持久化 runs 读回。

### 4.6 会话消息历史

`GET /api/conversations/:conversationId/messages`

- **200**：`{ ok: true, messages: ConversationMessage[] }`，按 run 时间升序，每条 run 先 user 后 assistant。
- **404** `NOT_FOUND`：该会话在登记表中无任何 run。
- `ConversationMessage` 字段：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | string | `${runId}-u` / `${runId}-a` |
| `role` | `'user' \| 'assistant'` | 消息角色 |
| `conversationId` | string | 会话标识 |
| `runId` | string | 关联 run 标识 |
| `clientMessageId` | string | 受理时客户端消息标识 |
| `mode` / `think` / `processKind` | — | 与 run 快照一致 |
| `text` | string | user 为 query；assistant 为终态 `trace.ans`，运行中尚无答案时为空串 |
| `status` | `RunStatus` | 关联 run 状态 |
| `narrativeVersion` | string \| null | 与 run 快照一致 |
| `createdAt` | string \| null | run 首事件时间；无事件为 null |
| `error` | `PublicError \| null` | 终态错误；无错误为 null |

- 诚实标注：历史为 runs 持久化行的派生视图，无独立消息表；assistant 文本取自已落定 payload，未落定 run 不补造答案。

### 4.7 run 列表（链路追踪索引）

`GET /api/runs`

- **200**：`{ ok: true, runs: RunSummary[] }`，按 `startedAt` 升序。
- `RunSummary` 字段：`runId, conversationId, mode, think, processKind, status, query, narrativeVersion, startedAt, model`。
  - `model` 取终态 payload 的 `trace.model`；运行中或无模型标记为 null。
- 明细（trace / hits / citations / stages）仍走 `GET /api/runs/:runId`；本端点只做追踪面板索引。

### 4.8 附件上传（元数据登记）

`POST /api/chat/attachments`

- 请求体 `AttachmentUploadBody`：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `name` | 是 | 空白 → 400 `INVALID_INPUT` |
| `sizeBytes` | 是 | 非有限数 / 负数 → 400 `INVALID_INPUT`；超过 **50MB**（`MAX_ATTACHMENT_BYTES = 50 × 1024 × 1024`，D-13 硬上限，不可调大）→ 400 `INVALID_INPUT` |

- **201**：`{ ok: true, attachment: AttachmentRecord }`。
  - `AttachmentRecord`：`id, name, sizeBytes, ext, uploadedAt, storage`；`ext` 由文件名扩展名小写提取，无扩展名或尾点为 null；real 路径 `storage='pg-meta-only'`，fixture 路径 `storage='memory-fixture'`。
- **400** `INVALID_INPUT`：名称空白 / 大小不合法 / 超上限；非法 JSON 同样 400。
- 诚实标注：本期只登记元数据（real 路径落 `kore.chat_attachments`），**文件内容不落盘、不解析、不进入索引管线**；无真实文件存储与 embedding provider，附件不参与检索。`GET/DELETE /chat/attachments/:id` 契约端点本期未装配。

### 4.9 路由兜底

- 未匹配方法/路径：**404** `{ ok: false, status: 404, code: 'NOT_FOUND', message: '路由不存在' }`。

## 5. 错误码清单（share-type `API_ERROR`）

| 错误码 | 当前 HTTP 装配是否实际发出 | 触发场景 |
| --- | --- | --- |
| `INVALID_RUN_OPTIONS` | 是（400） | agentic + think=false |
| `INVALID_INPUT` | 是（400） | 缺字段 / 空白 query / 非法 JSON / 缺 runId |
| `RUN_NOT_FOUND` | 是（404） | 流订阅、取消、查询未知 run |
| `NOT_FOUND` | 是（404） | 未知路由；未知会话的消息历史 |
| `PROVIDER_ERROR` | 是（500） | 队列派发失败等内部错误 |
| `PLAN_UNSUPPORTED_ROUTE` | 否（保留契约） | Web/mixed 路由冻结，未经 HTTP 抛出 |
| `EVIDENCE_INSUFFICIENT` | 否（保留契约） | 证据门禁内部使用 |
| `PROVIDER_TIMEOUT` | 否（保留契约） | 真实 provider 未接入 |
| `EMPTY_MODEL_RESPONSE` | 否（保留契约） | 真实 provider 未接入 |
| `CANCELLED` | 否（保留契约） | 取消终态经事件 `run.cancelled` 表达 |

## 6. 冻结与未落地事项（对接前须知）

- **KB-only**：检索只走知识库通道；`web` 字段在快照中保留但无 Web 通道接线；D-25 Web/mixed 路由冻结。
- **Agentic lane 冻结**：`mode=agentic` 仅校验 `think=true` 的契约；无真实计划修订、工具调用、自检与 reasoning 轨迹；`RunPayload.agentic` 恒 `null`。`modules/agent/` 仅边界占位。
- **单 attempt**：检索 `attempts` 恒为 1；无 recovery 策略、无二次检索、无动态工具。
- **持久化范围（C 批次更新）**：run 行 / 事件 / 终态 payload / 附件元数据已落 `kore` runtime 表，重启可回读；仍未落库的是：队列等待项（进程内存）、独立会话/消息表、附件文件内容、独立 trace 明细。刷新恢复以 DB 行 + event seq 为准。
- **真实 embedding（A 批次更新）**：向量通道已接真实 embedding（指纹 `Qwen/Qwen3-Embedding-0.6B`，维度 1024，主机 `api.siliconflow.cn`，密钥脱敏不入库）；示例 KB 30/30 片段向量就绪，`embedding` 列已重建为 `vector(1024)`。无 provider 时 embedding 端口返回 null，向量通道静默空返回。
- **生成器选择（B/C 批次更新）**：real 路径装配 `llm.defaultGenerator`：provider 已配置 → 真实 LLM 生成；未配置 → 诚实降级抽取式 `ExtractiveGenerator`（`model='extractive-evidence'`，片段拼装，`usage` 为 `null/unknown`，不代表已调大模型）。
- **索引 / KB / 文档管理端点（C 批次部分装配）**：KB CRUD、文档列表/上传、统计聚合、索引版本触发端点已上线（见 §9.5）；仍阻塞的部分：复杂格式解析管线（DOCX/PDF）、附件落盘进索引、按 `documentIds` 过滤切块、新建 IndexVersion manifest。端口未就绪时返回 501 `INDEX_BUILD_PENDING`，不提供“索引成功”伪占位。
- **其余管理 API**：02 契约中保留的 queue 编辑、消息重新生成 / 反馈、Provider、Prompt、数据集、评测、成本 API 不在本次交付范围；附件 `GET/DELETE`、run `download/replay` 亦未装配。

## 7. 验证记录

### 7.1 D-32 批次实测（2026-11-23，本地 PG 18.4 / KoreAi-paradedb）

- 入库：`scripts/ingest-kb.ts` 首跑 1 库 / 14 文档 / 334 片段；复跑片段数保持 334（幂等）；BM25 索引 `knowledge_chunks_bm25_idx`；`public.knowledge_chunks` 保持 61 行未变。
- 真实检索（real，示例 KB，query「模块 自治 布局 边界」）：`candidateCount=24`、`recalled=24`、`kept=4`、`cites=4`；`model='extractive-evidence'`；4 条 citation 均带真实 `documentName`，`score` 为真实 BM25 分数（35.86 / 13.85 / 11.02 / 9.40）。
- 端口级只读探测（query「迁移 规范 契约」，limit 10）：BM25 命中 10 条，命中片段 `documentName` 非空。
- 测试：`apps/server` 15 文件 / **124** 用例通过（含新增 `pg.real-kb.integration.test.ts` 3 用例、`architecture.module-layout.test.ts` 5 用例）；`tests/e2e` 2 文件 / **12** 用例通过（显式 fixture 来源，`model='fixture-llm'` 旧语义固定）。PG 不可达时真实库集成测试自动跳过。
- 类型检查：`@kore/share-type`、`@kore/server` 本轮 `tsc --noEmit` 退出 0。

### 7.3 返修批次实测（2026-11-24，本地 PG 18.4 / KoreAi-paradedb）

- 缺陷1 查询塑形：自然问句「上传上限是多少」经 `shapeQueryText` 剥离虚词后塑形为「上传上限」再进 BM25；真实路径 `gate=pass`、`status=ok`、`reasonCodes=[]`，`candidateCount=6`、`recalled=6`、`kept=3`、`cites=3`、证据 3 条 / 文档 3 个，`retrievalAttempts=1`，`model='extractive-evidence'`。3 条真实引用（`documentName` / 真实 BM25 score）：`04-实施路线与人工审查.md` 10.08、`07-外部多Agent开发与Git-Worktree规范.md` 9.35、`PRD.md` 7.46。
- 缺陷2 旧修订残留：返修前基线 chunks 393（活跃 334 / 非活跃残留 59，revisions 15）；入库脚本接入 `pruneStaleRevisions` 后复跑收敛为 chunks **334**（活跃 334 / 残留 **0**，revisions **14**），再复跑一次仍 334（幂等成立）；`public.knowledge_chunks` 未触碰。
- 测试：`apps/server` 16 文件 / **130** 用例通过（含新增 `query-text.test.ts` 5 用例、`pg.real-kb.integration.test.ts` 4 用例含 prune 断言）；`tests/e2e` 2 文件 / **12** 用例通过。PG 不可达时真实库集成测试自动跳过。
- 类型检查：`@kore/share-type`、`@kore/server` 本轮 `tsc --noEmit` 退出 0。

### 7.2 历史记录（T-13 / T-15 / T-12）

- 单元/契约/集成测试：上批 vitest 全量 27 文件 / 187 用例通过；计数时点随并行分区新增用例浮动，以复核者整批全量复跑为准。
- smoke：`scripts/rag-smoke.ts` 上批退出 0（dots / template / stopped 三条闭环，`attempts=1`）。
- TDD 证据（`docs/evidence/`）：
  - `TDD-RED-B1.log` / `TDD-GREEN-B1.log`：控制器 8 用例 RED → GREEN。
  - `TDD-RED-B2.log` / `TDD-GREEN-B2.log`：HTTP 适配器往返 3 用例 RED → GREEN。
  - `TDD-RED-B3.log` / `TDD-GREEN-B3.log`：真实 PG 检索端口 4 用例 RED（3 失败 / 1 通过）→ GREEN（4 通过，真实库 `kore_rag_test` 隔离 schema，用后自清理）。
  - `TDD-RED-B4.log` / `TDD-GREEN-B4.log`：会话历史 / run 列表 / 附件上传控制器 5 用例 RED（501 桩 → 断言失败）→ GREEN（5 通过）。
  - `TDD-GREEN-B5.log`：HTTP 适配器往返接线回归 2 用例。
- 集成测试在 DB 不可用时自动跳过（`dbAvailable=false`），不阻塞无 PG 环境的其余测试。

## 8. E2E 全链环节状态（E2E-001 对照）

| 环节 | 状态 | 落地方式 / 诚实阻塞说明 |
| --- | --- | --- |
| 上传 | **部分可用（元数据持久化）** | `POST /api/chat/attachments` 登记元数据（名称 / 大小 / 扩展名 / 时间 / 存储标记）写入 `kore.chat_attachments`，real 路径 `storage='pg-meta-only'`；文件内容不落盘、不解析、不进入检索。50MB 硬上限沿用 D-13，未调大。 |
| 索引 | **示例 KB 已入库；管理端点部分装配** | 示例 KB 30 片段向量就绪（1024 维）；KB CRUD / 文档上传 / 统计 / 索引版本触发端点已上线（§9.5）；复杂格式解析、附件进索引、manifest 新建管线仍阻塞。 |
| 检索 | **默认可用（真实 PG BM25 + 向量）** | 默认 real 路径走 `PgRetrievalPort`（schema `kore`）；向量通道接真实 embedding（1024 维），无 provider 时静默空返回。`?source=fixture` 显式回退内存 fixture 语料。 |
| 生成 | **真实 LLM（provider 已配置）/ 抽取式降级 / fixture 回退** | real：`llm.defaultGenerator`，provider 已配置走真实 LLM，未配置诚实降级 `ExtractiveGenerator`（`model='extractive-evidence'`）；fixture：`createFixtureGenerator`，`model='fixture-llm'`，脚本计量。 |
| 流 | **可用（live 订阅 + 回放）** | `POST /api/chat/stream`：存活 run 先 `listEvents` 回放缓冲，再 `subscribe` 推送 live 事件，终态结束并自动解绑；历史 run 回退持久化事件一次性回放。终态互斥，末事件为终态。 |
| 引用 | **可用** | `citations` / `citationErrors` 在 `GET /api/runs/:runId` payload 与流事件 `citations.ready` 中；`documentName` / `score` 取真实命中值，无来源为 null；越界 / 悬空编号进 `citationErrors`，不静默丢弃。 |
| trace | **部分可用（随终态 payload 持久化）** | `GET /api/runs/:runId` 返回完整 `RunPayload.trace`；`GET /api/runs` 提供追踪面板列表索引。trace 随终态 payload 落 `kore.runs.payload`；独立 span/hit/citation 表未落地。 |
| 历史 | **部分可用（runs 持久化派生）** | `GET /api/conversations`、`GET /api/conversations/:conversationId/messages` 由 `kore.runs` 行分组配对派生；无独立会话 / 消息表，重启后从持久化 runs 读回。 |

状态口径：**可用** = 链路在默认装配下可走通；**部分可用** = 端点可读 / 可登记，但数据为内存 fixture 或派生视图，无真实持久化 / provider；**阻塞** = 冻结边界内缺前置条件，不装配伪实现。

## 9. C 分区批次落地口径（2026-11-24，供 A / B / D 对接）

> 本节为本批 C 分区（PG 持久化 + Console 端点 + runs 公共订阅）的对外接口契约；与上文旧行冲突时以本节和 `REAL-PERSISTENCE.md` / `REAL-CONSOLE.md` 为准。

### 9.1 持久化表与端口

- DDL：`modules/chat/persistence/runtime-schema.sql`（**kore-runtime v1**，幂等 `IF NOT EXISTS`）；表 `kore.runs`、`kore.run_events`（FK→`runs`，`UNIQUE(run_id, seq)`）、`kore.chat_attachments`。
- 端口 `RuntimeStore`（`chat/persistence/runtime-store.ts`）：`saveRun / finalizeRun / loadRun / loadAllRuns / appendEvent / listEvents / saveAttachment / listAttachments`；`storage` 标签 `memory-fixture | pg-meta-only`。实现：`PgRuntimeStore`（real）、`MemoryRuntimeStore`（fixture / 无 DB 回退）。
- 时序保证：`RunTracker.register` 为 async，`await saveRun` 落库后才返回；控制器在 register resolve 后启动后台执行器，闭合「事件 INSERT 先于 run 行提交」的 FK 竞态。
- 派生口径：会话 / 消息由 runs 行按 `conversationId` 分组配对，无独立表；队列等待项仍内存；附件只落元数据。

### 9.2 runs 公共事件订阅接口（供 D 长连接消费）

| 成员 | 签名 | 说明 |
| --- | --- | --- |
| `subscribe` | `subscribe(runId: string, listener: RunEventListener): RunUnsubscribe` | 订阅**后续** live 事件；不补发历史。listener 类型 `(event: unknown) => void`；返回 `RunUnsubscribe = () => void`，重复调用幂等 no-op |
| `listEvents` | `listEvents(runId: string): RunEvent[]` | 同步回放存活缓冲事件副本（seq 升序）；无存活项返回空数组，历史由存储层 `listEvents(runId)` 补读 |
| 终态解绑 | — | `run.completed / run.failed / run.cancelled` 广播后自动删除该 run 全部订阅者；listener 收到终态即应结束流 |

- 消费约定：先 `listEvents(runId)` 取 backlog，再 `subscribe(runId, listener)` 接后续 live；不要依赖 subscribe 补发历史。
- 事件信封 `RunEvent`：`{ v: 1, runId, seq, type, occurredAt: ISO-8601, data }`；`seq` 从 1 单调递增。事件类型在既有集合上新增 `reasoning.delta`（仅当 provider 返回真实 reasoning 时 emit，无真实思考不补造）。
- 事件在 `writer.emit` 即逐条广播并落库，不在 complete 时批量回灌。

### 9.3 B 真实生成装配与 provider 环境键（脱敏）

- 装配：`chat.module.ts` real 执行器生成器 = `llm.defaultGenerator`；provider 已配置 → 真实 LLM，未配置 → 诚实降级抽取式。
- 环境键（只记名称，不记值）：`LLM_API_KEY`、`LLM_BASE_URL`、`LLM_MODEL`、`LLM_TIMEOUT_MS`（可选，缺省 10000ms）、`LLM_MAX_TOKENS`（可选，缺省 1024）、`KORE_PROVIDER_ENV_FILE`（只读 env 文件兜底；`process.env` 显式注入优先）。
- 密钥纪律：不复制原项目 `.env.local` 进仓库；代码 / 日志 / 证据文档不记录密钥值；provider 实录见 `REAL-LLM.md`。

### 9.4 A 检索 / embedding 定稿签名（A 分区公开面）

- 工厂：`createRealRetrievalModule()` 返回 `{ service, port, pool, embedding, indexBuilder }`；独立工厂 `createIndexBuilder({ pool, schema, port })`。
- `KnowledgeIndexBuilder.buildKnowledgeIndex({ kbId, indexVersionId, force?, batchSize? })` → `{ kbId, indexVersionId, provider, fingerprint, dimensions, total, embedded, skipped, batches, dimensionRecreated }`。
- `embedCorpus(texts: string[])` → `number[][] | null`；`reconcileSchema()` → `{ dimensions: number | null, recreated: boolean }`。
- 本批适配：`knowledge/a-index-builder.ts` 复用 KB 当前索引版本调 `buildKnowledgeIndex({ kbId, indexVersionId })`，回读真实片段 / 文档计数；签名与上述定稿兼容。
- embedding 基线：指纹 `Qwen/Qwen3-Embedding-0.6B`，维度 **1024**，主机 `api.siliconflow.cn`（密钥脱敏）；`knowledge_chunks.embedding` 列已由 8 重建为 `vector(1024)`，示例 KB 30/30 片段向量就绪。

### 9.5 Console 端点清单（C 装配）

| 方法 | 路径 | 错误映射 |
| --- | --- | --- |
| GET | `/api/console/stats` | — |
| GET / POST | `/api/knowledge-bases` | 400 `INVALID_INPUT`（名称空白 / 非法 JSON） |
| PATCH / DELETE | `/api/knowledge-bases/:kbId` | 404 `NOT_FOUND`（未知 / 已软删 KB） |
| GET | `/api/knowledge-bases/:kbId/stats` | 404 `NOT_FOUND` |
| GET / POST | `/api/knowledge-bases/:kbId/documents` | 404 `NOT_FOUND`；400（名称空白 / 大小不合法 / 超 50MB / 非法 JSON） |
| POST | `/api/knowledge-bases/:kbId/index-versions` | 404 `NOT_FOUND`；501 `INDEX_BUILD_PENDING`（构建端口未接入或无索引版本）；500 `PROVIDER_ERROR` |

- 计数全部真实 `COUNT/GROUP BY`；空库计数字段为 0，仅无来源标量用 `null`。契约类型见 `apps/share-type/src/knowledge.ts`。
- 缺口：平均分块 / 就绪率 / 最近活动 / 活动事件流未聚合；文档解析切块、`documentIds` 过滤、新建 manifest 待 A 公开 API；附件不落盘进索引。

### 9.6 并行分区边界

- **A（检索 / embedding / 入库）**：`indexBuilder` / `embedding` 经 real 模块公开面暴露；向量维度对齐与批量嵌入由 A 边界负责。
- **B（LLM 生成）**：生成器工厂 `realGenerator / defaultGenerator`；reasoning 可选字段与 `reasoning.delta` 事件链路在执行器侧并存，C 未覆盖对方改动。
- **D（bootstrap 流式 / client）**：消费 §9.2 订阅接口做长连接推送；D 浏览器验收走独立端口 3102；Main 3101 最终重启由组织者统一安排，本分区不动 3101 旧实例。

### 9.7 本批测试与基线（2026-11-24，本地 PG 18.4）

- 定向测试：`runtime.subscription.test.ts` 4、`runtime.persistence.integration.test.ts` 1、`knowledge.console.integration.test.ts` 3、`http.chat.controller.test.ts` 8、`http.history.controller.test.ts` 5、`architecture.module-layout.test.ts` 5，共 **6 文件 26 用例通过**；`tests/e2e` 2 文件 **12 用例通过**（显式 fixture）。PG 不可达时真实库集成测试自动跳过。
- 类型检查：`@kore/share-type`、`@kore/server` `tsc --noEmit` 均退出 0。
- 基线计数：`knowledge_bases=1`、活跃 `knowledge_documents=30`、`knowledge_chunks=30`（向量 30/30）、`index_versions=1`；runtime 表保留 REAL-QA-SMOKE 两条 `status=ok` 证据 run，集成测试种子行已清理，`chat_attachments=0`；`public.knowledge_chunks=61` 未触碰。
