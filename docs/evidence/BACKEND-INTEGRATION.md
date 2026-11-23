# BACKEND-INTEGRATION — 后端对接接口说明（T-13 / T-15 / T-12）

> 适用范围：`apps/server`（含 `apps/share-type` 契约）。本文只描述当前代码真实落地的行为；未接入的能力按 `06 §1.3` 标 `null` / `—`，不编造检索数字、排名或耗时。
> 冻结边界（D-25 / D-30 后仍生效）：KB-only 固定 RAG；`attempts` 恒为 1；无 recovery 策略、无 Agentic 动态工具、无二次检索；Web/mixed 路由与 Agentic lane 仍冻结，仅保留契约字段。
> T-12 批次补齐 E2E 全链的会话历史、run 列表与附件元数据登记端点；索引/KB 管理链路因缺真实 embedding provider 与文档解析管线仍阻塞，见 §6 与 §8。

## 1. 服务启动与端口

- 预留端口：**3101**（`environment-registry.md` 的 rag-backend lane），常量 `DEFAULT_PORT`（`apps/server/src/http/bootstrap.ts`）。
- 启动入口：`startServer(port = 3101)`，内部 `createChatModule()` 装配默认模块 → `createHttpServer(controller)` → `server.listen(port)`。
- 当前仓库未提供独立的 server 启动脚本（`apps/server/package.json` 无 `start` 命令）；本地联调由测试或后续入口调用 `startServer`。
- 运行时：内置 `node:http` 适配器；控制器不感知传输协议，后续接 Nest 平台只替换适配器层（`http.adapter.ts`），控制器/模块边界不变。未安装 Nest/Express/Fastify 运行时依赖，也未引入 Nest DI。

## 2. 适配器落地状态（如实标注，不含糊）

| 层 | 默认 HTTP 路径实际使用的适配器 | 真实 PG 适配器状态 |
| --- | --- | --- |
| 检索端口 `RetrievalPort` | **内存 fixture**：`createFixtureRetrievalPort(FIXTURE_CORPUS)`，3 行固定语料（`fixture-corpus.ts`） | `PgRetrievalPort`（`src/pg/pg-retrieval-port.ts`）已实现，并用真实库集成测试验证；**尚未注入默认 HTTP 模块**（范围内无真实 embedding provider / 持久化存储）。接入方式：`createChatModule({ port: new PgRetrievalPort({ pool, embed, schema }) })` |
| 答案生成 `AnswerGenerator` | **内存 fixture**：`createFixtureGenerator()`，模型标记 `fixture-llm`，usage / ttft / genMs 为脚本值 | 真实 provider 未接入 |
| run 登记 / 事件 | **进程内内存** `RunTracker`（Map 实现）；无 DB / Redis 持久化，重启后 run 与事件丢失 | 持久化存储适配器未落地 |
| 会话 / 消息历史 | **进程内派生只读视图**：由 `RunTracker` 已登记 run 分组配对生成（`history-read-model.ts`）；无独立会话/消息表，重启后历史丢失 | DB 会话/消息持久化未落地 |
| 附件登记 | **进程内内存** `AttachmentStore`（Map 实现）；只登记元数据，不落盘、不解析内容，重启丢失；`storage` 恒为 `memory-fixture` | 真实文件存储 / 解析管线未落地 |

fixture 诚实标注：

- fixture 语料的 `bm25Score` / `vectorDistance` 是固定 fixture 值，**不代表**真实 PG/pgvector 的 rank 或距离；排序由融合层按位置计算。
- fixture 生成器：`model = 'fixture-llm'`；`usage.input = 120`，`output` 按输出片段脚本累加，`total` 为脚本求和；`ttftMs = 12`、`genMs = 48`、`chunks` 按片段数计；这些不是真实 provider 计量。
- 无真实来源的字段保持 `null`：如 `QueryTrace.analysis = null`、`RunPayload.agentic = null`；空召回保留真实 0，不补造命中数。

## 3. 真实 PG 连接与 schema（T-15）

### 3.1 连接事实（D-30 实测）

- 容器：`KoreAi-paradedb`，PostgreSQL 18.4。
- 连接串默认：`postgres://postgres:postgres@localhost:5433/KoreAi`；测试可用环境变量 `KORE_PG_URL` 覆盖（`pg.retrieval.integration.test.ts`）。
- 已装扩展：`vector 0.8.2`、`pg_search 0.24.1`（BM25）、`postgis 3.6.4`。
- 驱动：`pg ^8.23.1`，类型 `@types/pg ^8.23.1`（`apps/server/package.json`）；连接池工厂 `createPgPool(connectionString)`，`max = 4`，连接串由环境/配置注入，代码内不硬编码密钥。
- 主机无 `psql`；核查经 `docker exec KoreAi-paradedb psql -U postgres -d KoreAi -c "..."` 或 Node `pg` 直连。

### 3.2 schema / 迁移清单

当前**只有一份测试隔离 schema**，位于 `apps/server/src/pg/schema.sql`，schema 名 `kore_rag_test`：

