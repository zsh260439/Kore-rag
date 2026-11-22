# Kore-Rag 技术规范（SPEC）

版本：v3.1-review.1

日期：2026-11-22

状态：开工前规范；未实现、未创建 Worktree

对应产品文档：`PRD.md`

规范约束：`C:\Users\123\.workbuddy\CODEGEN_RULES.md`

## 1. 权威顺序与实施边界

冲突时按以下顺序处理：



1. 用户最新明确决定。

2. `PRD.md` 与本 `SPEC.md`。

3. 真实 Demo HTML 的最终 computed style、DOM 与既有交互。

4. `00`～`06` 专项附件及外部开发规范。

5. 原项目代码和旧 Demo 规格声明，仅作算法与历史行为证据。

本 SPEC 是实施契约，不代表功能已经完成。当前只允许进入 RAG 的 TDD 实施准备；Agentic 契约冻结，待 RAG 门通过后启用。任何字段、状态机或 UI 变更必须先提交变更说明并由用户 review。

## 2. 固定技术栈与目标模块

保持 pnpm monorepo、TypeScript strict/ESM、NestJS、TypeORM、PostgreSQL/pgvector、现有 BM25 扩展、Redis/BullMQ、LangChain JS/LangGraph、Vue 3、Vue Router、Pinia、Vite、Element Plus、Tailwind、Fetch NDJSON、MarkdownIt/Shiki。

不新增 Python 主服务、第二 ORM、第二向量库、第二前端框架或第二套流协议。



```
apps/
  server/src/modules/
    ingestion/
    retrieval/
      retrieval.service.ts
      types.ts
      constants.ts
      bm25-search.ts
      vector-search.ts
      fusion.ts
      reranker.ts
      evidence-policy.ts
      context-builder.ts
      recovery-policy.ts        # Agentic 阶段才创建，RAG 不调用
    query/
      rag-query.service.ts
      rewrite.service.ts
      fixed-plan.ts
      agent-plan.ts            # Agentic 阶段启用
      agentic-policy.ts        # Agentic 阶段启用
    runs/
      run-executor.ts
      rag-run-executor.ts
      agentic-run-executor.ts  # Agentic 阶段启用
      run-event-writer.ts
      run-payload.ts
      process-narrative.ts
    tools/
    providers/
    evaluation/
  client/src/
    features/chat/
    features/knowledge/
    features/trace/
    features/settings/
    features/console/
    styles/demo/               # 按最终 computed style 重组，不创建新主题
tests/
  contract/
  integration/
  e2e/
  visual/
  fixtures/
```

最终召回生产文件目标 28→10；当前 RAG 不创建 / 调用 `recovery-policy.ts`，因此当前是 9 个生产文件。测试文件继续保持细粒度，不能为了文件数把测试揉成巨文件。

`RagRunExecutor` 不得 import `AgentService`、`AgentPlanner`、`recovery-policy` 或动态工具选择器。以架构测试保证，而不是只靠口头约定。

## 3. 执行选项与核心类型

### 3.1 两个独立选项



```
export type ExecutionMode = 'rag' | 'agentic';
export type ProcessKind = 'dots' | 'template' | 'reasoning';

export interface RunOptions {
  mode: ExecutionMode;
  think: boolean;
  web: boolean;
  rewrite: boolean;
}

export function processKindOf(o: Pick<RunOptions, 'mode' | 'think'>): ProcessKind {
  if (o.mode === 'agentic') return 'reasoning';
  return o.think ? 'template' : 'dots';
}
```

强制不变量：



```
agentic → think=true
agentic + think=false → 400 INVALID_RUN_OPTIONS
rag + think=false → processKind=dots
rag + think=true  → processKind=template
agentic           → processKind=reasoning
```

API 不得把 `mode` 和 `think` 合并，不得根据 think 猜 mode，不得把非法 Agentic+false 静默改成 true。

### 3.2 Run 与队列快照

`RunRecord`、`QueuedMessage` 和消息发送快照都至少包含：



