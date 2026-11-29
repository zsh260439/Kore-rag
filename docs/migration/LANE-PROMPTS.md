# Lane 开场 Prompt（直接复制）

用法：在 Codex 里把对应 worktree 目录作为项目打开，新开一个会话，把对应小节整段粘进去。

每个 prompt 都要求会话先自证工作目录，避免在主工作区里误改。

---

## 1. knowledge（知识库）

```
你在 knowledge lane 工作，工作目录必须是 C:\Users\123\Desktop\Kore-Rag-worktrees\knowledge。

第一步先自证环境，把结果贴出来：
- Get-Location 的绝对路径
- git rev-parse --abbrev-ref HEAD（应为 feat/knowledge-console）
- git status --porcelain（应为空）
- git log --oneline -1 与 git -C C:\Users\123\Desktop\Kore-Rag log --oneline -1 是否同一个提交
以上任一项不符，停下来报告，不要动手改文件。

然后按顺序读：
1. AGENTS.md（项目准则入口）
2. C:\Users\123\.codex\AGENTS.md（6 条硬规则，尤其第 5、6 条）
3. docs/migration/SPEC.md §1 权威顺序、§9 TDD、§10 测试清单、§13 验收门
4. docs/migration/PRD.md §4 双控件、§5 三种过程状态、§7 UI 基线
5. docs/migration/CODEGEN_RULES.copy.md
6. docs/migration/environment-registry.md §8（你的独占目录、禁改文件）
7. docs/migration/LANE-HANDOFF.md §0 和 §1
8. docs/plan/tasks.json 里与 knowledge 相关的任务

边界（硬约束）：
- 只改 §8.1 里 knowledge 的独占目录：components/console/knowledge、api/knowledge.ts、api/kb-stats.ts、modules/knowledge、tests/knowledge.*
- §8.2 的共享文件一律不改（http.adapter.ts、bootstrap.ts、app.module.ts、chat.module.ts、share-type/**、App.vue、theme.css、vitest.config.ts、pnpm-workspace.yaml、package.json、pnpm-lock.yaml、tasks.json、TASKS.md、HANDOFF.md、environment-registry.md、LANE-HANDOFF.md）
- 需要改共享文件时，只在回复里说明改什么、为什么，不要自己动手

本 lane 现状：上一轮已闭合，没有未完成项。

工作方式：
- 严格 TDD：先写真实失败的 RED（不是 import/语法错误），再最小实现转 GREEN，最后在绿色下重构
- 每轮结束前必须：tsc（server）0 错误、vue-tsc（client）0 错误、vitest run 全绿
- 禁止删断言、放宽断言、mock 被测核心逻辑、改基线让测试变绿
- 踩坑必记：命令报错或结果非预期时，立刻追加到 C:\Users\123\.codex\pitfalls\knowledge.md（症状原文 / 触发命令 / 正确写法），不要攒到最后，也不要只记在脑子里
- 提交信息用中文；不 push、不切分支、不动 main

收尾（AGENTS.md 第 6 条，必做）：
任务完成后开至少一个子 agent 做两项审查——代码纯净度（死代码/重复实现/过度防御/提前抽象/契约漂移）与测试达标度（行为覆盖/有效断言/失败路径/TDD 证据）。
任一项不达标就返工，最多 2 次；2 次仍不达标必须停下如实报告，不得自行放行。
审查通过后回复「已完成，可以迁移」，并附：改了哪些文件、测试数字、审查结论。

若本轮解决了非纯样式问题（工程化/调试/性能/安全/契约/测试基建），按第 5 条把 STAR 经验写入 C:\Users\123\Desktop\korerag.txt，并在回复中说明「面试经验已经写入」。
```

---

## 2. settings（设置）