- 脚本开头 `DROP SCHEMA IF EXISTS kore_rag_test CASCADE`，测试自建自清理；`afterAll` 再次 `DROP SCHEMA ... CASCADE`。
- 不触碰 `public` 下既有 Demo 表（`public.knowledge_chunks` 等只读参照，未写入）。
- 表（列名对齐既有检索 SQL 构造器，构造器不随本迁移改写）：
  - `knowledge_bases(id, name, status, created_at, updated_at)`
  - `knowledge_document_revisions(id, document_id, source_hash, chunk_count, created_at)`
  - `knowledge_documents(id, knowledge_base_id, name, ext, status, deleted_at, active_revision_id, created_at, updated_at)`
  - `index_versions(id, knowledge_base_id, label, created_at)`
  - `knowledge_chunks(id, document_id, revision_id, index_version_id, knowledge_base_id, document_name, ext, page, section_path, content, document_role, tags jsonb, bm25_score, embedding vector(8), created_at)`
- 索引：
  - BM25：`knowledge_chunks_bm25_idx`，`USING bm25 (id, knowledge_base_id, document_id, document_name, content, section_path)`，`key_field='id'`，`search_tokenizer='chinese_compatible'`。
  - 向量：`knowledge_chunks_embedding_hnsw_idx`，`USING hnsw (embedding vector_cosine_ops) WHERE embedding IS NOT NULL`。
- **生产 schema 版本号尚未登记**：`docs/migration/` 整包只读，本期未新增生产迁移；上表为测试契约落地，不等同生产迁移版本。

### 3.3 PG 适配器行为

- SQL 文本与参数完全复用既有构造器：`buildBm25Sql(query)`（`bm25-search.ts`）、`buildVectorSql(query, embedding)`（`vector-search.ts`）；适配器只负责连接、`search_path` 隔离（`SET search_path TO <schema>, public`）与行映射，不新增检索规则、不做第二轮检索。
- 向量通道：`embed(query)` 返回 `null` 时静默空返回；返回向量后走 `buildVectorSql`。集成测试注入固定 8 维向量。
- 检索过滤：KB、document、indexVersion 三处 scope 同时命中；仅返回未删除、活跃文档当前修订、manifest 包含的片段（与构造器既有规则一致）。

## 4. HTTP 端点

所有请求/响应体除流接口外均为 `application/json`；请求体上限 1 MiB，非法 JSON 返回 400。

### 4.1 发送消息（受理 / 排队）

`POST /api/conversations/:conversationId/messages`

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
| `kbIds` | string[] | 否 | 默认 `[]` |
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
- 响应 **200**：`Content-Type: application/x-ndjson`，每行一个 `RunEvent`；流为已持久化事件的一次性回放（当前进程内登记，非长连接推送）。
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

- 诚实标注：列表由进程内已登记 run 派生，无独立会话表；重启后不可见。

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

- 诚实标注：历史为内存派生视图，不持久化；assistant 文本取自已落定 payload，未落定 run 不补造答案。

### 4.7 run 列表（链路追踪索引）

`GET /api/runs`

- **200**：`{ ok: true, runs: RunSummary[] }`，按 `startedAt` 升序。
- `RunSummary` 字段：`runId, conversationId, mode, think, processKind, status, query, narrativeVersion, startedAt, model`。
  - `model` 取终态 payload 的 `trace.model`；运行中或无模型标记为 null。
- 明细（trace / hits / citations / stages）仍走 `GET /api/runs/:runId`；本端点只做追踪面板索引。

### 4.8 附件上传（元数据登记）

`POST /api/chat/attachments`

- 请求体 `AttachmentUploadBody`：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `name` | string | 是 | 空白 → 400 `INVALID_INPUT` |
| `sizeBytes` | number | 是 | 非有限数 / 负数 → 400 `INVALID_INPUT`；超过 **50MB**（`MAX_ATTACHMENT_BYTES = 50 × 1024 × 1024`，D-13 硬上限，不可调大）→ 400 `INVALID_INPUT` |

- **201**：`{ ok: true, attachment: AttachmentRecord }`。
  - `AttachmentRecord`：`id, name, sizeBytes, ext, uploadedAt, storage`；`ext` 由文件名扩展名小写提取，无扩展名或尾点为 null；`storage` 恒为 `'memory-fixture'`。
- **400** `INVALID_INPUT`：名称空白 / 大小不合法 / 超上限；非法 JSON 同样 400。
- 诚实标注：本期只登记元数据，**不落盘、不解析内容、不进入索引管线**；无真实文件存储与 embedding provider，附件不参与检索。`GET/DELETE /chat/attachments/:id` 契约端点本期未装配。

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
- **Agentic lane 冻结**：`mode=agentic` 仅校验 `think=true` 的契约；无真实计划修订、工具调用、自检与 reasoning 轨迹；`RunPayload.agentic` 恒 `null`。
- **单 attempt**：检索 `attempts` 恒为 1；无 recovery 策略、无二次检索、无动态工具。
- **无持久化**：run 登记、事件、队列、会话/消息历史、附件登记均在进程内存；刷新/重启后不可恢复（刷新恢复以 DB/event seq 为准的能力未落地）。
- **无真实 embedding / provider**：向量通道在默认 HTTP 路径走 fixture；PG 适配器的 `embed` 注入点已留，待真实 embedding 服务接入。
- **索引 / KB / 文档管理链路阻塞**：本期未装配 KB、文档、索引版本的创建/重建/激活端点，原因：
  1. 无真实 embedding provider，无法为新文档生成向量并写入 `knowledge_chunks.embedding`；
  2. 无文档解析 / 切块 / 修订（revision）管线，源文件不落盘；
  3. 生产 schema 版本号尚未登记，测试隔离 schema `kore_rag_test` 用后自清理，`public` 下既有 Demo 表为只读参照，未写入。
  在此之前不提供返回“索引成功”的占位端点，避免冒充真实索引结果。