```
interface RunSnapshot {
  runId: string;
  conversationId: string;
  clientMessageId: string;
  mode: ExecutionMode;
  think: boolean;
  web: boolean;
  rewrite: boolean;
  kbIds: string[];
  documentIds: string[];
  query: string;
  attachments: AttachmentSnapshot[];
  configVersion: number;
  indexVersions: string[];
  promptVersion: string;
  narrativeVersion: string | null; // RAG template 必填，其余为 null
}
```

入队后快照不可变。composer 后续切换只影响下一次发送。重试创建新 runId 和新 clientMessageId，复制原 mode/think，不复用旧终态。

### 3.3 RunPayload 扩展

保留 02 契约中的 `trace/query/retrieval/generation/stages/hits/error`，新增：



```
interface RunPayload {
  // 既有字段保持不变
  mode: ExecutionMode;
  think: boolean;
  processKind: ProcessKind;
  narrativeVersion: string | null;
  agentic: AgenticTrace | null; // RAG 必须为 null
}

interface RunExecutionMetrics {
  retrievalAttempts: number;
  agentToolCalls: number;
  selfCheckCount: number;
  reasoningEventCount: number;
  reasoningMs: number | null;
}
```

RAG 知识问答：`retrievalAttempts=1`、`agentToolCalls=0`、`selfCheckCount=0`、`agentic=null`。RAG direct：`retrievalAttempts=0`。RAG 的 deterministic gate 不计入 selfCheck。

## 4. RAG 执行器契约

### 4.1 固定计划



```
interface FixedRetrievalPlan {
  planId: string;
  route: 'direct' | 'knowledge' | 'web' | 'mixed';
  rewrittenQuery: string | null;
  kbIds: string[];
  documentIds: string[];
  indexVersions: string[];
  channels: Array<'knowledge' | 'web'>;
  retrieval: {
    bm25: boolean;
    vector: boolean;
    rrfK: number;
    finalK: number;
    hybrid: number;
    threshold: number;
    rerank: number;
  };
  createdAt: string;
}
```

`fixed-plan.ts` 只根据发送快照和确定性规则创建一次计划。RAG 执行期间不得修改 `route/channels/indexVersions`，不得根据结果添加 attempt。

### 4.2 状态机



```
accepted
  → preparing
  → analyzing
  → rewriting?（rewrite=true，最多一次）
  → retrieving（FixedRetrievalPlan 一次）
  → fusing → reranking? → selecting_evidence
  → generating
  → validating_citations
  → ok | degraded | err | stopped
```

规则：



1. `direct` 从 analyzing 直接进入 generating。

2. 知识检索内部 BM25/Vector 是两个通道，不算两个 attempt。

3. D-25 若批准，mixed 的 KB/Web 在初始计划中各至多一次；未批准前只实现 KB。

4. evidence gate 只输出 pass/degraded/blocked 和证据信息，不能触发 recovery。

5. 空召回：没有 evidence 时不调用 “基于证据作答” 的生成 prompt；返回明确无证据状态或配置允许的受限答复，禁止编造。

6. 引用验证只做语法、ID 唯一映射、顺序和文本锚点检查；不做 Agentic 语义自评。

7. 所有 stage 即使 skipped 也有真实原因和 0 / 实际耗时，不能用 Demo 假时间。

### 4.3 保留与删除的原算法

保留：真实 BM25 / 向量适配、RRF/fusion、确定性重排与可选 CE、证据 policy、context builder、版本化 retrieval metadata、流式生成和引用映射。

删除 / 禁用：RAG 的 evidence-driven recovery、动态 planner、重复转发 stage、静态假 CE、reference 文件名 LIKE 分类、旧 debug/mock fallback。

## 5. 过程投影与 UI 契约

### 5.1 Composer 控件

新增 `ModeSwitch`，位于 Demo composer 工具区、`btnThink` 前，使用现有 `.tool` 控件的高度、边框、字号、间距、图标和 focus-visible 风格。不得另创 segmented 主题。



* RAG：`modeSwitch` 显示 RAG；`btnThink` 保留，可按 Demo 原交互切换。

* Agentic：`modeSwitch` 显示 Agentic；可切换的 `btnThink` 从 DOM/Tab 顺序移除，原位置渲染非交互 `ThinkLockedStatus`：“深度思考・始终开启”。