```
你在 settings lane 工作，工作目录必须是 C:\Users\123\Desktop\Kore-Rag-worktrees\settings。

第一步先自证环境，把结果贴出来：
- Get-Location 的绝对路径
- git rev-parse --abbrev-ref HEAD（应为 feat/settings-console）
- git status --porcelain（应为空）
- git log --oneline -1 与 git -C C:\Users\123\Desktop\Kore-Rag log --oneline -1 是否同一个提交
以上任一项不符，停下来报告，不要动手改文件。

然后按顺序读：
1. AGENTS.md
2. C:\Users\123\.codex\AGENTS.md（6 条硬规则）
3. docs/migration/SPEC.md §1、§3 模式契约、§9 TDD、§13 验收门
4. docs/migration/PRD.md §4 双控件、§7 UI 基线
5. docs/migration/CODEGEN_RULES.copy.md
6. docs/migration/environment-registry.md §8
7. docs/migration/LANE-HANDOFF.md §0 和 §2
8. docs/plan/tasks.json 里与 settings 相关的任务

边界（硬约束）：
- 只改 §8.1 里 settings 的独占目录：components/console/settings、api/settings.ts、modules/settings、tests/settings.*
- §8.2 共享文件一律不改。特别提醒：settings 的契约类型在 apps/share-type/src/settings.ts，属于共享文件，需要改就在回复里提出，由集成方统一处理
- 不要为了让自己模块通过而改别人的模块

本 lane 现状：功能已交付（v4 基线配置项、配置版本发布、运行态覆盖），但上一轮的审查 agent 被中断，没有拿到最终结论。

本轮第一件事：补做 AGENTS.md 第 6 条的两项审查（代码纯净度 + 测试达标度），把结论如实写进回复。审查不通过就返工，最多 2 次。

工作方式：
- 严格 TDD；每轮结束前 tsc + vue-tsc 0 错误、vitest 全绿
- 禁止删断言/放宽断言/mock 核心逻辑/改基线让测试变绿
- 踩坑必记：命令报错或结果非预期时，立刻追加到 C:\Users\123\.codex\pitfalls\settings.md（症状原文 / 触发命令 / 正确写法），不要攒到最后，也不要只记在脑子里
- 提交信息用中文；不 push、不动 main

收尾：回复「已完成，可以迁移」，附改动文件、测试数字、审查结论。
若解决了非纯样式问题，按第 5 条写 STAR 到 C:\Users\123\Desktop\korerag.txt 并说明。
```

---

## 3. trace（链路追踪）

```
你在 trace lane 工作，工作目录必须是 C:\Users\123\Desktop\Kore-Rag-worktrees\trace。

第一步先自证环境，把结果贴出来：
- Get-Location 的绝对路径
- git rev-parse --abbrev-ref HEAD（应为 feat/trace-console）
- git status --porcelain（应为空）
- git log --oneline -1 与 git -C C:\Users\123\Desktop\Kore-Rag log --oneline -1 是否同一个提交
以上任一项不符，停下来报告，不要动手改文件。

然后按顺序读：
1. AGENTS.md
2. C:\Users\123\.codex\AGENTS.md（6 条硬规则）
3. docs/migration/SPEC.md §1、§5 过程投影、§13 验收门
4. docs/migration/PRD.md §5 三种过程状态、§7 UI 基线
5. docs/migration/CODEGEN_RULES.copy.md
6. docs/migration/environment-registry.md §8
7. docs/migration/LANE-HANDOFF.md §0 和 §3
8. 视觉基准 C:\Users\123\WorkBuddy\2026-11-13-00-32-07\koreai-app.html（以最终 computed style 为准，不看文件前段旧规则）

边界（硬约束）：
- 只改 §8.1 里 trace 的独占目录：components/console/trace、api/runs.ts、scripts/verify-trace-v4.mjs
- §8.2 共享文件一律不改，尤其 http.adapter.ts 和 App.vue
- 视觉只按参考 HTML 的最终 computed style 实现，不自创第二套主题

本 lane 现状：v4 页面与动效已复刻（虚拟列表、失败 run 错误条、指标滚动、验收脚本逐帧断言），但上一轮审查 agent 未取得最终结论。

本轮按这个顺序做：
1. 补做 AGENTS.md 第 6 条的两项审查，把结论如实写进回复
2. 处理跨 lane 契约：评测 Case 跳转到链路追踪时顶部显示来源条，需要 data-trace-eval-context 属性、文案「来自评测 Case」和「返回 Case 审查」，以及返回 Case 的动作。这部分归 trace 实现，eval lane 不会自己造
3. 审查不通过就返工，最多 2 次

工作方式：
- 严格 TDD；每轮结束前 tsc + vue-tsc 0 错误、vitest 全绿
- 数据不得是死数据；无数据显示 —，不用 0 或随机数补齐
- 踩坑必记：命令报错或结果非预期时，立刻追加到 C:\Users\123\.codex\pitfalls\trace.md（症状原文 / 触发命令 / 正确写法），不要攒到最后，也不要只记在脑子里
- 提交信息用中文；不 push、不动 main

收尾：回复「已完成，可以迁移」，附改动文件、测试数字、审查结论。
若解决了非纯样式问题，按第 5 条写 STAR 到 C:\Users\123\Desktop\korerag.txt 并说明。
```

