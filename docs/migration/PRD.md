# Kore-Rag 产品需求文档（PRD）

版本：v3.1-review.1  
日期：2026-11-22  
状态：已按用户最新决定规范化，待最终文档 review；未开始开发  
权威关系：产品需求以本文为准；技术实现以 `SPEC.md` 为准；专项附件不得与二者冲突。

## 1. 文档语言与已确认决策

“必须/不得”是验收硬条件，“应该”是需要说明例外的推荐条件，“可以”是允许扩展。

本轮用户已经明确，以下不是待讨论方向，而是项目基线：

1. **UI 布局、样式和既有交互完全按照真实 `koreai-app.html`。** 本条覆盖最早“样式完全大改”和旧文档的“重新设计 tokens”。新增独立模式控件是用户指定的功能扩展，必须复用 Demo 视觉语言。
2. **RAG / Agentic 是独立模式切换；深度思考是另一个控件，二者不得合并。**
3. RAG 允许开启或关闭深度思考：开启时使用伪思考 CoT；关闭时只显示三个抖动点，直到真实回答文本出现。
4. Agentic 强制开启深度思考，不提供关闭入口；真实思考文本和工具调用都必须展示，并明确提示复杂任务可能耗时较长。
5. 原 TODO 项目已有 Agentic 方向；**当前工程优先级是先把 RAG 主链路通过 TDD 校验完整**，Agentic 先冻结 Spec，不以未完成的 Agentic 阻塞 RAG 验收。
6. 后续正式迁移允许多个外部开发 Agent 使用 Git Worktree；必须遵循 `SPEC.md` 与外部开发规范的所有权、隔离和集成规则。
7. 原项目 admin/workspace 双壳不迁移，技术栈保持不变。

“伪思考”只描述 RAG 的展示方式，不允许伪造检索、工具、来源、指标、校验结果或执行耗时。“真实思考文本”必须来自 Agentic 实际规划、观察评估、自我校验或修正节点，不得用模板冒充。

## 2. 产品目标

Kore-Rag 是一个证据驱动的 RAG 工作台，目标是把 Mustfollow-prompt 中有价值的文档、检索、生成和 Agent 能力，以清晰、可测试、可 review 的结构接入用户已经制定的 Demo。

产品必须同时支持：

- 需要快速、稳定、可预测结果的固定 RAG 问答。
- 需要多轮检索、工具调用、自我校验和实时权威来源核验的 Agentic 问答。
- 对每次运行进行证据查看、链路追踪、指标评测、版本复现和成本核对。

三种展示状态必须严格区分：

| 模式与开关 | 过程区表现 | 内容来源 |
|---|---|---|
| RAG + 深度思考关闭 | 三个抖动点；首个真实 answer token 后消失 | 仅加载状态，不生成思考叙述 |
| RAG + 深度思考开启 | Demo 风格的伪 CoT、阶段、耗时 | 真实执行事实 + 固定模板 |
| Agentic（深度思考强制开启） | 真实思考文本、计划、工具、观察、校验、修正、耗时 | 真实模型节点和工具事件 |

## 3. 最终范围与当前优先级

### 3.1 最终产品范围不缩水

- 对话：会话、消息、附件、`@` 文档、独立模式切换、深度思考、联网许可、查询改写、流式回答、停止、重试、反馈、排队/插话、证据、过程展示。
- 知识库：KB、文档、上传、解析、分块、命中测试、revision、回收站、重建、文档统计。
- 链路追踪：run、span、检索 hits、证据、思考与工具轨迹、答案、JSON、重跑、停止记录。
- 设置：全局/KB 配置、dirty diff、联动预览、保存与回退。
- KoreConsole：总览、活动、待办、任务、报告、Case、配置、索引、Prompt、数据集、文档库、成本、单价。

### 3.2 当前里程碑只锁定 RAG 主链路

当前 RAG 完成门包括：

1. 文档→索引版本→固定检索→证据选择→流式回答→引用→RunTrace→历史回放。
2. `mode='rag'` 时无论深度思考开关如何，都绝不进入 Agent 规划、动态工具选择或自主多轮恢复。
3. RAG 开启思考时，伪 CoT 与真实执行事件一致；关闭时，三点占位与回答到达时序正确；历史与实时投影一致。
4. 停止、失败、空召回、删除文档、跨 KB、配置变化、排队和刷新均有 TDD 证据。
5. Demo 的对话 UI 在约定浏览器、字体和 viewport 下通过视觉与交互对照；新增模式控件单独验收。