* Agentic 切换时显示 Demo toast，过程区副标题展示 “多轮检索与校验可能耗时较长”。

* 活跃 run 的过程区由 run 快照渲染，不能跟随 composer 的即时开关变动。

### 5.2 RAG + think=false：三点状态

使用真实 Demo `.dots` 的三个 `<span>` 和既有动画：



```
accepted / retrieving / generating + 尚无 answer.delta
  → ThoughtPlaceholder（三点，aria-label="正在生成回答"）
首个可见 answer.delta
  → 卸载 ThoughtPlaceholder，显示 answer
run.stopped/run.failed 且尚无 answer.delta
  → 卸载三点，显示真实停止/失败
```

三点不是 run stage，不持久化为思考内容，不具有最短展示时长。真实检索工具、hits、gate 和错误仍按实际事件显示。历史终态不显示永久三点。

### 5.3 RAG + think=true：模板过程



```
interface ProcessNarrative {
  narrativeId: string;
  narrativeVersion: string;
  spanId: string;
  kind: 'template';
  text: string;
  facts: {
    route?: string;
    candidateCount?: number;
    keptCount?: number;
    gate?: GateStatus;
    documentNames?: string[];
  };
}
```

`process-narrative.ts` 是纯函数：真实 span + facts + narrativeVersion → 确定文本。它不得调用 LLM，不得修改 run 事实，不得生成未执行动作。

服务端在对应真实 stage 完成后写入 `process.narrative`；前端以 Demo 的流式排版展示该真实模板事件。重连使用持久化事件，不重新随机生成。模板只能描述当前已经发生的阶段，未来时只允许描述固定计划的下一步，不得声称已完成。

### 5.4 Agentic：真实思考与工具



```
interface ReasoningRecord {
  reasoningId: string;
  spanId: string;
  node: 'plan' | 'observe' | 'check' | 'repair' | 'answer_check';
  text: string;
  source: 'model_stream' | 'structured_rationale';
  model: string;
  promptVersion: string;
  inputDigest: string;
  startedAt: string;
  completedAt: string | null;
}

interface AgenticTrace {
  plans: PlanRevision[];
  reasoning: ReasoningRecord[];
  actions: ToolAction[];
  checks: SelfCheckResult[];
  sources: SourceAssessment[];
  finalVerdict: 'pass' | 'degraded' | 'blocked';
}
```

`source='model_stream'` 表示 provider 实际返回的 reasoning/rationale 流；`structured_rationale` 表示规划器或校验器在真实节点中生成并流式返回的可见 rationale。二者都必须绑定模型、PromptVersion、inputDigest 和真实 span。

禁止前端本地生成 Agentic reasoning，禁止把 RAG 模板改 `kind='reasoning'`，禁止在 observation 前生成 “工具已经证明” 的结论。

UI 使用 Demo 的 process steps、思考流、工具参数 / 结果、hits、耗时和展开 / 折叠，不增加另一套 Trace 外观。

## 6. Agentic 执行与自我校验 Spec（当前冻结）

### 6.1 执行规则



1. 进入执行器前验证 `mode=agentic && think=true`。

2. 每次规划产生 `PlanRevision`，包含目标、下一步、依据 span、预算和与上一版差异。

3. 只有注册工具 `knowledge_search/web_search/web_extract` 可调用；参数先验证，再执行。

4. `knowledge_search` 重新查询当前 IndexVersion；不是筛选旧候选。

5. 每次工具返回形成 observation，真实保存参数摘要、结果、错误和耗时。

6. 每次 check 评估证据覆盖、claim 支持、来源权威性、独立性、时效性和冲突。

7. 只有 check 提出不同且有依据的动作，且预算足够，才允许 repair/replan。

8. 最终答案生成后必须执行 answer claim self-check；未通过可修正一次或按明确 budget 修正，仍失败则降级披露，不能输出 “校验通过”。

### 6.2 来源与校验类型



