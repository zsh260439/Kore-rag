# Kore-Rag 任务表

> 由 `docs/plan/tasks.json` 生成，**请勿手改**；改状态请走 `node_modules/.bin/tsx tools/tasks.ts`。
> 规则正文唯一来源：`docs/migration/`。本表只记任务、门禁、证据与阻塞原因。

完成 42 · 待执行 0 · 阻塞 8 · 失败 0 · 共 50

| ID | 任务 | 阶段 | 门禁 | 依据 | 测试 ID | 状态 | 阻塞原因 | 证据 |
|---|---|---|---|---|---|---|---|---|
| T-01 | 开工包与仓库初始化 | P0 | G0 | 00 §3<br>07 §4<br>07 §5 | — | 完成 | — | docs/migration/G0-决策记录.md<br>docs/migration/migration-ledger.md |
| T-02 | 共享契约 share-type（RunOptions/RunSnapshot/RunPayload/错误码） | P1 | G-CONTRACT | SPEC §3<br>SPEC §9.1<br>04 §4 | MODE-001, MODE-002, MODE-003 | 完成 | — | docs/evidence/TDD-RED-01.log<br>docs/evidence/TDD-GREEN-02.log |
| T-03 | 固定检索核心 9 文件（无 recovery） | P2 | G-RAG-CORE | SPEC §4<br>SPEC §10<br>04 §5 | RAG-001, RAG-002, RAG-003, RAG-004, RAG-005, RAG-006, RAG-007, RET-008, RET-009, RET-010 | 完成 | — | apps/server/src/modules/retrieval<br>docs/evidence/REVIEW-01.md |
| T-04 | 执行器、事件流、队列与 RunTrace | P3 | G-RAG-CORE | SPEC §4.2<br>SPEC §7<br>04 §6 | RAG-008, RAG-009, RAG-010 | 完成 | — | apps/server/src/modules/runs<br>apps/server/src/modules/chat/run-queue.ts |
| T-05 | 过程投影（dots / template / reasoning 隔离） | P3 | G-RAG-CORE | SPEC §5<br>04 §6 | PROC-001, PROC-002, PROC-003, PROC-004, PROC-005, PROC-006 | 完成 | — | apps/server/src/modules/runs/process-narrative.ts<br>docs/evidence/smoke/replay.json |
| T-06 | 双评审发现项修正（16 项正确性缺陷） | P3 | G-RAG-CORE | 07 §12<br>04 §14 | — | 完成 | — | docs/evidence/REVIEW-01.md |
| T-07 | 最小纵向闭环 smoke（一个 KB 一次查询） | P3 | G-RAG-CORE | 04 §2<br>04 §7 | PROC-005 | 完成 | — | docs/evidence/smoke/SUMMARY.md |
| T-08 | 接入 agent-autoloop 监控与任务台账工具 | P3 | G-RAG-CORE | 07 §6.3<br>04 §2<br>04 §14 | — | 完成 | — | docs/evidence/TDD-RED-02.log<br>docs/evidence/TDD-GREEN-03.log<br>docs/plan/tasks.json |
| T-09 | API 增量子契约与排队快照（SPEC §8） | P1 | G-CONTRACT | SPEC §8.1<br>SPEC §9.2<br>SPEC §3.2 | API-001, API-002, API-003 | 完成 | — | docs/evidence/TDD-RED-03.log<br>docs/evidence/TDD-GREEN-04.log<br>apps/share-type/src/api.ts |
| T-10 | ModeSwitch / ThinkLockedStatus 组件 | P4 | G-RAG-UI | PRD §4.1<br>SPEC §5.1<br>04 §7 | UI-002, UI-003, MODE-002 | 完成 | — | docs/ui-expected/modeswitch-expected.png<br>apps/client/src/components/chat/ModeSwitch.vue<br>docs/evidence/ui/process-expanded.png |
| T-11 | Demo 既有区域视觉与交互验收（UI-001 截图 diff） | P4 | G-RAG-UI | PRD §7<br>05 §1<br>05 §10.2 | UI-001 | 阻塞 | dependsOn: T-19、T-21、T-10 | — |
| T-12 | E2E-001/002 全链（上传→索引→流→引用→trace→历史） | P5 | G-RAG-UI | 04 §8<br>SPEC §10 | E2E-001, E2E-002 | 阻塞 | T-11 像素 diff 延期 | docs/evidence/REAL-STREAM.md<br>docs/evidence/REAL-PERSISTENCE.md<br>docs/evidence/ui/browser-acceptance.json |
| T-13 | Nest / HTTP 装配 | P1 | G-CONTRACT | 04 §4<br>SPEC §8 | — | 完成 | — | docs/evidence/TDD-RED-B1.log<br>docs/evidence/TDD-RED-B2.log<br>docs/evidence/TDD-GREEN-B1.log<br>docs/evidence/TDD-GREEN-B2.log<br>docs/evidence/BACKEND-INTEGRATION.md |
| T-14 | RAG 固定 Web/mixed 通道（D-25） | P5 | G-RAG | PRD §4.3<br>G0-决策记录 D-25 | RAG-004, RAG-005 | 阻塞 | human-decision: D-25 未批准，当前 KB-only | — |
| T-15 | PostgreSQL / pgvector 真实集成 | P5 | G-RAG-INTEGRATION | 04 §8<br>SPEC §9.2 | RAG-005, RAG-006 | 完成 | — | docs/evidence/TDD-RED-B3.log<br>docs/evidence/TDD-GREEN-B3.log<br>docs/evidence/BACKEND-INTEGRATION.md |
| T-16 | Agentic lane（真实 planner/工具/self-check） | P8 | G-AGENTIC-START | SPEC §11<br>04 §11 | MODE-002, UI-003 | 阻塞 | human-decision: G-RAG 未验收，且需 G-AGENTIC-START 单独批准 | — |
| T-17 | 前端骨架：Vue+Vite+Tailwind 外壳、侧栏、头部、静态 composer | P4 | G-RAG-UI | 05 §1<br>05 §2<br>05 §3<br>PRD §7 | UI-001 | 完成 | — | docs/evidence/ui/skeleton-02.png<br>docs/evidence/ui/demo-1440.png<br>docs/evidence/demo-computed.json |
| T-18 | 消息流：用户/助手消息、引用角标、Markdown 渲染 | P4 | G-RAG-UI | 05 §3.2<br>05 §4<br>PRD §7.2 | UI-001 | 完成 | — | docs/evidence/ui/thread-04.png<br>docs/evidence/TDD-RED-04.log<br>docs/evidence/TDD-GREEN-05.log<br>apps/client/src/components/chat |
| T-19 | 过程区三态：dots / template / reasoning 占位 | P4 | G-RAG-UI | SPEC §5.2<br>SPEC §5.3<br>05 §6 | PROC-001, PROC-002, PROC-003 | 完成 | — | docs/evidence/ui/process-02.png<br>docs/evidence/TDD-RED-06.log<br>docs/evidence/TDD-RED-07.log<br>docs/evidence/TDD-GREEN-06.log |
| T-20 | 欢迎屏（Demo 首屏）+ 输入区可用化 | P4 | G-RAG-UI | 05 §3.1<br>05 §4<br>PRD §7.2<br>04 §2 | UI-001, PROC-001 | 完成 | — | docs/evidence/ui/welcome-02.png<br>docs/evidence/ui/thread-demo-01.png<br>docs/evidence/TDD-RED-08.log<br>docs/evidence/TDD-GREEN-07.log |
| T-21 | 侧栏视图切换与会话搜索（对话/知识库/链路/评测） | P4 | G-RAG-UI | 05 §4<br>05 §8.5<br>PRD §7.3 | UI-001, SIDEBAR-001, SIDEBAR-002, SIDEBAR-003, SIDEBAR-004 | 完成 | — | docs/evidence/TDD-RED-12.log<br>docs/evidence/TDD-GREEN-15.log<br>docs/evidence/TDD-GREEN-16.log<br>docs/evidence/TDD-GREEN-17.log<br>docs/evidence/TDD-GREEN-18.log<br>docs/evidence/TDD-GREEN-19.log |
| T-22 | DS4.1 生成代码审查：补丁式函数收敛（answer-tokens） | P4 | G-RAG-UI | CODEGEN_RULES §二.1<br>CODEGEN_RULES §二.5<br>07 §12 | — | 完成 | — | docs/evidence/TDD-RED-09.log<br>docs/evidence/TDD-GREEN-08.log |
| T-23 | 自检余项：过程投影职责统一评估 / err 终态预期稿与呈现 | P4 | G-RAG-UI | SPEC §5.2<br>SPEC §5.4<br>02 §5.1<br>CODEGEN_RULES §一.7<br>CODEGEN_RULES §二.1 | PROC-003 | 完成 | — | docs/evidence/TDD-RED-13.log<br>docs/evidence/TDD-GREEN-20.log<br>docs/evidence/TDD-GREEN-21.log<br>docs/evidence/TDD-GREEN-22.log<br>docs/evidence/TDD-GREEN-23.log<br>docs/ui-expected/err-terminal-expected.html<br>docs/evidence/T23-过程投影职责评估.md |
| T-24 | Vue SFC 统一 template → script → style 并加入架构测试 | P4 | G-RAG-UI | 05 §4<br>G0-决策记录 D-26 | SFC-ORDER-001 | 完成 | — | docs/evidence/TDD-RED-10.log<br>docs/evidence/TDD-GREEN-10.log<br>apps/client/src/sfc-order.test.ts |
| T-25 | direct 指标 null 语义、空过程 hidden 与根类型检查入口 | P4 | G-RAG-UI | 02 §5.2<br>02 §5.5<br>SPEC §5.4<br>CODEGEN_RULES §一.7 | RAG-001, RAG-002, PROC-006 | 完成 | — | docs/evidence/TDD-RED-11.log<br>docs/evidence/TDD-GREEN-11.log<br>docs/evidence/TDD-GREEN-12.log<br>docs/evidence/TDD-GREEN-13.log<br>docs/evidence/TDD-GREEN-14.log |
| T-26 | 侧栏收起轨道态与设置入口 | P4 | G-RAG-UI | 05 §8.5<br>PRD §7.3 | SIDEBAR-005, SIDEBAR-006 | 完成 | — | docs/evidence/TDD-RED-14.log<br>docs/evidence/TDD-GREEN-24.log<br>docs/evidence/TDD-GREEN-25.log<br>docs/evidence/TDD-GREEN-26.log |
| T-27 | 会话级草稿持久化 | P4 | G-RAG-UI | 05 §4<br>PRD §7.2 | SIDEBAR-007 | 完成 | — | docs/evidence/TDD-RED-15.log<br>docs/evidence/TDD-GREEN-27.log<br>docs/evidence/TDD-GREEN-28.log |
| T-28 | Composer 键盘守卫与自适应高度 | P4 | G-RAG-UI | 05 §4<br>PRD §7.2 | COMPOSER-KEYS-001 | 完成 | — | docs/evidence/TDD-RED-15.log<br>docs/evidence/TDD-GREEN-27.log<br>docs/evidence/TDD-GREEN-28.log |
| T-29 | 消息真实复制与 toast 反馈 | P4 | G-RAG-UI | 05 §4<br>PRD §7.2 | COPY-TEXT-001, TOAST-001 | 完成 | — | docs/evidence/TDD-RED-15.log<br>docs/evidence/TDD-GREEN-27.log<br>docs/evidence/TDD-GREEN-28.log |
| T-30 | 会话分组与相对时间展示 | P4 | G-RAG-UI | 05 §8.5<br>PRD §7.3 | SIDEBAR-008 | 完成 | — | docs/evidence/TDD-RED-16.log<br>docs/evidence/TDD-GREEN-29.log |
| T-31 | 消息流自动滚动与锚定 | P4 | G-RAG-UI | 05 §4<br>PRD §7.2 | SCROLL-001 | 完成 | — | docs/evidence/TDD-RED-17.log<br>docs/evidence/TDD-GREEN-30.log |
| T-32 | 欢迎屏推荐问题与输入区联动 | P4 | G-RAG-UI | 05 §3.1<br>PRD §7.2 | SUGGEST-001 | 完成 | — | docs/evidence/TDD-RED-18.log<br>docs/evidence/TDD-GREEN-31.log |
| T-33 | useThread 接真实后端 run 流 | P4 | G-RAG-UI | SPEC §8<br>02 §8 | TRANSPORT-001 | 完成 | — | docs/evidence/TDD-RED-19.log<br>docs/evidence/TDD-GREEN-32.log<br>docs/evidence/BACKEND-INTEGRATION.md |
| T-34 | 评测域 PRD/SPEC 与任务清单 | P7 | G-EVAL | docs/eval/PRD.md<br>docs/eval/SPEC.md | — | 完成 | — | docs/eval/PRD.md<br>docs/eval/SPEC.md<br>docs/plan/tasks.json |
| T-35 | 评测域 schema 与共享契约（share-type/eval.ts + kore.eval_*） | P7 | G-EVAL | SPEC §3<br>02 §10 | EVAL-SCHEMA-001 | 完成 | — | apps/share-type/src/eval.ts<br>apps/server/src/modules/eval/internal/eval-schema.sql<br>apps/server/tests/eval.schema.integration.test.ts |
| T-36 | 评测后端只读端点（overview/tasks/report/cases/config/index/prompts/datasets/docs/cost/prices） | P7 | G-EVAL | SPEC §4<br>02 §9 | EVAL-API-001 | 完成 | — | apps/server/src/modules/eval/eval.service.ts<br>apps/server/tests/eval.api.integration.test.ts |
| T-37 | 评测写端点（新建 run/中断/续跑/保存版本/回退/创建索引版本/设为当前/导入用例/保存 Prompt/同步单价） | P7 | G-EVAL | SPEC §4<br>PRD §4 | EVAL-API-002 | 完成 | — | apps/server/src/modules/eval/eval.controller.ts<br>apps/server/tests/eval.service.integration.test.ts |
| T-38 | 概览/活动/待办三页 1:1 还原（折线图、版本弹窗、时间线、待办条目） | P7 | G-EVAL | PRD §3.1-3.3 | EVAL-UI-001 | 完成 | — | apps/client/src/components/console/eval/EvalDash.vue<br>apps/client/src/components/console/eval/EvalActivity.vue<br>apps/client/src/components/console/eval/EvalTodo.vue<br>docs/evidence/ui/console-accept-eval-dash.png |
| T-39 | 任务队列/报告/Case 三页 1:1 还原（11 列表格、run 弹窗、分布/分层/归因、case 双栏） | P7 | G-EVAL | PRD §3.4-3.6 | EVAL-UI-002 | 完成 | — | apps/client/src/components/console/eval/EvalTasks.vue<br>apps/client/src/components/console/eval/EvalReport.vue<br>apps/client/src/components/console/eval/EvalCase.vue<br>scripts/eval-case-trace-check.mjs |
| T-40 | 配置版本/索引版本/Prompt 三页 1:1 还原（分组字段、dirty 提示、版本列表、三栏 Prompt） | P7 | G-EVAL | PRD §3.7-3.9 | EVAL-UI-003 | 完成 | — | apps/client/src/components/console/eval/EvalConfig.vue<br>apps/client/src/components/console/eval/EvalIndex.vue<br>apps/client/src/components/console/eval/EvalPrompt.vue |
| T-41 | 数据集/文档库/用量账单/单价表四页 1:1 还原 | P7 | G-EVAL | PRD §3.10-3.13 | EVAL-UI-004 | 完成 | — | apps/client/src/components/console/eval/EvalDataset.vue<br>apps/client/src/components/console/eval/EvalDocs.vue<br>apps/client/src/components/console/eval/EvalCost.vue<br>apps/client/src/components/console/eval/EvalPrice.vue |
| T-42 | 评测台 computed style 逐项比对与 CDP 验收 | P7 | G-EVAL | PRD §6<br>05 §1 | EVAL-UI-005 | 完成 | — | scripts/console-acceptance.mjs<br>scripts/eval-case-trace-check.mjs<br>docs/evidence/ui/browser-acceptance.json |
| T-43 | 子 Agent 独立审查与返工（字段遗漏/错位/冗余代码/mock 数据） | P7 | G-EVAL | 07 §12<br>CODEGEN_RULES | — | 完成 | — | docs/evidence/EVAL-REVIEW.md |
| T-44 | 知识库列表排序稳定性加固（同时间戳按主键兜底） | P4 | G-RAG-UI | SPEC §9.1<br>CODEGEN_RULES | KNOWLEDGE-ORDER-001, KNOWLEDGE-ORDER-002 | 完成 | — | apps/server/tests/knowledge.service.ordering.test.ts |
| T-45 | 评测执行器：逐题执行 RAG → judge → 结果与成本落库 | P8 | G-EVAL-EXEC | docs/eval/PRD.md §1<br>docs/eval/SPEC.md §3.7-3.9<br>docs/migration/06 指标口径 | EVAL-EXEC-001, EVAL-EXEC-002 | 阻塞 | user-scheduled: 后续需要评测执行器，当前只登记不执行 | — |
| T-46 | 评测绑定：从真实知识库生成配置版本与索引版本 | P8 | G-EVAL-DATA | docs/eval/PRD.md §1<br>docs/eval/SPEC.md §3.3-3.4<br>docs/migration/06 指标口径 | EVAL-BINDING-001 | 阻塞 | user-scheduled: 当前评测配置/索引为 0，后续与执行器一起做 | — |
| T-47 | 交互体验走查：页面切换、弹层、反馈、空态与定位问题清单 | P9 | G-UX | docs/migration/05 §9<br>docs/migration/PRD.md §7<br>CODEGEN_RULES | UX-WALK-001 | 阻塞 | user-scheduled: 交互优化后续做，先收集用户走查问题 | — |
| T-48 | 交互行为优化：按走查清单修复并回归 | P9 | G-UX-POLISH | docs/migration/05 §9<br>docs/migration/PRD.md §7<br>CODEGEN_RULES | UX-INTERACTION-001 | 阻塞 | dependsOn: T-47 | — |
| T-49 | RAG 完整检索执行链接入生产 | P8 | G-RAG-INTEGRATION | docs/migration/SPEC.md §4.2<br>docs/migration/04-实施路线与人工审查.md §5<br>docs/migration/PIPELINE-MIGRATION-DEVIATIONS.md D-22 | RET-011 | 完成 | — | apps/server/src/modules/retrieval/full-execution.ts<br>apps/server/src/modules/retrieval/row-loader.ts<br>apps/server/src/modules/retrieval/retrieval.service.ts<br>apps/server/tests/retrieval.full-path.test.ts<br>docs/migration/PIPELINE-MIGRATION-DEVIATIONS.md |
| T-50 | RAG 检索漏斗口径裁决：reference/context 补充证据如何计数 | P8 | G-RAG-METRICS | docs/migration/02-目标架构与契约.md §5.3<br>docs/migration/06-指标口径与验收基线.md §5.1<br>docs/migration/PIPELINE-MIGRATION-DEVIATIONS.md B-2 | — | 完成 | — | docs/migration/02-目标架构与契约.md<br>docs/migration/06-指标口径与验收基线.md<br>docs/migration/PIPELINE-MIGRATION-DEVIATIONS.md<br>apps/server/tests/retrieval.full-path.test.ts |