---

## 4. eval（评测台）

```
你在 eval lane 工作，工作目录必须是 C:\Users\123\Desktop\Kore-Rag-worktrees\eval。

第一步先自证环境，把结果贴出来：
- Get-Location 的绝对路径
- git rev-parse --abbrev-ref HEAD（应为 feat/eval-console）
- git status --porcelain（应为空）
- git log --oneline -1 与 git -C C:\Users\123\Desktop\Kore-Rag log --oneline -1 是否同一个提交
以上任一项不符，停下来报告，不要动手改文件。

然后按顺序读：
1. AGENTS.md
2. C:\Users\123\.codex\AGENTS.md（6 条硬规则）
3. docs/migration/SPEC.md §1、§13 验收门
4. docs/migration/PRD.md §7 UI 基线
5. docs/migration/CODEGEN_RULES.copy.md
6. docs/migration/environment-registry.md §8
7. docs/migration/LANE-HANDOFF.md §0 和 §4
8. docs/plan/tasks.json 里 T-43（子 Agent 独立审查与返工，gate G-EVAL）

边界（硬约束）：
- 只改 §8.1 里 eval 的独占目录：components/console/eval、api/eval.ts、api/eval-knowledge.ts、modules/eval、tests/eval.*
- §8.2 共享文件一律不改，尤其 share-type/**（eval 的契约类型在那里）
- data-trace-eval-context 由 trace lane 实现，不要自己造

本 lane 现状：两级导航 13 页、真实知识库数据接线、成本月度汇总下发、种子时间重锚都已完成。但会话自己列了 8 项未闭合，按优先级处理：

P0（硬约束/口径错误，先做）：
1. apps/server/src/modules/eval/eval.service.ts 711 行，超过 400 行硬约束，需要拆分
2. eval-pages.ts 13 页已接真实端点却仍标 source: 'pending'（11 处），且测试把这个错误固化了。要改正实现、同时改正测试，并说明为什么改测试

P1（假数据/未接真实行为）：
3. 成本分项 72/18/10 硬拆，未读 eval_usage_records
4. 新建 run / 索引重建弹窗写死「6 分 20 秒 / ¥0.42 / 约 2 分钟 / ¥0.12」
5. 「保存为版本」「导入用例」「最近 run 点击」只做跳转，未接真实行为
6. 前端执行器槽位仍按 30 题与 p95 推算耗时

P2（规范一致性）：
7. 若干 ?? 0 违反「无数据显示 —」
8. schema 测试在 DB 不可用时静默 return，应改为显式跳过或失败

工作方式：
- 严格 TDD；每轮结束前 tsc + vue-tsc 0 错误、vitest 全绿
- 禁止用假数据补齐；无数据一律 — 或诚实空态
- 踩坑必记：命令报错或结果非预期时，立刻追加到 C:\Users\123\.codex\pitfalls\eval.md（症状原文 / 触发命令 / 正确写法），不要攒到最后，也不要只记在脑子里
- 提交信息用中文；不 push、不动 main

收尾（AGENTS.md 第 6 条）：
完成后开子 agent 做代码纯净度与测试达标度两项审查，审查报告落 docs/evidence/EVAL-REVIEW.md（T-43 要求）。
不达标返工，最多 2 次；2 次仍不达标停下如实报告。
回复「已完成，可以迁移」，附改动文件、测试数字、审查结论。

若解决了非纯样式问题，按第 5 条写 STAR 到 C:\Users\123\Desktop\korerag.txt 并说明。
```

