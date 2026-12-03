# HANDOFF — Kore-Rag 迁移项目交接文档

**面向对象**：接手的 AI agent（含首次进入本项目的会话）。

**性质**：状态快照 + 权威文档指针 + 独立复核方法。**不复述规则正文**（用户明确要求：规则在 `docs/migration/`，不要另写一份）。

**生成**：2026-11-23 22:10 GMT+8，基于当时的真实 git / 文件状态。

**最近状态更新**：2026-12-03，主线已收口到完整检索执行阶段；具体 HEAD 以 `git log -1` 为准。下方“当前用户视角状态”是本次核对结果，旧的三句话现状保留为历史快照。

**Orca 接手基线（2026-12-03）**：

- `main`、`integration-lane` 与四个功能 lane 已对齐到同一个提交，功能 lane 工作区干净。
- 真实 PG 检索入口走完整 `RetrievalExecutionStage`；普通 RAG 不接 Agent 补证，Agent 补证仍留在未接线的扩展阶段。
- 唯一未决的是参考召回/上下文补位与 `06` 二通道漏斗指标的口径冲突，已在 `docs/migration/PIPELINE-MIGRATION-DEVIATIONS.md` 登记为待裁决。
- 主工作区 `scripts/eval/` 与 `docs/evidence/` 另有未提交的评测语料工作，不属本轮集成，不要覆盖。

**两份副本**：



* `C:\Users\123\Desktop\Kore-Rag\HANDOFF.md` — 权威版，已入 git，随仓库走

* `C:\Users\123\Desktop\Mustfollow-prompt\docs\Kore-Rag\HANDOFF.md` — 项目文档包副本（哈希与权威版一致）

两者内容一致；若不一致，以 Kore-Rag 内已提交版本为准。



***

## 当前用户视角状态（2026-12-03）

- **产品定位**：证据驱动的 RAG 工作台，包含对话、知识库、链路追踪、设置和评测台五个模块；不是单纯的 Demo 页面。
- **目前真实可用**：真实 PostgreSQL；2 个知识库、541 篇文档、13,275 个分块；文档上传/解析/切块、检索问答、引用、链路记录和设置均已接真实数据。
- **评测台现状**：有 2 个真实数据集（40 题、500 题），但配置版本、索引版本和评测任务均为 0；目前是管理界面，不是真实评测执行器。
- **尚未完成**：像素级视觉验收、完整上传→索引→回答→引用→追踪→历史 E2E；Web/mixed 和 Agentic 按决策继续冻结。
- **任务清单**：T-45～T-48 是后续评测执行器、评测绑定、交互走查与交互优化；T-49 已完成 RAG 完整检索执行链接入生产；T-50 因 reference/context 与二通道漏斗口径冲突处于阻塞，等待人工裁决。
- **可视化状态**：`docs/diagrams/kore-rag-architecture.html`（系统全景）与 `docs/diagrams/kore-rag-progress.html`（进度看板）；更新规则见 `docs/diagrams/README.md`。

## 0. 历史三句话现状（2026-11-23）



1. 目标是把 KoreAI Demo（单文件 HTML）按 PRD/SPEC 迁移为 Vue 3 + Vite + TS 前端 + NestJS 领域层的 RAG 应用；当前只做 RAG 固定链路，Agentic 冻结。

2. 后端最小纵向闭环已完成并通过 TDD；前端骨架（外壳 / 消息流 / 过程区 / 欢迎屏 / 输入区）已完成并可构建；HTTP 装配、真实 PG、E2E 未做。

3. 接手会话已独立复核并完成 T-24\~T-33 与 T-13/T-15，且按 D-27 使用中文提交说明。最终 175/175 测试、根类型检查、构建与 smoke 通过。前端交互+后端装配+真实 PG+对接整批已提交；历史失误见 §7。

## 1. 必读顺序（全部为绝对路径）