Agentic 的评测、权威来源策略和真实多轮执行可以复用当前契约，但**未完成 RAG G-RAG 门前，不把 Agentic 功能标记为完成，也不允许其未来测试阻塞当前主分支**。

## 4. 模式与输入区需求

### 4.1 两个独立控件

| 控件 | 可选状态 | 必须行为 |
|---|---|---|
| 新增 `modeSwitch` | `rag` / `agentic` | 切换下一次发送的执行模式；在 Demo composer 工具区使用同一按钮、边框、字号、间距和焦点风格 |
| 保留 `btnThink` | RAG 下开/关 | RAG 下显示并可切换；开启伪 CoT，关闭三点占位 |
| Agentic 思考状态 | 强制开启 | 切换 Agentic 后隐藏可切换的 `btnThink`，原位置展示不可交互的“深度思考 · 始终开启”状态；不得出现关闭按钮 |
| `btnWeb` | 开/关 | 是联网许可，不是“每次必须联网”，也不是模式切换器 |
| `btnRewrite` | 开/关 | 控制检索前改写；RAG 最多一次，Agentic 按计划并受预算限制 |

`mode` 与 `think` 必须在发送时分别固化进 run/queue 快照：

```text
mode='rag',     think=false → 固定 RAG + 三点占位
mode='rag',     think=true  → 固定 RAG + 伪 CoT
mode='agentic', think=true  → 真实 Agentic + 真实思考/工具展示
mode='agentic', think=false → 非法组合，API 返回 400，不得静默修正
```

从 RAG 切到 Agentic 时，前端应把 composer 的 think 快照置为 true；切回 RAG 时恢复该会话上一次 RAG think 偏好。活跃或排队 run 的 mode/think 不随 composer 后续切换而改变。

### 4.2 RAG 固定执行模型

知识类问题的 RAG 主路径：

```text
prepare
  → fixed_query_analysis
  → optional_single_rewrite
  → single_fixed_retrieval_plan
  → BM25 + Vector → fusion → optional rerank
  → evidence selection / deterministic gate
  → grounded answer stream
  → syntactic citation validation
  → persist
```

硬性约束：

- 每个 run 只有一份创建时确定的 `FixedRetrievalPlan`。
- 知识库检索最多一个 attempt；改写不等于第二次检索。
- 不根据 gate 结果自动生成新计划、追加第二轮或选择新工具。
- 空召回或证据不足时直接产生真实的受限回答/拒答，不能假装完成补证。
- gate 在 RAG 中只是确定性证据质量与覆盖信息，不称为“模型自我校验”。
- 引用校验在 RAG 中只验证 ID、顺序、映射和文本锚点，不称为语义自我修正。
- 寒暄等 direct route 可以不检索；知识问题不得绕过固定检索管线。

### 4.3 RAG 的 Web 边界（推荐方案，G0 复核）

- `web=false`：固定计划只含知识库。
- `web=true`：deterministic router 可以在**初始计划中**选择 knowledge、web 或 mixed；每个被选中通道最多执行一次，mixed 可并行，随后统一融合。
- 初始计划执行完后，不得因为结果不足再追加 Web 或 KB；这种动态补证只属于 Agentic。
- RAG 的 Web 结果不得宣称“权威、多源交叉验证通过”；这些结论需要 Agentic 的来源策略和自检。

当前 G-RAG 必须先通过 KB-only 全部用例，再分别通过固定 web、fixed mixed 的契约用例，才算完整。

### 4.4 Agentic 真实执行模型

```text
prepare
  → planner（真实思考文本 / plan）
  → action（真实工具调用）
  → observation（真实工具结果）
  → evidence / authority / corroboration check（真实校验文本）
  → sufficient? ─ yes → generate → answer claim self-check → persist
       │
       no + budget + different plan
       ↓
     revise plan → next action
```

必须真实记录并展示：

- 规划与校验节点实际产生的思考文本、计划版本和计划差异。
- 工具名、参数、调用状态、结果、错误、耗时和预算消耗。
- 证据覆盖、答案 claim 支持、来源权威性、来源独立性、时效性和冲突。
- 每次自我校验的结论及依据；未通过后的修正动作，或无法修正时的明确降级。
- 停止原因：充分、预算耗尽、重复动作、无合法工具、无结果、冲突未解决、取消或错误。

Agentic 思考文本按真实 `reasoning` 事件流式显示，并与对应 plan/action/check span 关联。它可以是对当前节点输入、观察和决策的实际模型 rationale，但不得由前端补写，不得用 Demo 预写文案替代，也不得在工具尚未返回时声称已观察结果。