- **其余管理 API**：02 契约中保留的 queue 编辑、消息重新生成 / 反馈、Provider、Prompt、数据集、评测、成本、Console API 不在本次交付范围；附件 `GET/DELETE`、run `download/replay` 亦未装配。

## 7. 验证记录（T-13 / T-15 / T-12）

- 单元/契约/集成测试：2026-11-23 收尾定向实测，vitest 全量 **27 文件 / 187 用例通过**（退出 0；其中 `apps/server` 12 文件 / 105 用例，`apps/client` 15 文件 / 82 用例）。计数时点随并行分区新增用例浮动，以复核者整批全量复跑为准。
- 类型检查：`@kore/share-type`、`@kore/server` 本轮 `tsc --noEmit` 退出 0；`@kore/client` 类型检查与前端构建由整批复核统一复跑。
- smoke：`scripts/rag-smoke.ts` 上批退出 0（dots / template / stopped 三条闭环，`attempts=1`）；本轮未重跑。
- TDD 证据（`docs/evidence/`）：
  - `TDD-RED-B1.log` / `TDD-GREEN-B1.log`：控制器 8 用例 RED → GREEN。
  - `TDD-RED-B2.log` / `TDD-GREEN-B2.log`：HTTP 适配器往返 3 用例 RED → GREEN。
  - `TDD-RED-B3.log` / `TDD-GREEN-B3.log`：真实 PG 检索端口 4 用例 RED（3 失败 / 1 通过）→ GREEN（4 通过，真实库 `kore_rag_test` 隔离 schema，用后自清理）。
  - `TDD-RED-B4.log` / `TDD-GREEN-B4.log`：会话历史 / run 列表 / 附件上传控制器 5 用例 RED（501 桩 → 断言失败）→ GREEN（5 通过）。
  - `TDD-GREEN-B5.log`：HTTP 适配器往返接线回归 2 用例（会话列表 / 消息 / run 列表可读回；附件 201 与超限 400），随控制器 RED-B4 行为证据一并验证。
- 集成测试在 DB 不可用时自动跳过（`dbAvailable=false`），不阻塞无 PG 环境的其余测试。

## 8. E2E 全链环节状态（E2E-001 对照）

| 环节 | 状态 | 落地方式 / 诚实阻塞说明 |
| --- | --- | --- |
| 上传 | **部分可用（fixture / 内存）** | `POST /api/chat/attachments` 只登记元数据（名称 / 大小 / 扩展名 / 时间），`storage='memory-fixture'`；不落盘、不解析内容、不进入检索。50MB 硬上限沿用 D-13，未调大。 |
| 索引 | **阻塞** | 缺真实 embedding provider（无法生成向量写入 `knowledge_chunks.embedding`）；缺文档解析 / 切块 / 修订管线；生产 schema 版本号未登记。未提供返回“索引成功”的占位端点；`public` 既有 Demo 表只读未写。 |
| 检索 | **可用（默认 fixture）** | 默认 HTTP 路径走内存 fixture 语料；`PgRetrievalPort`（PG 18.4 + vector 0.8.2 / pg_search 0.24.1）已用真实库集成测试验证，但**未注入默认模块**，`embed` 注入点待真实 embedding 服务接入。 |
| 流 | **可用（内存回放）** | `POST /api/chat/stream` 返回 NDJSON 一次性回放；事件进程内登记，非长连接推送；终态互斥，末事件为终态。 |
| 引用 | **可用** | 引用映射结果（`citations` / `citationErrors`）在 `GET /api/runs/:runId` payload 与流事件 `citations.ready` 中；契约未设独立引用端点，越界 / 悬空编号进 `citationErrors`，不静默丢弃。 |
| trace | **部分可用（内存）** | `GET /api/runs/:runId` 返回完整 `RunPayload.trace`；`GET /api/runs` 提供追踪面板列表索引。trace 随 run 进程内登记，重启丢失；持久化 span/hit/citation 表未落地。 |
| 历史 | **部分可用（内存派生）** | `GET /api/conversations`、`GET /api/conversations/:conversationId/messages` 由已登记 run 分组配对派生；无独立会话 / 消息表，重启后历史不可见。 |

状态口径：**可用** = 链路在默认装配下可走通；**部分可用** = 端点可读 / 可登记，但数据为内存 fixture 或派生视图，无真实持久化 / provider；**阻塞** = 冻结边界内缺前置条件，不装配伪实现。