**规则与需求**（`C:\Users\123\Desktop\Kore-Rag\docs\migration\`，权威来源；产品语义变化先声明并评审，修正后与 `Mustfollow-prompt/docs/Kore-Rag/` 同步）：



| 文件                                | 重点                                                                            |
| --------------------------------- | ----------------------------------------------------------------------------- |
| `SPEC.md`                         | §1 权威顺序、§9.1 TDD、§10 RAG 边界、§11 Agentic                                       |
| `PRD.md`                          | 第 196–206 行「唯一视觉与既有交互来源」（极易被引错）                                               |
| `00-迁移总纲.md`                      | §3 事实来源与冲突优先级（裁决文档冲突时用）；D-13/D-14/D-03                                        |
| `01-现状审计与删减清单.md`                 | 删减清单，禁止把删掉的东西捡回来                                                              |
| `02-目标架构与契约.md`                   | §5 RunTrace 字段类型、§8/§10 契约与指标                                                 |
| `03-功能迁移矩阵.md`                    | 功能对照                                                                          |
| `04-实施路线与人工审查.md`                 | §14 停机条件                                                                      |
| `05-前端重构与验收.md`                   | §3.1 视觉锚点、§6.2 前端不编造检索数量、§9.6 组件库、§10.2 基线变更                                  |
| `06-指标口径与验收基线.md`                 | §1.3 无数据为 null/—，不得用 0 补齐                                                     |
| `07-外部多Agent开发与Git-Worktree规范.md` | §5 所有权、§7.2 测试、§12 评审                                                         |
| `G0-决策记录.md`                      | D-13 50MB、D-14 指标、G0-N1/N2/N3、D-25、D-26 SFC 顺序、D-27 中文提交、D-28 权威文档兜底裁决                |
| `CODEGEN_RULES.copy.md`           | 全局编码硬约束（sha256 前缀 `706d5c8c…`）；原件在 `C:\Users\123\.workbuddy\CODEGEN_RULES.md` |

**状态与证据**（均在 `C:\Users\123\Desktop\Kore-Rag\` 下）：



* `docs\plan\tasks.json` — **任务表唯一事实源**；`docs\plan\TASKS.md` 是 `tools/tasks.ts render` 生成的视图，不要手改

* `docs\evidence\EXEC-LOG.md` — 只记文档里没有的东西：台账 / 偏离 / 未决 / 停机卡

* `docs\evidence\REVIEW-01.md` — 双评审 31 项，16 项正确性缺陷已修

* `docs\evidence\TDD-RED-01..15.log`、`TDD-GREEN-01..28.log` — TDD 与验证证据链；历史 RED-05/06/09 有先实现后补 RED 的披露，RED-10 起为真实行为 / 结构断言失败

* `docs\evidence\demo-*-computed.json` — Demo 1440×900 实测值；`docs\evidence\ui\*.png` 视觉基线截图

* `docs\evidence\smoke\` — 纵向闭环回放；`docs\ui-expected\` — ModeSwitch 三状态预期稿（**未经用户确认**）

* `docs\migration\environment-registry.md`、`migration-ledger.md`；`docs\decisions.md`、`docs\declined.md`

**代码**：`apps\share-type\src\`（契约）、`apps\server\src\modules\`（检索 / 执行 / 流）、`apps\client\src\`（前端）、`test\`（架构边界测试）、`scripts\rag-smoke.ts`、`tools\`（任务表工具）。

## 2. 用户硬约束（只给入口，不复述）



* 五点铁律与三项数值决策来自用户 2026-11-23 开工指令，落在会话历史中；其中 D-13（上传 50MB 可配置、代码硬上限 50MB）、D-14（指标公式仅展示，p95 / 成本归一化常数不作 SLA）已固化在 `G0-决策记录.md` 第 11–12 行。

* 其余（最小纵向闭环、新增控件先视觉确认、RED 必须真实断言失败、RAG 边界靠架构测试守住、Agentic 不以思考文字为完成标准）请回到 `SPEC.md` §9.1/§10/§11、`PRD.md` §4、`04` §14 原文核对，**不要以本文摘要为准**。

* 每轮交付必须回答「本轮是否遵守 CODEGEN\_RULES（逐条自查 + 偏离项处理）」；`tools/tasks.ts next` 会打印该提醒。

* 停机卡 8 条见 `EXEC-LOG.md` §4；触发即停并请求确认，Agent 不取默认值。

## 3. 当前真实状态（2026-11-26 16:20）

### 3.0 集成 lane 合并记录（2026-11-29 19:40）

- 本轮合并两个 lane，各自合完立刻 `pnpm verify`，均为绿：
  - `feat/knowledge-console` `5ca5dfe`（修复：知识库统计口径与失败态收敛，15 文件 / +711 −111）→ merge `042436a`
  - `feat/settings-console` `ceab587`（修复：settings 审查返工，补齐失败态与 CFG-06 口径，11 文件 / +373 −82）→ merge `72832c0`
- 两个 lane 的改动全部落在各自独占目录，未触碰共享文件与 `apps/share-type`。
- 顺带修复 `scripts/lane-merge.mjs` 三个真实缺陷（见 §10）：`--promote` 在无待合并 lane 时提前退出、有待合并 lane 全部失败时误判成功、`--dry-run` 与 `--promote` 同时传时静默不提升。
- `integration-lane` 是集成分支，`main` 是它的提升目标（`--ff-only`）。核对：`git rev-parse integration-lane main` —— 两行相同表示已提升，不同表示有待提升的提交。本节不写死具体哈希，避免文档提交自身让哈希立刻过期。
- `trace` 与 `eval` 仍有未提交改动（分支停在基线 `c83163d`），未合并；`main` 工作区另有一批与本轮提升文件不重叠的未提交改动，位于 `scripts/eval/` 与 `docs/evidence/`（评测文档工程，属其他会话）。

### 3.0.1 第二轮合并（2026-11-29 21:55）

- `feat/knowledge-console` `bd7bed2`（知识库列表排序主键兜底）；`feat/settings-console` `8e96fe6`（设置与契约/Demo 对齐）；`feat/trace-console` `75089b0`（评测 Case 来源条与真实 run 定位）。三者各自合完立刻 `pnpm verify`，均为绿；改动全部落在各自独占目录。
- 共享文件修复：`readBody` 现在拒绝 `null`/数组等非对象 JSON 请求体（此前会落 500），并补了对应行为用例；`lane:merge` 在合并或验证失败并回滚后立即退出，符合「验证绿了再合下一个」。
- `docs/plan/tasks.json` 新增 `T-44`（`KNOWLEDGE-ORDER-001/002`），`TASKS.md` 由 `tools/tasks.ts render` 刷新；`docs/evidence/TDD-GREEN-44.log` 只记录合并后真实 GREEN，RED 由 knowledge lane 补交。
- `apps/server/src/modules/retrieval/pg/test-schema.sql` 补 `knowledge_bases.description`，与生产 schema 对齐。
- `feat/eval-console` `075321c`（补强 T-43 审查遗留用例）随后由 `lane:promote` 一并合并（`--promote` 会先处理待合并 lane）；改动全部落在 eval 独占目录与 `docs/evidence/`。
- 全量测试改为串行：`pg.retrieval` 等集成测试共用 PG schema，并行时 DDL/DELETE 竞争会造成整组偶发失败；`package.json` 的 `test` 已固定 `--no-file-parallelism`（见 environment-registry §6）。

### 3.0.2 对话检索范围修复（2026-11-29 23:00）

- 症状：对话任意提问都返回「当前知识库检索没有返回可用证据」，每条 run 的 `candidateCount=0`。
- 根因：`chat.module.ts` 使用写死的示例库常量 `10000000-…` / `20000000-…`，而 `kore` schema 已被重新导入为两个新 KB（40 份医院规则集 `94155c26…`、500 份物流集 `bdbd8fd6…`），旧 ID 不存在。
- 修复：启动时按 `knowledge_bases.current_index_version_id` 解析所有活跃库作为默认 `kbIds` / `indexVersions`；`KORE_KB_ID`、`KORE_INDEX_VERSION_ID` 与装配级配置仍可显式覆盖，常量仅兜底。对话当前没有库选择器，因此默认覆盖全部活跃库。
- 证据：同一问题（医生停诊提前登记）修复前 `candidateCount=0`，修复后 `candidateCount=54 / kept=9 / cites=2`，回答带引用命中 `S02-社区医院门诊预约规则.pdf`。
- 单测：`CHAT-SCOPE-001` 用临时 schema 真库断言「活跃库过滤 + `updated_at` 降序」，并覆盖空库返回 null、只设单个环境变量时拒绝启动。

仓库 `C:\Users\123\Desktop\kore-rag`（Windows 大小写不敏感，`Kore-Rag` 为同一目录），分支 `main`；最近提交（新→旧，均为中文说明）：

```
40be5dd  样式：四模块内部样式按 koreai-app.html 实测基线重做，纯壳契约与基准 token 补齐，集成验收通过
0a957ac  文档：交接记录刷新四模块状态与专项冗余自检结论
1cae2d0  功能：知识库、链路追踪、评测台、设置四模块基础框架并行落地并完成接线
5157dbf  工程：新增模块导航状态机、Console API 客户端与官方 shadcn 组件，搭建模块共享外壳
...
```

任务表快照（`tasks.json`，共 44 条）：**done 40 / pending 0 / blocked 4**（T-11 像素 diff、T-12 端到端验收、T-14 D-25、T-16 Agentic）。

* **本轮（2026-11-26 下午）四模块样式返工已交付，待用户切片验收**。唯一视觉基准为用户明确指定的 `C:\Users\123\WorkBuddy\2026-11-13-00-32-07\koreai-app.html`（**不是** Mustfollow-prompt 里的 Kimi-koreaidemo.html，后者禁止作基准；已写入全局记忆）。上一轮基础框架样式因偏离该基准被否定，本轮逻辑与真实数据接线保留、内部样式全部重做。
* 基线实测资产：`tools/probe-console.mjs`（headless Edge 1440×900 探针）→ `docs/evidence/console-baseline.json`（10 个 capture 全量 computed style）→ `docs/evidence/baseline/{knowledge,trace,settings,eval}.md`（分模块结构大纲+去重实测值）。色值 token 仍出自同一基准，未引入外来色系。
* 共享契约变更（组织者统一持有）：`ModuleShell.vue` 改为**纯壳**（`main flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden`，无全局页头/版心/内边距）——基准中 kb/trace/set/eval 视图均隐藏全局 pagehead，页头、版心与滚动容器由各模块自持（kb 限版心居中、trace 全幅 nopad、set max-1320、eval 全屏独立壳）。`theme.css` 补充基准实测 token：颜色 trhead/subhead/codebg/tag/tag2/ink5/idle/code-key/code-str/code-lit/okbg/warnbg/errbg/warn-ink/warn-line，圆角 r5=14/r6=6/r7=7，阴影 shadow-sticky/shadow-head/shadow-card；头注释已标来源。
* 四模块由四个子 Agent 并行重做（各自只拥有 `components/console/{knowledge,trace,eval,settings}/`），TDD 先行，文件所有权与共享文件申报制执行，无越界改动。知识库：列表页（ph 页头+funnel 四统计+kbgrid 卡片+subs 索引活动空态）→ 文档页（返回+搜索+状态 tabs+tbl 表+dgrid 面板空态），旧 OverviewPanel 删除（基准无概览页签，统计并入列表 funnel）。链路追踪：tw 252px+1fr 全幅，runs 筛选 pills+runlist，rd 1fr+340px，tr-head/mx sticky+sharebar+时间线/检索/回答三 sec+insp 检查器，JSON 分色按基准（key/str/num/lit）。评测台：全屏壳 226px 侧栏+返回对话，四子页 总览/评测/配置/数据集（以基准实际页面为准），#kc-root scoped 字体栈留模块内。设置：sethead+seg 作用域切换（官方 reka Tabs）+setwrap 804+280+setaside 预览，字段区诚实空态。
* 真实数据口径：知识库 1 库/30 文档/30 分块/1 索引版本（fetchConsoleStats/fetchKnowledgeBases/fetchKbDetail）；链路追踪本轮实测 78 条真实 run（fetchRuns/fetchRunDetail），命中 26 条；评测台四子页与设置页无后端端点，全部诚实空态、动作按钮禁用，无伪造。无数据字段按 06 §1.3 显示 —。
* 验证（组织者统一复跑，非子 Agent 快照）：vitest **52 文件 / 378 通过 / 1 跳过**（`--pool=threads`）；`pnpm --filter @kore/client typecheck` 退出码 0；`vite build` ✓（5.38s）；`scripts/console-acceptance.mjs` 集成 CDP 验收通过——四模块可达、kb 钻取/页签/返回、trace 列表→详情+检查器、eval 四子页+返回对话、设置作用域联动，全程 `Runtime.exceptionThrown` 0。证据：`docs/evidence/ui/browser-acceptance.json`、集成截图 `console-accept-*.png`（9 张）、各模块 `console-{kb,trace,eval,set}-anchors.md` + 探针 JSON + 模块截图。
* **本轮专项自检结论**：① 四模块无未使用导入/变量（noUnusedLocals/Parameters 全绿）、无 console.log/TODO/死引用；② 知识库旧 OverviewPanel.vue 与未跟踪旧截图 console-kb-overview.png 已删（被基准列表页取代，新证据 console-kb-list/docs.png）；③ eval 数据行装饰色与 settings 字段控件实测值（r7 输入框/步进器/开关等）本轮空态不渲染，**有意不补无用 token**，实测记录保留在 eval anchors §7 与 set anchors §5.3，接端点时再补；④ kb-mappers 与 trace-view 的日期/状态函数仍各模块一份（延续上轮裁决，不引入跨模块抽象）；⑤ trace .erbar 当前样例无失败 run 未挂载，与 pre 共用 rounded-r6，pre 实测 6px 已证该类生效（anchors §7 说明 6）；⑥ 临时诊断脚本 scripts/diag-{page,pointer,tab}.mjs 已删除不入库；⑦ 圆角偏差全部收口（r6/r7 已补档对齐，无就近映射残留）。
* 运行方式：Docker Desktop（`D:\DockerDesktop`）引擎与 `KoreAi-paradedb`/`KoreAi-redis` 容器需在跑；后端 `node node_modules/tsx/dist/cli.mjs scripts/start-server.ts`（3101，只读注入原项目 provider env），前端 `node apps/client/node_modules/vite/bin/vite.js apps/client --port 5173`。
* 本轮环境坑（新增）：本机内存紧张，vue-tsc/vitest 需 `NODE_OPTIONS=--max-old-space-size=6144`，vitest 用 `--pool=threads` 稳定（默认 forks 池曾 OOM）；Agent 后台任务管道会被 `AGENT_INFRA_CONNECTION_LOST` 杀掉，长驻服务/浏览器要用分离进程（PowerShell `Start-Process` 或 node `spawn(detached, stdio ignore)`）；headless Edge 随父进程退出，必须 detached 常驻；本会话 Read 图片工具持续超时，视觉核对一律走 CDP computed style。
* 仍未实现：Agentic lane（冻结）、Web/mixed（D-25 未批）、T-11 像素级自动 diff、索引版本新建（`POST /index-versions` 只重建当前版本）、设置项真实生效（16 个 `effect: 'pending'`）、回收站 purge。
* 已实现（2026-12-01）：知识库文档上传真实落盘 → 解析（PDF/DOCX/MD/TXT）→ 结构切块 → 补 embedding，上传即索引；评测台与设置已有真实端点（设置版本列表端点仍未装配）。

### 3.1 本轮评测台（2026-11-29）

- 评测台按 `#kc-root` 真实结构补齐**两级导航**：左侧 5 组（总览 / 评测 / 配置 / 数据集 / 成本），组内二级页签共 **13 页**（概览、活动、待办、任务队列、报告、Case 审查、配置版本、索引版本、Prompt 管理、数据集、文档库、用量与账单、单价表）。此前把两层压成同一批 4 项，属结构偏差，本轮修正。
- 导航事实源收敛为 `components/console/eval/eval-nav.ts`（组 / 页面 / 归属），页面元数据在 `eval-pages.ts`（标题、页头动作、诚实空态）；原 `sections.ts` 与其测试已删除，不保留第二套导航状态。
- **真实数据接线**：`api/eval-knowledge.ts` 复用 `GET /api/knowledge-bases` + `/:kbId/stats` + `/:kbId/documents`，文档库与索引版本两页显示真实行数、状态与副标题（实测 30 篇 / 30 chunks / `kore-v1`）。其余 11 页无端点，保持诚实空态与禁用动作，不搬 Demo 假数字。
- 验证：vitest **56 文件 / 412 通过 / 1 跳过**；`pnpm typecheck` 退出 0；`vite build` ✓；`scripts/console-acceptance.mjs` 通过（5 组 × 13 页切换、`Runtime.exceptionThrown` 0）。证据：`docs/evidence/TDD-RED-41.log`、`TDD-GREEN-41/42.log`、`docs/evidence/ui/console-eval-{docs,index,dash-2,report,config-2,todo}.png`。
- 顺带修复验收脚本两个真实缺陷：写证据后 WebSocket 未关闭导致进程挂死；页签点击改为按 `role="tab"` 文本精确匹配。

