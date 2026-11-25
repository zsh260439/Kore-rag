# REAL-PERSISTENCE 运行时 PG 持久化实录（C 分区）

- 运行时间：2026-11-24（Asia/Shanghai）
- 分区：C 持久化 + 在线管理端点 + runs 公共事件订阅；归属代码 `apps/server/src/modules/chat/persistence/**`、`apps/server/src/modules/runs/run-tracker.ts`、`apps/server/src/modules/knowledge/**`
- 结论：run / 事件 / 附件元数据已由进程内存改为 PG 持久化（schema `kore`）；重启后历史 run、会话分组、消息配对、附件元数据从真实存储读回；会话/消息仍由 runs 行分组派生，未建独立表。
- 连接：`postgres://postgres:postgres@localhost:5433/KoreAi`（PG 18.4），环境变量 `KORE_PG_URL` 可覆盖；写库范围仅限 `kore` schema，`public.knowledge_chunks` 61 行只读参照，未增删改。

## 1. 持久化端口与双实现

端口 `RuntimeStore`（`chat/persistence/runtime-store.ts`），接口形状与存储落点标签固定：

| 方法 | 说明 |
| --- | --- |
| `saveRun(run)` | 受理时登记 run 行（状态 `run`，payload 为空） |
| `finalizeRun(runId, events, payload, status)` | 终态落定：写事件、payload、终态状态 |
| `loadRun(runId)` | 按 runId 读回单行 |
| `loadAllRuns()` | 读回全部 run（历史派生用） |
| `appendEvent(event)` | 追加一条事件（按 `(run_id, seq)` 去重） |
| `listEvents(runId)` | 回放该 run 全部事件（seq 升序） |
| `saveAttachment(record)` | 登记附件元数据 |
| `listAttachments()` | 列出附件元数据 |

- `readonly storage: 'memory-fixture' | 'pg-meta-only'`：附件与读模型据此取存储标签，标签取自 store 实现而非硬编码。
- `MemoryRuntimeStore`：内存回退实现，供 fixture 路径与无 DB 环境；`finalizeRun` 按 seq 合并事件，不后到低 seq 覆盖先到高 seq。
- `PgRuntimeStore`：PG 实现；`ensureSchema()` 读取 `runtime-schema.sql` 幂等建表；事件 `INSERT ... ON CONFLICT DO NOTHING`。
- 装配选择（`chat.module.ts`）：`harnessFixture`（显式注入夹具）或 `source=fixture` 强制内存存储且不挂载 knowledge；real 路径建 `PgRuntimeStore`，`init()` 内 `await ensureSchema()`。

## 2. DDL：kore-runtime v1

脚本：`modules/chat/persistence/runtime-schema.sql`，版本 **kore-runtime v1**（2026-11-24，C 分区登记）；`CREATE SCHEMA / TABLE / INDEX` 均带 `IF NOT EXISTS`，幂等可重复执行。

| 表 | 关键列 / 约束 |
| --- | --- |
| `kore.runs` | `run_id varchar(64) PRIMARY KEY`、`queue_id`、`conversation_id`、`source`、`status`、`snapshot jsonb`、`payload jsonb`、`model`、`created_at`、`updated_at`；索引 `runs_conversation_id_idx(conversation_id)` |
| `kore.run_events` | `id bigserial PK`、`run_id` 外键 → `kore.runs(run_id) ON DELETE CASCADE`、`seq`、`type`、`occurred_at`、`data jsonb`；`UNIQUE(run_id, seq)` |
| `kore.chat_attachments` | `id varchar(64) PK`、`name`、`size_bytes`、`ext`、`uploaded_at`、`storage` |

诚实标注（写进 DDL 头注释）：

- 会话 / 消息历史**不建独立表**：仍由 `runs` 行按 `conversationId` 分组配对派生（`history-read-model.ts`），重启后从 `kore.runs` 读回。
- 附件只持久化元数据；文件内容仍不落盘、不解析、不进索引管线；`storage='pg-meta-only'`。
- 队列等待项（`chat_message_queue`）本期仍为进程内存，未建表。

## 3. 落库时序与竞态修复（FK 违约缺陷）

### 3.1 缺陷实录

D 实测：某 run 的 `runs` 行已落 PG（`status=run`），但 `run_events` 表为空；首条 `appendEvent` 触发外键 `run_events_run_id_fkey`（`run_id` 不存在），事件丢失、run 悬 `run` 态。