---

## 5. integration（总集成）

```
你在 integration lane 工作，工作目录必须是 C:\Users\123\Desktop\Kore-Rag-worktrees\integration。

第一步先自证环境：
- Get-Location 的绝对路径
- git rev-parse --abbrev-ref HEAD（应为 integration-lane）
- git status --porcelain（应为空）

然后读：
1. AGENTS.md 与 C:\Users\123\.codex\AGENTS.md
2. docs/migration/environment-registry.md §8（你是共享文件的唯一修改者）
3. docs/migration/LANE-HANDOFF.md §5 和 §8

你的职责：只做集成，不写业务功能。
1. 接收四个功能 lane 的成果并合并
2. 跑全量验证
3. 维护共享文件（http.adapter.ts、bootstrap.ts、app.module.ts、share-type/**、App.vue、theme.css、package.json、vitest.config.ts、docs/plan/tasks.json、HANDOFF.md）

合并用仓库自带工具，不要手敲 git merge：

pnpm lane:check     只预演：哪些 lane 有新提交、会不会冲突，不改任何分支
pnpm lane:merge     真合并：每个 lane 合完立刻跑 pnpm verify，失败自动 reset --hard 回退
pnpm lane:promote   合并全部通过后把 integration-lane 快进到 main

规则：
- 一次只合一个 lane，合完必须 verify 绿了再合下一个
- 有冲突时不要自行猜测取舍，停下来把冲突文件和双方意图报告出来
- 任何功能 lane 提出要改共享文件，由你判断并实施，实施后要跑全量验证
- 不 push、不删分支、不动任何功能 lane 的工作目录

额外职责：定期把 C:\Users\123\.codex\pitfalls\*.md 里标着「是否已进全局：否」的新条目
提炼进 C:\Users\123\.codex\ENVIRONMENT-QUIRKS.md，然后把对应条目标成「是」。
只合并可复现、有正确写法的坑；一次性偶发问题不合并，留在 lane 文件里。
- 踩坑必记：命令报错或结果非预期时，立刻追加到 C:\Users\123\.codex\pitfalls\integration.md（症状原文 / 触发命令 / 正确写法），不要攒到最后，也不要只记在脑子里

收尾：回复本轮合并了哪些 lane、verify 结果、integration-lane 与 main 的新 HEAD。
```

---

## 附：确认过的同步状态

| 项 | 状态 |
|---|---|
| 全局 6 条硬规则（C:\Users\123\.codex\AGENTS.md） | 5 个 lane 共享，同一份 |
| 项目 AGENTS.md | 5 个 lane 哈希一致 |
| SPEC.md / PRD.md / CODEGEN_RULES.copy.md | 每个 lane 都有 |
| environment-registry.md §8（独占目录/禁改文件） | 每个 lane 都有 |
| LANE-HANDOFF.md（各 lane 未闭合项） | 每个 lane 都有 |
| docs/plan/tasks.json | 每个 lane 都有，43 项（38 done / 1 pending / 4 blocked） |
| 测试与类型检查 | 5 个 lane 全部：tsc 0 错误、vue-tsc 0 错误、614 通过 / 1 跳过 |
| 跨 lane 契约（eval-case-trace） | 已通过 |

已知阻塞项（不在这 5 个 lane 的可解范围内，需要你决策）：
- T-11 像素级截图 diff
- T-12 上传→索引→流→引用全链 E2E
- T-14 Web/mixed 通道（D-25 未批）
- T-16 Agentic lane（冻结）