## 4. 已完成产物



* 共享契约 `apps/share-type/src/`（run/trace/errors/api；`ApiVersion 1` 才应用缺省并回显快照；agentic 缺 `think` → 400 `INVALID_RUN_OPTIONS`）

* 检索核心 `apps/server/src/modules/retrieval/`（9 文件，固定计划、单次 retrieval、无 recovery）

* 执行器 / 事件流 / 队列 / RunTrace / 过程投影 `apps/server/src/modules/runs/`、`chat/run-queue.ts`（seq 单调、终态互斥、abort 保留已发文本）

* 架构边界测试：扫描 `src/modules/**` import，断言 `RagRunExecutor` 不依赖 Agent/recovery、attempts 恒 1、think 不改计划 / 候选 / 排序

* 纵向闭环 smoke：`scripts/rag-smoke.ts`，dots /template/stopped 三次 run + 回放一致

* 前端 `apps/client/src/`：Tailwind v4 `@theme` 项目色 + shadcn-vue 官方组件（`ui/trace`、`ui/collapsible`、`ui/badge`，`@/` 别名指向 `src`）；外壳、消息流（引用角标）、过程区三态、欢迎屏、输入区本地发送 / 停止；`?thread=demo` 版式样例（无 steps，不能用于看思考链）

* 过程投影纯函数 `resolveProcessView`：dots/template/hidden 三态，`reasoning` 在 Agentic 前恒 hidden，stop/error/ok 不显示永久三点