## 5. 三种过程展示状态

### 5.1 RAG + 深度思考关闭

- 过程思考区域只显示 Demo 已有 `.dots` 风格的三个抖动点，提供“正在生成回答”的无障碍文本。
- 不生成、不持久化伪 CoT，不显示“分析完成/已理解问题”等虚构叙述。
- 真实检索工具与证据仍可按 Demo 过程区展示；三点只替代思考文本，不隐藏真实工具状态。
- 第一个可见 `answer.delta` 到达后立即移除三点，不设置最短伪思考时间。
- 若没有 answer token 就停止/失败，三点替换为真实停止/失败状态，不得无限抖动。
- 历史回放不重现无意义的永久加载；按终态显示真实过程与结果。

### 5.2 RAG + 深度思考开启

每个伪 CoT 片段必须能从以下事实生成：route、KB/document scope、rewrite/web、实际 stage、候选数、保留数、gate、错误、文档名、query、固定计划和停止状态。

推荐形式：

```text
固定流程 · 单次知识库检索
已检索 2 个知识库，获得 24 条候选，保留 4 条证据。
证据覆盖不足，本次不再追加检索，将明确说明缺失范围。
```

禁止无依据的“我判断/我决定/补充检索完成/多源核验通过”，禁止用随机 timer 控制文字、候选数、耗时或成功结论。

RunSpan/RunPayload 保存真实执行事实；RAG narrative 是由事实和 `narrativeVersion` 生成的确定性视图，不另建第二份执行事实。同一 run 的实时和历史叙述必须一致。

### 5.3 Agentic + 强制深度思考

- 思考流和答案流分离：`reasoning.delta` 只进入过程区，`answer.delta` 只进入最终回答。
- 工具调用按实际发生顺序展开；思考文本、plan、action、observation、check 有稳定 ID 可相互定位。
- 重连后根据持久化事件和 DB 状态恢复，不能用前端 timer 补演思考。
- 停止后保留已经产生的真实思考与工具记录，未完成的 span 标为 cancelled/degraded，不得显示成功。

## 6. Agentic 长耗时体验

切换到 Agentic 时必须：

1. 立即通过 Demo 现有 toast/状态区提示“Agentic 模式已开启，深度思考与多轮检索可能耗时较长”。
2. 在不可交互的深度思考状态旁提供同风格长耗时提示，不新增大型 banner 或改变 Demo 主布局。
3. 过程区展示真实当前阶段、已用时间、已执行 attempt/tool 次数和剩余预算；不展示伪造百分比或 ETA。
4. 停止按钮全程可用；停止后保留已产生答案、思考、工具结果和真实停止 run。
5. 排队与插话仍可使用，但新任务只在当前 run 终态后执行。
6. 页面切走、刷新后恢复真实状态；心跳和阶段状态与答案流分离，不能把“等待中”误判为完成。

## 7. UI 基线与指定扩展

### 7.1 唯一来源

唯一视觉与既有交互来源：

`C:\Users\123\WorkBuddy\2026-11-13-00-32-07\koreai-app.html`

必须以其**最终 CSS 层叠后的 computed style 和实际交互**为准，不能只读取文件第一组 `.app` 规则，也不能用旧规格声明覆盖 HTML。

已核实的样式锚点包括：

- `--bg:#fbfbfc`、`--panel:#ffffff`、`--side:#f6f7f9`。
- `--t1:#202a30`、`--accent:#176b75`、`--r2:6px`、`--r4:12px`。
- 最终主壳规则包含 236px 展开侧栏、64px 折叠轨道；KoreConsole 使用自己的 `#kc-root` 壳。
- 消息内容 `.wrap` 最大宽度 728px，过程区、QueueDock、证据浮层和 sheet 均有专门布局与动效。

这些锚点用于校验，不意味着可以用摘要替代完整 Demo。完整 DOM 区域、CSS 最终层叠、媒体查询和状态交互必须逐区映射。

### 7.2 必须一致与允许新增

- 既有布局、样式、交互、页面、字段和 KoreConsole 功能均按 Demo 还原。
- 唯一明确新增的 composer 控件是 RAG/Agentic 模式切换及其 Agentic 强制思考状态；视觉必须复用现有控件语言，位置与响应式纳入 review。
- RAG 三点占位复用 Demo `.dots`；Agentic 长耗时提示复用 toast、help 和过程摘要，不另创主题。
- 不得通过新增功能趁机改变其他布局、颜色、间距或交互。

### 7.3 不能照搬的实现

