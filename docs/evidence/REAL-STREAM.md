# REAL-STREAM 长连接流式推送 + 前端逐 delta 渲染 + KB 真实统计实录（D 分区）

- 运行时间：2026-11-24（Asia/Shanghai；浏览器快照落盘于 `2026-11-23T17:40:08.388Z`）
- 分区：D 真实流式接入、前端逐 delta 渲染、思考过程真实步骤 UI、KB 页真实统计；归属代码 `apps/server/src/bootstrap/http.adapter.ts`、`apps/server/tests/stream-live.test.ts`、`apps/client/src/api/chat-transport.ts`、`apps/client/src/composables/use-thread.ts`、`apps/client/src/api/run-events.ts`、`apps/client/src/process/process-steps.ts`、`apps/client/src/components/chat/ProcessSteps.vue`、`apps/client/src/api/kb-stats.ts`、`apps/client/src/components/layout/WorkspacePage.vue`、`scripts/debug-browser-send.mjs`
- 结论：一次性回放已升级为长连接 / NDJSON 流式推送，事件信封与契约一致；前端按事件逐 delta 渐进渲染，过程步骤随事件逐步出现并可展开回看；引用弹窗按真实引用打开；KB 看板四卡与文档状态行取自 `GET /api/console/stats` 真实聚合计数。
- 实测环境（独立验收实例，未打扰 Main）：
  - 后端 `http://localhost:3102`（临时启动器只读注入参考 env 后 `startServer(3102)`）；前端 `http://localhost:5174`（`VITE_API_BASE_URL=http://localhost:3102`）。
  - Main 旧后端 3101、Main 前端 5173 未被本分区改动或重启；3101 最终重启由组织者统一安排。
  - 驱动方式：Node 22 内置 WebSocket + 无头 Edge（`--headless=new --remote-debugging-port=9222`），CDP 截图与 DOM/网络/控制台快照落盘 `docs/evidence/ui/browser-acceptance.json`。

## 1. 流式接入点（服务端）

路由分发见 `apps/server/src/bootstrap/http.adapter.ts`：

| 端点 | 方法 | 行为 |
| --- | --- | --- |
| `/api/conversations/:conversationId/messages` | POST | 受理消息；`register` 已 async 内部 `await saveRun` 后才返回，`sendMessage` 在 register resolve 后才启动后台执行器，闭合事件 INSERT 先于 run 行提交的 FK 竞态 |
| `/api/chat/stream` | POST | body `{ "runId": "..." }`；存活 run 先 `listEvents` 回放内存 backlog，再 `subscribe` 逐条推送 live 事件；终态事件到达后结束响应；客户端断连 / 中止即幂等解绑 |
| `/api/console/stats` | GET | Console 聚合看板统计（见 §5） |

- 存活 run 路径 `streamLive`：先 flush backlog 事件，未结束再挂 `tracker.subscribe`；响应头 `Content-Type: application/x-ndjson; charset=utf-8`、`Cache-Control: no-cache, no-transform`、`Connection: keep-alive`。
- 历史 / 未知 run 不进长连接路径，回退控制器 `openStream` 一次性回放（`writeHttp` 同步返回 NDJSON 文本）。
- 终态事件 `run.completed / run.failed / run.cancelled` 互斥；终态广播后 tracker 自动解绑该 run 全部订阅者，客户端仍应幂等调用 `off()`。
- 订阅契约：`subscribe(runId, listener)` 返回幂等解绑函数；`listEvents(runId)` 回放（缺 run 返回 `[]`）；`writer.emit` 即逐条广播并落库，不在终态批量回灌。

## 2. 事件信封与实测序列

信封字段（与契约一致）：`{ v, runId, seq, type, occurredAt, data }`。

浏览器会话实测（run `run-queue-6`，问题「接口版本与兼容规则」）：