```
interface SourceAssessment {
  sourceId: string;
  url: string;
  canonicalUrl: string;
  publisher: string | null;
  sourceType: 'official' | 'primary' | 'secondary' | 'unknown';
  authorityTier: 'A' | 'B' | 'C' | 'unrated';
  publishedAt: string | null;
  fetchedAt: string;
  freshness: 'current' | 'stale' | 'unknown';
  independenceGroup: string;
  supportsClaimIds: string[];
  conflictsWith: string[];
  reason: string;
}

interface SelfCheckResult {
  checkId: string;
  spanId: string;
  claimIds: string[];
  unsupportedClaimIds: string[];
  citationErrors: string[];
  requiredIndependentSources: number;
  independentSourceCount: number;
  authorityCoverage: number | null;
  unresolvedConflictIds: string[];
  verdict: 'pass' | 'degraded' | 'blocked';
  recommendedAction: 'answer' | 'repair' | 'stop';
}
```

权威性不得由 LLM 随意打分。domain/source policy 决定 tier，canonical URL/publisher/ 转载关系决定 independenceGroup，publishedAt/fetchedAt 决定 freshness；LLM 只判断内容是否支持 claim，并给出可核对 rationale。

需要实时性或权威来源的 claim，默认要求至少两个独立来源；具体数量可配置并写入快照。不足时 verdict=degraded，答案必须披露，不能为了达标把同一来源的多个 URL 算作多源。

## 7. NDJSON 与持久化事件

沿用现有 envelope：`v/runId/seq/type/occurredAt/data`，seq 单调递增，终态互斥，DB 为最终校准。



| 事件                                        | RAG dots                     | RAG template | Agentic | 说明                                |
| ----------------------------------------- | ---------------------------- | ------------ | ------- | --------------------------------- |
| `run.accepted`                            | 是                            | 是            | 是       | 固化 mode/think/config/index/prompt |
| `stage.*`                                 | 是                            | 是            | 是       | 只表示真实阶段                           |
| `process.narrative`                       | 否                            | 是            | 否       | 固定模板，引用真实 span/facts              |
| `reasoning.started/delta/completed`       | 否                            | 否            | 是       | 真实模型节点输出                          |
| `plan.created/revised`                    | 否                            | 否            | 是       | 真实计划版本                            |
| `tool.requested/started/completed/failed` | 固定检索可映射 stage，不冒充 Agent tool | 同左           | 是       | Agentic 动态工具调用                    |
| `retrieval.completed/hits`                | 是                            | 是            | 是       | 真实检索事实                            |
| `check.completed`                         | deterministic gate 用 stage   | 同左           | 是       | Agentic 自我校验                      |
| `answer.delta`                            | 是                            | 是            | 是       | 唯一最终回答正文流                         |
| `heartbeat`                               | 是                            | 是            | 是       | 不携带伪进度                            |
| `run.completed/failed/cancelled`          | 是                            | 是            | 是       | 三选一                               |

`reasoning.delta` 和 `answer.delta` 使用不同 channel，前端不得混写。思考文本的 visible copy 保存与答案分开。事件 payload 中的 tool args 必须脱敏，禁止密钥、完整附件隐私或 provider 原始敏感响应进入 RunTrace。

停止顺序：写 cancel request → abort provider/tool → 保留已持久化事件 → 未完成 span=cancelled → run.cancelled。刷新恢复以 DB/event seq 为准。

## 8. API 增量契约

### 8.1 发送与排队



```
POST /api/conversations/:id/messages
Idempotency-Key: <uuid>
```



```
{
  "clientMessageId": "uuid",
  "query": "…",
  "mode": "rag",
  "think": false,
  "web": true,
  "rewrite": false,
  "kbIds": ["…"],
  "documentIds": ["…"],
  "attachments": [],
  "clientConfigVersion": 12
}
```



* 缺少 mode/think 时服务端按显式 API version 默认值处理并返回实际快照；前端必须总是显式发送，不能依赖隐式默认。

* `mode=agentic&think=false` 返回 400，错误码 `INVALID_RUN_OPTIONS`。

* 活跃时返回 202 queue 快照； queued item 同样保存 mode/think。

* run、history、trace 和 queue 响应都返回 mode/think/processKind。

### 8.2 其他 API

02 中会话、queue、文档、run、KB、配置、Provider、Prompt、评测、成本和 Console API 保留。任何 Demo 扩展字段不能因双模式重构被删除。

## 9. TDD 总体规则