- `mockSSE`、`Math.random()` 业务值、静态答案、伪 RRF/CE、假进度、假成本、假错误栈。
- Demo 中 `think` 只切换状态、却仍由 `startGen()` 播放固定模拟思考的 mock 行为。
- 通过全局 DOM 脚本维持业务状态、localStorage 中的 provider key、已被 `#kc-root` 接管的旧四 tab 原型。

Vue 3 可以重组模板和 CSS 以符合工程规范，但最终 computed style 和既有交互不得因此偏离。允许抽取 Demo 静态 CSS/SVG 作为初始参照，禁止引入 mock 执行脚本。

### 7.4 视觉与交互验收

- 基线浏览器、版本、操作系统、字体、deviceScaleFactor 和 viewport 在 P1 固定。
- 至少覆盖 1440×900、1280×720、820px 临界宽度及 Demo 已定义的移动断点。
- 覆盖默认、RAG 思考开/关、Agentic 强制思考、hover、focus、展开、流式、长文本、停止、错误、空状态、队列、弹窗和 Console 各页。
- 固定环境截图 diff 建议初始 `maxDiffPixelRatio≤0.002`；任何非抗锯齿差异必须人工确认。
- 焦点、键盘、滚动、模式切换、按钮可见性、事件顺序和真实数据状态必须另有交互测试。

## 8. 指标与扩展功能

- Demo 十一项指标、权重、字段和扩展页面保持；真实计算与 null 口径见 `06-指标口径与验收基线.md`。
- 新增 mode/think 字段和 Agentic 扩展指标，不改变十一项权重，除非另行 ADR 和用户 review。
- RAG 知识问答必须满足 `retrievalAttempts=1`、`agentToolCalls=0`、`selfCheckCount=0`；direct route 的 retrievalAttempts 为 0。
- RAG 另统计 think 开关、伪 CoT 事实一致率、三点到首 token 的退出正确率。
- Agentic 新增真实执行指标：reasoning 事件数、plan/repair 次数、self-check 通过率、权威来源覆盖率、独立来源 corroboration、未解决冲突率、真实推理执行耗时。
- 所有 mock 展示数字都不是验收目标。

## 9. 当前验收用户故事

| ID | 用户故事 | 必须结果 |
|---|---|---|
| PRD-RAG-01 | RAG 下关闭深度思考 | 只有三点思考占位，真实回答首 token 后消失，不生成伪 CoT |
| PRD-RAG-02 | RAG 下开启深度思考 | 固定一次检索计划，显示与真实事实一致的 Demo 风格伪 CoT |
| PRD-RAG-03 | RAG 开启查询改写 | 最多改写一次，仍只有一个 KB retrieval attempt |
| PRD-RAG-04 | 知识库没有证据 | 不追加第二轮，明确不足，不编造补证或答案 |
| PRD-RAG-05 | 生成中停止 | 真实请求取消，保留已有文本，run=stopped，历史一致 |
| PRD-RAG-06 | 排队/插话并刷新 | 顺序及 mode/think 快照不变，不重复发送或并发执行同会话 run |
| PRD-RAG-07 | 查看引用和 Run | 引用、hits、span、答案、耗时来自同一 run，无模拟数字 |
| PRD-AGT-01 | 切到 Agentic | 深度思考强制开启且无关闭入口，展示长耗时提示 |
| PRD-AGT-02 | Agentic 正式运行 | 思考文本与工具调用真实、可追踪、可停止；当前阶段只冻结 Spec，不冒称已完成 |

## 10. 外部开发目标与非目标

外部开发必须支持多个 Agent 在隔离 Git Worktree 中按 TDD 迁移，契约、测试、实现和 review 可追踪。该要求不属于 Kore-Rag 产品内部 Agent 功能。

当前不做：

- 重新设计一套视觉主题。
- 在 RAG 中实现自主规划、多轮补证或权威性自我校验。
- 用模板、预写文本或假工具冒充 Agentic 真实思考。
- 在本轮创建 Kore-Rag、执行 migration、编写业务代码或实际创建 Git Worktree。
- 把文档完成等同于实现和测试完成。

仍需 G0 最终确认：

- D-13：上传上限 20MB→Demo 50MB。
- D-14：Demo 综合分归一化常数只用于展示，发布阈值由真实基线确定。
- D-25：本文 4.3 的 RAG 固定 Web/mixed 语义。

除上述待定项外，本文所列最新控件、模式与 UI 决策已作为规范写入；后续任何变更必须先提交变更说明并经用户 review。