* SFC 顶层区块统一为 template→script→style；`apps/client/src/sfc-order.test.ts` 对全部 18 个组件持续校验

* direct 未检索时汇总质量指标为 null，真实空召回为 0；`buildRunPayload` 复用同一 `RetrievalTrace`，服务端空 template/reasoning phase 为 hidden

* 根 `pnpm typecheck` 分别检查 share-type/server/client，不再把无 include 的 `tsconfig.base.json` 当项目检查

* 侧栏视图切换与真实本地会话：搜索 / 新建 / 切换 / 删除 / 首问重命名；知识库 / 链路追踪 / 评测台为空态骨架，评测台独立控制台壳

* 过程区三态内核 `resolveProcessSlot`（share-type）为客户端 / 服务端唯一事实源；err 终态失败标签 + ErrorBar 真实 code/message/stage，`PublicError.stage` 未知为 null

* 对话输入与消息基础交互：会话级草稿持久化（切换不丢）；Composer `shouldSendOnEnter` 排除输入法组字与 Shift/Alt，autoGrow 上限 180px；消息复制走真实剪贴板并去除 `[[n]]` 角标，toast 约 2.2s 自动关闭。重新生成 / 链路 / 反馈按钮待后端事件，不伪造

* 会话分组相对时间（T-30）、消息流滚动锚定 useScrollFollow（T-31）、推荐问题联动 useSuggestionPick（T-32）、useThread 接真实 run 流 chat-transport + run-events 归约（T-33）