### 9.1 每个行为的 RED→GREEN→REFACTOR



1. 测试 owner 从 PRD/SPEC ID 写一个可执行测试。

2. RED 必须是有效断言失败或明确的未实现契约，不接受语法错误、错误 import 或环境崩溃冒充 RED。

3. 保存测试命令、失败断言、commit SHA 和环境信息为 CI artifact。

4. 实现 owner cherry-pick / 合并测试提交，只写让测试通过的最小实现。

5. GREEN 后运行相关模块回归、lint、typecheck 和 coverage。

6. REFACTOR 只能在测试保持绿色时进行；结构调整另做行为 fixture 对照。

7. 禁止通过删断言、放宽正确断言、硬编码 fixture 或 mock 核心被测逻辑变绿。

8. 修改已评审测试必须由测试 owner 和集成 owner 说明原因并 review。

主分支只合并 “测试 + 实现 + 证据” 整体绿色的 PR；失败 RED 证据在功能分支 / CI 保存，不让 main 长期处于红色。

### 9.2 测试分层



* 单元：fixed plan、模式不变量、模板、fusion、gate、引用、budget、authority policy。

* 合同：API schema、NDJSON 顺序、RunPayload、DB 守恒和终止状态。

* 集成：Postgres/pgvector、Redis/BullMQ、真实工具 adapter；外部 Web 用录制 fixture，另有不频繁的真实 smoke。

* 组件：ModeSwitch、ThinkLockedStatus、三点、过程投影、QueueDock、RunTimeline。

* E2E：发送→流→停止→恢复→历史→证据；RAG 与 Agentic 分报告。

* 视觉：真实 Demo 基线与 Vue 页面在固定环境的截图 diff。

* 架构：RAG 不 import Agent；client 不跨 feature 直接读其他 store；RAG 路径无 recovery。

覆盖率遵循 CODEGEN\_RULES 最低要求；模式组合、终止状态、权限 / 范围、引用映射和 run 守恒分支必须 100% 覆盖，不能只靠总行数。

## 10. 当前 RAG 必过测试清单



| 测试 ID    | 对应需求         | 核心断言                                        |
| -------- | ------------ | ------------------------------------------- |
| MODE-001 | 双控件          | rag+false→dots；rag+true→template            |
| MODE-002 | Agentic 强制思考 | agentic+false 返回 400；UI 无关闭入口               |
| MODE-003 | 快照隔离         | 活跃 / 排队 run 不随 composer 切换                  |
| MODE-004 | 架构隔离         | RagRunExecutor 不 import Agent/recovery      |
| RAG-001  | 固定计划         | 同一输入快照只创建一次计划                               |
| RAG-002  | 单 attempt    | 知识问答 attempts=1，BM25/Vector 不重复计数           |
| RAG-003  | rewrite      | 最多改写一次，不增加 attempt                          |
| RAG-004  | 空召回          | 不二次检索、不伪造证据、不无条件生成事实答案                      |
| RAG-005  | 跨 KB         | 只访问授权 KB/document/revision/indexVersion     |
| RAG-006  | 配置边界         | topK/rrf/hybrid/rerank 真实生效并固化              |
| RAG-007  | 引用           | 非法 cite 被标记，正文与 hits 同一证据表                  |
| RAG-008  | 流终态          | seq 连续，终态互斥，重连不重复                           |
| RAG-009  | 停止           | abort 真实调用，保留部分回答，状态 stopped                |
| RAG-010  | 队列           | 同会话串行、FIFO、插队只改队列、不重复 dispatch              |
| PROC-001 | 三点出现         | RAG false 且无 answer token 时只有三点，无伪 CoT      |
| PROC-002 | 三点消失         | 首个 answer.delta 后立即卸载，无最短假时长                |
| PROC-003 | 三点异常         | stop/error 无 token 时不无限加载                   |
| PROC-004 | 模板事实         | 模板每个数字 / 动作均有 span/facts 支持                 |
| PROC-005 | 模板回放         | 同 run 实时与历史文本一致，narrativeVersion 固定         |
| PROC-006 | 通道隔离         | reasoning/template 不进入 answer；answer 不进入思考区 |
| UI-001   | Demo 视觉      | 既有区域 computed style 与截图基线通过                 |
| UI-002   | 模式控件         | 新控件与 Demo 控件尺寸 / 焦点 / 响应式一致                 |
| UI-003   | Agentic 状态   | 强制思考状态、长耗时提示、停止入口可见                         |
| E2E-001  | RAG 全链       | 上传→索引→检索→流→引用→trace→历史                      |
| E2E-002  | 删除 / 重建      | revision 与 run 快照可复现，旧证据不错绑                 |