根因：`RunTracker.register` 内 `void this.store?.saveRun(...)` 未 await；执行器立即 emit `run.accepted` → publish → appendEvent，事件 INSERT 先于 runs INSERT 提交 → 外键违约。

### 3.2 裁决与落地（方案①）

- `register` 改为 `async register(deps): Promise<TrackedRun>`，内部 `await this.store?.saveRun(...)` 落库后再返回登记项。
- `chat.controller.sendMessage` 在 `await this.deps.tracker.register(...)` resolve 后才启动后台执行器；保证首个事件 append 时 run 行已可见。
- 不做事件缓冲方案②；无事件队列中间层。
- 修复后清理了实测遗留的幻影悬 run 行（`run-queue-1`，`status=run`、0 事件，与昨日冒烟证据行 `status=ok` 按状态区分删除）；`chat_attachments` 为 0 行；`kore.runs / run_events` 保留昨日 REAL-QA-SMOKE 两条证据 run（`run-queue-1` 63 事件、`run-queue-2` 39 事件，均 `status=ok`）。

### 3.3 顺序回归测试

`runtime.subscription.test.ts` 新增「run 登记持久化顺序竞态回归」用例：用记录调用序列的 fake `RuntimeStore`，断言 `saveRun` 记录位置先于首个 `appendEvent`（`firstAppend > firstSave`）。该用例在 register 仍 fire-and-forget 时会失败，await 修复后通过。

## 4. 重启恢复实录（真实 PG 集成测试）

`runtime.persistence.integration.test.ts`（DB 不可用自动 skip；种子 id 前缀 `rt-`，`afterAll` 独立清理池与种子行）：

1. 首轮实例经 tracker 写 run / 事件 / 附件元数据到 `kore` 三表；
2. 关闭该实例连接池；
3. 新池、新实例从 `kore.runs / run_events / chat_attachments` 读回，经控制器 `GET /api/conversations`、`GET /api/conversations/:id/messages`、`GET /api/runs/:runId` 核验会话分组、消息配对、run 明细与附件元数据一致。

## 5. 会话 / 消息 / 历史读模型口径

- 读模型输入类型由 `TrackedRun` 放宽为 `RunView`（存活登记项与持久化行同形状投影）；存活项与 PG 行都能派生会话摘要与消息列表。
- 会话标题仍取首条用户 query 截断（≤40 字符）；无持久化标题来源时不补造。
- assistant 文本取终态 payload `trace.ans`；未落定 run 不补造答案。

## 6. 附件元数据持久化

- `POST /api/chat/attachments` 登记元数据写入 `kore.chat_attachments`；real 路径 `storage='pg-meta-only'`，fixture 路径 `storage='memory-fixture'`。
- 文件内容不落盘、不解析、不进入检索；50MB（`MAX_ATTACHMENT_BYTES`，D-13）硬上限不变。
- `GET/DELETE /chat/attachments/:id` 契约端点本期仍未装配。

## 7. 缺口（如实标注，非阻塞）

- **队列等待项仍内存**：`chat_message_queue` 未建表；重启后等待中的排队项不可恢复，终态 / 历史 run 不受影响。
- **附件内容不落盘**：只登记元数据，无真实文件存储与解析管线，附件不参与检索。
- **无独立会话 / 消息表**：会话/消息由 runs 分组派生；改名、删除、反馈等会话级端点未落地。
- **run trace 明细**：运行中 span / hit / citation 仍随 payload 落终态行；独立 trace 表未建。

## 8. 测试与基线计数（2026-11-24 本地 PG 18.4）

- 定向测试：`runtime.subscription.test.ts` 4 用例、`runtime.persistence.integration.test.ts` 1 用例、`http.chat.controller.test.ts` 8、`http.history.controller.test.ts` 5、`architecture.module-layout.test.ts` 5，共 **6 文件 26 用例通过**；`tests/e2e` 2 文件 **12 用例通过**（显式 fixture 来源，旧语义固定）。PG 不可达时真实库集成测试自动跳过。
- 类型检查：`@kore/share-type`、`@kore/server` `tsc --noEmit` 均退出 0。
- 基线计数（直连 SQL）：`knowledge_bases=1`、活跃 `knowledge_documents=30`、`knowledge_chunks=30`、`index_versions=1`；runtime 表：集成测试 `rt-` 种子行已清理，保留 REAL-QA-SMOKE 两条 `status=ok` 证据 run 与其事件，`chat_attachments=0`；`public.knowledge_chunks=61` 未变。