* 后端 HTTP 分层路由（T-13，端口 3101，node:http 未引 Nest 运行时）与真实 PG 检索端口 PgRetrievalPort（T-15，localhost:5433/KoreAi，vector+pg_search）；端点与 payload 见 `docs/evidence/BACKEND-INTEGRATION.md`。诚实标注：默认 HTTP 仍 fixture 检索/生成/内存 RunTracker；PgRetrievalPort 未注入默认模块；流为终态一次性回放；run 内存登记重启丢失

* UI 切片「官方结构」（5d41da6，待用户验收）：思考链 = 官方 Chain of Thought（`Trace > TraceCollapsible > TraceCollapsibleTrigger(TraceLine) > TraceCollapsibleContent > Trace`），步骤标题进 `TraceTitle`，副标题与真实耗时进 `TraceDescription`，指标进 `Badge variant="secondary"`；运行中自动展开、结束后收起、读者点击优先（官方 `open ?? running`）。侧栏会话列表 = 官方 scroll-fade 三层结构（外层 `overflow-hidden rounded-2xl border` / 滚动层 `scroll-fade scrollbar-none overflow-y-auto` / 列表 `flex flex-col gap-1.5 p-1.5`），会话行用官方 item 类。官方组件源码取自 `https://shadcn-vue.com/r/styles/new-york-v4/{trace,badge,collapsible}.json`，样式类未改。