Agentic 的行为测试在 Agentic lane 启动时才转为可执行 RED；当前仅保留合同 fixture 和 Spec 示例，不在 main 添加长期 skip 的失败测试。

## 11. Agentic 后续必过测试



* 真实 reasoning 事件绑定 plan/check span，非模板、非前端生成。

* 工具参数、observation、错误和耗时完整，未调用工具时无成功文案。

* 自我校验能发现无支持 claim，并触发有效修正或真实降级。

* 同 publisher/canonical/ 转载 URL 不算独立多源。

* 实时问题无 Web / 无新数据时明确 unavailable/degraded。

* 权威性不足、来源过期、来源冲突均有可见状态，不能静默通过。

* budget、duplicate action、no tool call、stop、provider error 均可终止并回放。

* reasoning 与 answer 分流，长耗时提示使用真实 elapsed，无假 ETA / 百分比。

## 12. 需求→Spec→测试→代码追踪

每个 PR 必须填写追踪表，不允许只写 “完成 RAG”。



| PRD           | SPEC        | 测试                    | 主要实现 owner            |
| ------------- | ----------- | --------------------- | --------------------- |
| PRD-RAG-01/02 | §4、§5、§7    | MODE-001、PROC-001～006 | rag-backend + demo-ui |
| PRD-RAG-03/04 | §4          | RAG-001～007           | rag-backend           |
| PRD-RAG-05/06 | §7～§10      | RAG-008～010、E2E-001   | rag-backend           |
| PRD-RAG-07    | §3、§7       | RAG-007、UI-001        | rag-backend + demo-ui |
| PRD-AGT-01    | §5.1、§5.4   | MODE-002、UI-003       | demo-ui               |
| PRD-AGT-02    | §5.4、§6、§11 | Agentic lane 启动后激活    | agentic-backend       |

每次合并必须附：需求 ID、测试 ID、旧→新模块映射、RED/GREEN CI 链接、UI 前后截图（如涉及）、回滚点和人工 review 结果。

## 13. 验收门



* **G-CONTRACT**：PRD/SPEC/ 字段 / API / 事件 / 测试 ID 一致，用户 review 通过。

* **G-RED**：RAG 测试全部建立，RED 原因有效，fixture 可重复。

* **G-RAG-CORE**：RAG-001～010、PROC-001～006 全绿，架构隔离通过。

* **G-RAG-UI**：UI-001～003、E2E-001～002、视觉 review 通过。

* **G-RAG**：迁移 ledger、覆盖率、回归、回滚、已知差异齐全，用户宣布 RAG 校验完成。

* **G-AGENTIC-START**：用户明确批准后，才激活 Agentic 实施与 Worktree。

文档通过 G-CONTRACT 不等于代码通过 G-RAG。

## 14. 外部开发 Worktree 规范入口

外部多 Agent 协作的权威手册是 `07-外部多Agent开发与Git-Worktree规范.md`，本 SPEC 不另建一套不同流程。当前只允许 `contracts / tdd-rag / rag-backend / demo-ui` 四个功能 lane 加 main integration；Agentic lane 在 G-RAG 后另行批准。

不可简化的集成约束：



* 共享类型集中在 `apps/share-type`，Contract Owner 独占。

* Test Owner 先产生有效 RED，Backend/UI cherry-pick 对应测试提交后实现 GREEN。

* main 只接收包含测试、实现和证据的绿色 PR，不直接推 main。

* 每个 Worktree 独立 node\_modules、数据库、队列 prefix、端口和浏览器输出。

* 目录所有权、未来初始化命令、PR 模板、环境登记和清理权限以 07 为准。

本轮只编写规范，未实际创建上述目录、分支或 Worktree。