- 流内 NDJSON **201 行**；首行 `run.accepted`（seq 1），末三行为 `citations.ready`（seq 199）→ `stream.metrics`（seq 200）→ `run.completed`（seq 201）。
- 首行摘录：

```json
{"v":1,"runId":"run-queue-6","seq":1,"type":"run.accepted","occurredAt":"2026-11-23T17:40:03.711Z","data":{"mode":"rag","think":true,"web":false,"rewrite":false,"configVersion":1,"indexVersions":["20000000-0000-4000-8000-000000000001"],"promptVersion":"prompt-v1","narrativeVersion":"narrative-v1"}}
```

- 末行摘录：

```json
{"v":1,"runId":"run-queue-6","seq":201,"type":"run.completed","occurredAt":"2026-11-23T17:40:05.147Z","data":{"status":"ok","stopReason":null,"savedTextLength":291,"messageId":null,"partialMessageId":null,"metrics":{"retrievalAttempts":1,"agentToolCalls":0,"selfCheckCount":0,"reasoningEventCount":0,"reasoningMs":null},"error":null}}
```

本轮出现的事件类型：`run.accepted`、`stage.started`、`stage.completed`、`route.decided`、`retrieval.completed`、`evidence.completed`、`answer.delta`、`citations.ready`、`stream.metrics`、`run.completed`。

- `reasoning.delta`：契约保留的独立思考通道（与 `answer.delta` 永不混写）；本轮 provider 未返回真实 reasoning（`reasoningEventCount=0`），前端前向兼容接入，无真实来源时不渲染思考正文，不补造伪思考链。
- 自动化覆盖：`apps/server/tests/stream-live.test.ts` 3 用例（live 推送 / 历史回退 / 断连解绑）；`apps/server/tests/http.adapter.test.ts` 5 用例。

## 3. 前端逐 delta 渲染与过程步骤

客户端传输边界（`chat-transport.ts`）：`resolveBaseUrl(explicit?)` 解析顺序为显式入参 > `VITE_API_BASE_URL` env > 默认 3101；`StreamHandle`（status / body / events / close / done）+ `createNdjsonParser` 跨 chunk 缓冲不完整行、收尾 flush。`use-thread` 以 WeakMap 挂活跃流句柄，`submit` 逐事件 `applyRunEvent`，`await stream.done` 收口，`stop` 先关流再 cancel。

浏览器轮询快照（`browser-acceptance.json` → `observations` / `finalSnapshot`）：

| 快照 | 正文字符数 | 过程步骤状态 | 引用数 |
| --- | --- | --- | --- |
| 进行中（1795455604409） | 174 | 前 5 步 done，「生成回答」state-run（呼吸态） | 0 |
| 终态（1795455605180） | 882 | 6 步全部 done | 1 |
| 终态回看（后续 3 帧） | 882 | 6 步全部 done | 1 |

- 正文从 174 字符渐进增长到 882 字符，按 `answer.delta` 逐片段追加，无整段跳变。
- 过程步骤随 `stage.started/completed`、`route.decided`、`retrieval.completed`、`evidence.completed`、`process.narrative` 等事件归约逐步出现；终态 6 步：准备运行 0ms、查询改写 0ms、路由决策 —、混合检索 195ms、深度思考 —、生成回答 1241ms。
- 步骤模型 `ProcessStep { id, type, title, sub, text, ms, state, open, icon, payload[] }`；归约在 `run-events.ts`，分段条 `procSegments`（72px 条宽、2px 间隙、最小 3px、零时长均分、取整误差补最长段）。`ProcessSteps.vue` 多步折叠摘要「思考过程 · N 步」+ 分段条，单步裸块；think 步可展开正文，tool 步显示名称 / ms / 三态 / 呼吸图标与指标行。
- 终态展开回看：混合检索步展开后展示候选 48 / 召回 29 / 保留 4 / 门禁 pass 指标行（见 `process-expanded.png`）。

## 4. 引用弹窗实测