* 官方 shadcn-vue Skill 已项目级安装：`apps/client/components.json`（style `new-york-v4`、Tailwind v4、lucide、`@/` 别名），通用 skill 实体在 `.agents/skills/shadcn-vue/`（SKILL.md + cli/customization/mcp + rules），`skills-lock.json` 锁定来源；`shadcn-vue info --json` 实测可正常解析框架与全部路径。后续 shadcn 相关改动先按 skill 工作流（info/docs/search/diff），不再凭名字猜或手动抓 GitHub 源文件。

## 5. 未完成 / 阻塞要点



* Web/mixed 通道、Agentic lane、E2E 全链、Demo 视觉 UI-001 截图 diff 验收、真实 embedding provider/持久化与生产 schema、长连接流式推送。（HTTP 装配与真实 PG 检索端口已完成，见 §4）

* 未决 3 项（Agent 不取默认值）：ModeSwitch 形态三问、D-25、evidence requirements 归属。（HTTP/Nest 提前已由 D-29 批准）

* 已偏离解除：G0-N1（D-29 装配）、G0-N2（D-30 真实 PG）；G0-N3「客户端未创建」早前已解除。

## 6. 已知问题清单



1. **T-23 已修**：err 终态呈现失败标签 + ErrorBar 真实 code/message/stage，按已确认预期稿落位。

2. **T-23 已修**：三态内核收敛为 share-type `resolveProcessSlot`；服务端时间线 phase 保留，不强行合并枚举。

3. **T-25 已修**：`run-payload.ts` 重复 `?.`/`??` 已归一为 direct/retrieval 分支，RunTrace 复用 RetrievalTrace。

4. **T-25 已修**：服务端空 reasoning/template 不再回退 dots；无内容时 phase=hidden。

5. **T-25 已修**：direct 的 `candidateLimit/candidateCount/recalled/kept/drops=null`；真实执行次数、空召回 0 与引用 0 不误改。共享类型与 `02` §5.2/§5.5 已同步。

6. **根验证已修**：`pnpm typecheck` 现覆盖 share-type/server/client，退出码 0；pnpm 预安装警告仍存在。

7. `theme.css` 实测 token 与 05 §3.1 锚点差异 — **文档已裁决**：按真实 HTML 最终 computed style。剩余动作是核对 `probe-demo.mjs` 是否量到最终层叠值并补 baseline diff。

8. 未采纳：Composer / WelcomeView 的 arbitrary value 收进 `@theme` token（1:1 复刻语境下先确认，05 §3.1、§9.6）。

9. **T-26 已修**：侧栏收起 64px 轨道态与设置 set 视图入口已接线；设置页为真实空态骨架。

10. **T-27\~T-29 已修**：会话草稿挂在会话对象上；Enter 组字/Shift/Alt 守卫与 autoGrow 180px 对齐 Demo；消息真实复制去角标 + toast 自动关闭。消息操作其余按钮仍 inert，待后端。

11. **T-30\~T-33/T-13/T-15 已完成**：复核发现项 F1 已修（65c2041，不从 narrative 反推过程 kind）；F2（stop 空 catch 有「终态以事件流为准」降级理由）/F3（集成文档用例计数时点差）为非阻塞披露。待裁决：M3 推荐问题 Demo 点击即发送 vs 当前只填入（Main 按 PRD 1:1 恢复）；M2 回底按钮视觉归 T-11。

12. **UI 切片待用户验收**（5d41da6）：①官方语义 token（`muted`/`muted-foreground`/`foreground`/`destructive`/`border`/`ring`/`primary`/`secondary`/`accent`）全部指向项目既有颜色，未新增色值，因此与官网的 cool-gray 中性色存在细微色差；若用户要求逐像素对齐官网，需改为引入官方 neutral 主题取值。②`ProcessStep.icon`（`i-spark`/`i-db`/`i-doc`）仍由 `stageMetaOf` 产出且有测试，但官方思考链每行只显示状态图标，该字段当前不被渲染。③会话行取消了 hover 变色（官方 item 无 hover 态），active 沿用原 teal 7%。④用户提到的「黄色」定位为 `AssistantMessage.vue` 中止/失败提示标签（`4fc37bdb` 引入），不在侧栏，未改动；侧栏无 backdrop / 黄色。

13. **四模块样式返工待用户切片验收**（本轮）：锚点逐项比对见各模块 anchors.md，圆角/阴影/色值偏差已全部收口；`favicon.ico` 404 为脚手架既有资源缺失（`console-trace-net.json` 记录），非运行时异常、不在本轮范围。eval 数据行装饰色与 settings 字段控件样式待接端点时按 anchors 记录补齐。

## 7. 本会话已确认的失误（**接手时按 §8 复核，勿直接继承结论**）



1. 多次**先实现后补 RED**，后用 stub 回退补真实失败日志（RED-05/06/09）；RED 必须真实断言失败，不能是 import / 语法失败。

2. 合并 `answer-tokens` 时只改工具文件、漏改消费者 `AnswerBody.vue`，`vue-tsc` 报 TS2305、`vite build` 报 rollup 找不到导出，直到 `030a055` 才修。

3. 把文档已裁决的两件事（颜色基线、`0` 计数）错误降级为「需用户裁决」，被用户指出后撤回（`9e5de8a`）。根因：没按 `00 §3` 冲突优先级与 `PRD:200` 原文复核，照抄了自检 Agent 的结论。

4. 早期重复撰写规则、自建 agent loop（本机已有 `~/.agent-autoloop`）、擅自取舍 Demo 体验导致与 Demo 差异大，均被用户纠正。

5. `*.log` 曾忽略全部 TDD 证据，RED-01\~08 / GREEN-01\~07 长期未入库，后加白名单补交。

6. 并行拉多个自检 Agent + 连续重读全量文档触发 `429 使用量超出频率限制`，子 Agent 失败、主对话中断。

7. `theme.css` 曾写「05 §3.1 是旧值，不要改回」—— 由代码注释裁决文档，已改为中性表述。

8. 接管后补 “真实空召回” 测试时漏写一个闭合括号，造成一次 transform/typecheck 语法失败；已补齐并重跑至 100/100。该语法失败未被包装成有效 RED，真实 RED-11 仍是此前的 3 个行为断言失败。

9. 思考链与侧栏连续两次「对不上」：未取官方源码，凭组件名推断实现并自设计样式（51cc838、d265785）。纠正方式：从官方 registry JSON 取 `trace`/`badge`/`collapsible` 源码原样接入，只改导入路径。

10. 5d41da6 首版把 `<DefineStepLine>` 放在 `<StepLine>` 之后，`createReusableTemplate` 抛 `Failed to find the definition of reusable template`，整条助手消息渲染崩溃；`vue-tsc`、`vite build`、vitest 全绿，直到真实提问才暴露。另：漏掉官方主题的 `@layer base { * { @apply border-border } }`，`.border` 无颜色会按 currentColor 渲染。教训：涉及运行时的 UI 改动，交付前必须在真实页面抓 `Runtime.exceptionThrown` 并读计算样式。

11. 第一片（5527c5d）换 Popover 原语时弄丢了引用弹窗的 `aria-label="引用详情"`，验收脚本自此一直读 `popover.open: false` 却无人察觉；5d41da6 已补回。

12. 本轮集成验收脚本两处自身缺陷，均当轮修复：①`clickButton` exact 分支模板多拼一个右括号致页面内 SyntaxError；②知识库卡片打开控件是 `article role="button"` 而非 `button`，选择器按标签名假设落空。教训：验收脚本的选择器要从模块返工后的真实 DOM 核对，不能沿用旧结构假设。另：上一轮把 Kimi-koreaidemo.html 当视觉基准被用户否定，本轮已明确唯一基准为 WorkBuddy 的 koreai-app.html 并写入全局记忆。

## 8. 给接手 AI 的独立复核清单

按顺序做，结论以原文 / 实测为准：



1. 读 `SPEC.md` §1 权威顺序、`00-迁移总纲.md` §3 冲突优先级、`PRD.md` 第 196–206 行；任何「文档冲突」先按这三处裁决，不要升级成用户未决项。

2. 按 `CODEGEN_RULES.copy.md` 逐条扫 `apps/client/src/` 与 `apps/server/src/modules/`：§ 一 过度防御、§ 二.1 单一职责（找「框架 + 补丁函数」）、§ 二.3/§ 二.4 分层与单一组件库、§ 二.5 体量。

3. 查 TDD 证据：`docs/evidence/TDD-RED-*.log` 是否「真实断言失败」而非 import 失败；是否有「改测试期望让已绿基线变绿」。

4. 查 Demo 1:1 复刻：把 `docs/evidence/demo-*-computed.json` 与 `apps/client/src/styles/theme.css`、各组件 arbitrary value 逐项对；`probe-demo.mjs` 采集对象是否确为最终层叠 computed style（**当前未复核**）。