- 触发：底部引用来源列表 `section[aria-label="引用来源"] button` → `AssistantMessage.activate(n, el)` → `openCitation` 按 openN 查 citation → `CitationPopover` Teleport 到 body。
- 弹窗内容（`citation-pop.png` / `popover` 快照）：标题 `API-SPEC-001-接口版本与兼容`，score `82.97`，含片段摘录（概述 / 版本规则 / 弃用流程 / 字段命名 / 版本记录）与「查看原文」入口；弹窗锚定答案旁，宽约 340px。
- 引用文档与 Top1 命中一致：BM25 82.97、向量距离 0.6930、通道 `[bm25, vector]`（详见 `REAL-QA-SMOKE.md` 主用例）。

## 5. KB 看板真实统计

- 数据来源：`GET /api/console/stats`（`kb-stats.ts` → `fetchConsoleStats`，复用 `resolveBaseUrl`）；端点未就绪 / 不可达 / 空响应时 `ok=false、stats=null`，UI 按 null 显示「—」，0 显示 0。
- 实测快照（`kb-stats.png` / `kbSnapshot`）：

| 卡片 | 值 |
| --- | --- |
| 知识库 | 1 |
| 文档 | 30 |
| 片段 | 30 |
| 索引版本 | 1 |

- 文档状态行：已索引 30 / 处理中 0 / 失败 0。
- 口径：计数全部来自真实 kore 表 `COUNT/GROUP BY`；空库计数字段为 0，不返回 null；无来源标量（模型指纹 / 耗时）用 null，UI 口径 null→「—」、0→0。
- 语料基线：kore 30 文档 / 30 片段 / 30 条 1024 维向量，`public` 原样未动；旧示例库（14 文档 / 334 片段）已被替换，不再作验收基准。

## 6. 自动化与类型检查（本轮复测）

| 项 | 结果 |
| --- | --- |
| 客户端定向测试 | 18 文件 / 117 用例全部通过 |
| 客户端类型检查 `vue-tsc --noEmit` | 0 错误 |
| 服务端流式 / 适配器定向测试 | `stream-live.test.ts` 3 + `http.adapter.test.ts` 5，全部通过 |
| 服务端类型检查 `tsc --noEmit` | 0 错误 |

## 7. 截图证据清单（`docs/evidence/ui/`）

| 文件 | 观测点 |
| --- | --- |
| `process-live.png` | 流式进行中：6 步过程条、生成回答步高亮呼吸态、答案仅片段 |
| `stream-live.png` | 终态：完整答案、6 步 done、引用来源卡 |
| `process-expanded.png` | 混合检索步展开：候选 48 / 召回 29 / 保留 4 / 门禁 pass |
| `citation-pop.png` | 引用弹窗：API-SPEC-001、score 82.97、摘录、查看原文 |
| `kb-stats.png` | KB 四卡 1 / 30 / 30 / 1，状态行 已索引 30 / 处理中 0 / 失败 0 |
| `browser-acceptance.json` | 观测快照、轮询序列、弹窗、KB、stream 201 事件 head/tail、网络与控制台日志 |

## 8. 观察项与缺口

- 浏览器网络记录中曾观察到重复的 `/messages` 与 `/stream` 请求（界面仅一条用户消息 / 一条答案）；本轮最终快照各一条，根因未定位，记录为观察项，未改代码。
- 本轮 provider 未返回真实 reasoning，`reasoning.delta` 无真实事件；前端仅前向兼容接入，待真实 reasoning 来源出现后再补思考正文渲染实测。
- 诚实降级用例（证据不足口径、编造防护）实录见 `REAL-QA-SMOKE.md`；该用例不做强检索命中断言，`retrievalOk` 随 LLM 对弱相关片段的引用映射浮动；核心口径是证据不足时拒答具体上限数值、不编造 50MB / 具体上限，本轮编造防护通过。
- 本分区未跑全量四件套；真实库写库仅限 kore schema；`.edge-debug-profile/` 不删不提交。