5. 查 RAG 边界：跑架构测试，确认无第二次检索 /recovery/ Agent 依赖 / 动态工具；`attempts` 恒 1。

6. 查过程态：客户端与服务端 reasoning 空态均 hidden、停止 / 错误无永久三点；再评估展示三态与时间线 phase 是否存在真实重复，而非强求枚举数量相同。

7. 查契约一致性：`apps/share-type/src/` 与 `02-目标架构与契约.md` §5 字段类型是否漂移（尤其 nullable 字段与 `0` 填充）。

8. 跑 §9 全部验证命令，记录退出码；不要只看摘要。

## 9. 验证命令

在 `C:\Users\123\Desktop\Kore-Rag`（bash 路径 `/c/Users/123/Desktop/Kore-Rag`）下：



```
node node_modules/vitest/vitest.mjs run --reporter=dot            # 预期 25 files / 175 tests 全通过
pnpm typecheck                                                   # share-type/server/client，预期 exit 0
pnpm --filter @kore/client build                                   # 预期 ✓ built
node node_modules/tsx/dist/cli.mjs scripts/rag-smoke.ts            # 最小纵向闭环
node node_modules/tsx/dist/cli.mjs tools/tasks.ts next             # 取下一任务（含 CODEGEN_RULES 提醒）
node node_modules/tsx/dist/cli.mjs tools/tasks.ts render           # 刷新 TASKS.md
```

预览：`pnpm --filter @kore/client dev` → `http://localhost:5173/`；`preview` → `http://localhost:4173/`。

## 10. 环境与坑



* pnpm 11 不再读根 `package.json` 的 `pnpm.onlyBuiltDependencies`（该配置已存在于 `pnpm-workspace.yaml`）；`pnpm exec` 会打印 `ERR_PNPM_IGNORED_BUILDS` 与 install 警告，**退出码仍为 0，不影响产物**，不要因此改依赖配置。

* `.gitignore` 有 `*.log` + 白名单 `!docs/evidence/*.log`；新增证据日志确认已入库。

* 依赖安装曾受代理 /registry 拦截，用干净 `HOME=/tmp/kore-home` + 临时 npmrc + 允许 esbuild build 解决；node\_modules 当前可用。

* 不要并行拉多个子 Agent + 连续重读全量文档，易触发 429。

* `.workbuddy/` 是项目数据，不是临时缓存，不要删。

* Git 不在系统 PATH，完整路径 `C:\Users\123\AppData\Local\Programs\Git\cmd\git.exe`；调用 spawn git 的工具（如 skills CLI）前先把该目录加进当前会话 PATH。

* 直连 github.com 克隆会被重置（Connection was reset），本机无代理；实测可用镜像前缀 `https://ghfast.top/`（拼在完整 GitHub URL 前），kkgithub、gh-proxy、gitclone 当前均不可用。

* shadcn-vue CLI 的交互式 `init`/`add` 在本机会无输出卡死（`--yes` 也无效），`info --json` 正常；需要生成配置时按官方 schema 手写 `components.json`，不要反复重试交互命令。各 agent 专属链接目录（如 `.claude/`，junction）已在 `.gitignore` 忽略，只提交 `.agents/` 通用实体。

* `pnpm lane:promote` 曾在「无待合并 lane」时提前 `exit 0`，导致提升分支永远走不到、`main` 静默停留在旧 HEAD（2026-11-29 已修 `scripts/lane-merge.mjs`）。判断提升是否真的发生，看输出里的 `✓ main 现在在 …`，不要只看退出码。

* `lane:promote` 不再自己做脏文件重叠判定，直接交给 `git merge --ff-only`：主工作区有重叠改动时 git 会拒绝并保持原样，脚本以 exit 1 报告。

* 集成侧直接改过 `apps/server/src/modules/eval/internal/eval-versions.ts` 与 `eval-catalog.ts`（修正「新建记录按列表首条返回」的时钟错位）。**下次唤醒 eval lane 前先让它与 main 同步**，否则这两个文件会在合并时冲突；它本地未同步时，凌晨跑测试仍会红。

## 11. 下一步建议（不擅自开工，先确认）



1. 所有可执行任务已完成；继续推进需先解除人工 / 环境阻塞（ModeSwitch 三问、D-25、G0-N1、PG 环境、G-AGENTIC-START）。

2. 其余 Demo 交互（composer 工具按钮真实语义、消息重新生成/链路/反馈、引用弹窗等）按 03 矩阵逐项另立任务推进，不搬假数据；本轮已完成草稿/键盘/复制+toast 基础交互。

3. 按 §8 复核实际文件与日志，避免继承旧 HANDOFF 的 “已完成” 声明。

4. 所有后续 Git 提交说明使用中文（D-27）。

## 12. 本文维护



* 状态变化只更新本文 §3 / §5 / §6 / §7；规则变化写回 `docs/migration/`，不要在本文复制规则正文。

* 修改后同步两份副本；Kore-Rag 内权威版在变更通过评审后提交，不把未提交状态写成干净工作区。
