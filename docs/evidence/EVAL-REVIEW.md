# EVAL 审查报告（T-43 / G-EVAL）

日期：2026-11-29
分支：`feat/eval-console`
审查方式：两名独立子 agent 只读审查（代码纯净度 / 测试达标度），主会话按审查结论返工并复跑门禁。

> 文中 §2/§5 的 647 等数字是早期轮次快照；最终门禁与全模块真实数据结论以 §9 的 87 文件 / 683 通过为准。

## 1. 本轮范围

| 类别 | 文件 |
|---|---|
| 服务拆分（新增） | `apps/server/src/modules/eval/internal/eval-repo.ts`、`eval-runs.ts`、`eval-reports.ts`、`eval-versions.ts`、`eval-catalog.ts`、`eval-costs.ts`、`eval-metrics.ts`、`eval-usage.ts` |
| 服务门面 | `apps/server/src/modules/eval/eval.service.ts`（757 → 187 行）、`eval.controller.ts` |
| 前端 | `apps/client/src/components/console/eval/` 下 Console/Dataset/Tasks/Dash/Docs/Index/Report/Config 与 `eval-pages.ts` |
| 测试 | `apps/server/tests/eval.service.integration.test.ts`、`eval.api.integration.test.ts`、`eval.schema.integration.test.ts`；新增 7 个前端测试文件 |

未改 `apps/share-type/**`、`docs/plan/tasks.json`、`vitest.config.ts`、`package.json` 等共享文件；`git status` 已核对。

## 2. TDD 证据（RED → GREEN）

本轮先写测试再改实现。原始输出已落盘到 `docs/evidence/EVAL-RED.log`，摘要：

```text
# 服务端（返工前）
FAIL apps/server/tests/eval.service.integration.test.ts
  × 任务成本分项读 eval_usage_records，不按总额比例切分
    → expected 0.36 to be close to 0.3
  × 题型均分只统计已判分 case，未判分不按 0 分参与
    → expected 0.8333333333333334 to be close to 1
FAIL apps/server/tests/eval.api.integration.test.ts
  × POST /api/eval/datasets/import cases 非数组返回 400
    → TypeError: body.cases.find is not a function

# 前端（返工前）
FAIL EvalDataset.test.ts / EvalTasks.test.ts / eval-pages.test.ts
  Tests 5 failed | 4 passed (9)
```

失败原因均为目标行为缺失（比例切分、未判分按 0、入口未校验、无导入弹窗、无 focusTaskId、source 仍 pending），不是 import/语法/环境失败。

GREEN（最终）：

```text
Test Files  83 passed (83)
Tests       647 passed | 1 skipped (648)
```

`1 skipped` 为既有 `llm.provider-real-generator.test.ts`，非本轮新增。

## 3. 代码纯净度审查

第 1 轮审查 FAIL，返工后逐项处理：

| # | 问题 | 处理 |
|---|---|---|
| 1 | `EvalDash.vue` 复制 share-type 的归一化口径（第二套指标算法） | 删除 `normalized()` 与「贡献」列，指标值只展示后端原值；权重直接取 `EVAL_METRIC_WEIGHTS` |
| 2 | 5 处事务用池级 `BEGIN/COMMIT`，且同构复制 | 新增 `EvalRepo.transaction()`（`pool.connect()` + 单 client + ROLLBACK/release），`eval-versions` 4 处与 `eval-catalog` 1 处全部复用 |
| 3 | `EvalCosts`/`EvalMetrics` 注入 `listTasks` 回调，存在构造顺序陷阱 | 新增 `internal/eval-usage.ts`；`EvalRuns` 直接读 usage，`EvalCosts` 注入 `EvalRuns`，`EvalMetrics` 注入 `EvalCosts + EvalRuns`，构造顺序 `versions → runs → costs → metrics` |
| 4 | `EvalTasks` 无阶段时显示 `0 / 0 题`；`EvalReport` 由均分推出「全部通过」 | 改为 `—`；文案改为「各题型均分达标」 |
| 5 | `eval-runs.ts` 注释引用了尚不存在的审查报告 | 本文件落盘后引用成立 |
| 6 | 冗余构造函数、无用导出、`weightOf` 包装、索引参数可为 0 | 已删/已内联；`EvalIndex` 增加 `dimensions/chunkSize > 0`、`overlap >= 0 && < chunkSize` 校验并禁用提交；`eval.controller` 同步校验 |

行数门禁（去掉 import、注释、类型定义后的语句行，复审实测）：controller 166、service 111、module 5、catalog 84、costs 97、mappers 157、metrics 83、repo 23、reports 129、runs 121、seed-writer 275、versions 164、usage 21，均 < 400。

## 4. 测试达标度审查

第 1 轮审查 FAIL，返工后逐项处理：

| # | 问题 | 处理 |
|---|---|---|
| 1 | `costSummary.runs` 只断言分项和等于总额，旧的 72/18/10 也能过 | E-9001 用例同时断言 `generationCny=0.3 / judgeCny=0.12 / retrievalCny=0.08 / totalCny=0.5`，usage 数据不是种子比例 |
| 2 | 执行器 fixture 的 `progress=50` 与 `21/42` 恰好一致，无法区分实现 | 改为 `progress=50`、`doneCount=17`、`totalCount=42`，断言 `17 / 42 题` |
| 3 | `focusTaskId` 用例无法证明打开的是指定 run | 改为 `focusTaskId=E-1041`（非 running），mock 按 id 返回不同 detail，断言对话框出现 `E-1041`；新增 watch 更新用例 |
| 4 | `index` 被错误标为 knowledge | 改为 `live`；只有 `docs` 读知识域表 |
| 5 | 导入失败路径与服务端成功路径缺失 | 前端补空 JSONL、非法 JSON、`null` 行、非法 kind、服务端拒绝、成功关闭/清空；服务端补成功落库、当前数据集、cases 读取 |
| 6 | 测试清理无 `try/finally`，存在顺序依赖 | E-9001 / Q99 / 导入数据集全部 `try/finally`；Q99 按 `dataset_version_id + case_key` 精确删除 |
| 7 | 其他已改生产行为无最小用例 | 新增 `EvalConsole.test.ts`（真实估算、保存为版本、导入用例、最近 run 串联）、`EvalIndex.test.ts`、`EvalReport.test.ts`、`EvalDocs.test.ts`、`EvalDash.test.ts` |
| 8 | schema 探测可能长时间挂起 | `connectionTimeoutMillis: 2000`；DB 不可用时实测输出 `4 skipped`，不是假绿 |

新增 `taskDetail` 阶段用例：`E-1041` 的 6 个阶段逐一与该 run 自己的 `eval_trace_spans` 同名 span 均值对账，总耗时等于各段均值之和（实测 5805.06ms），并断言瓶颈落在 `生成`；`E-1042` 无 spans 时 `stages=[]`、`bottleneck='—'`。

## 5. 门禁结果

```text
pnpm typecheck      share-type / server / client 0 错误
vitest run          83 文件 / 647 通过 / 1 跳过（既有 skip）
client build        ✓ built in 3.84s
```

证据：
- `apps/server/src/modules/eval/eval.service.ts` 187 行，其余领域文件均 < 400。
- `eval.service.integration.test.ts`：22 通过。
- `eval.api.integration.test.ts`：14 通过。
- `eval.schema.integration.test.ts`：4 通过；DB 指向不可达端口时 4 skipped。
- 前端 eval 目录：14 文件 / 60 通过。

## 6. 已知契约缺口（未自行改 share-type）

1. `EvalTaskDetail.cost` 与 `EvalCostRunRow` 的分项字段在 share-type 中固定为 `number`，无 usage 记录时只能回 0，UI 无法区分「0 成本」与「无记录」。已在 service 注释标注，需 Integration Owner 评估是否改为 `number | null`。
2. `EvalOverview.monthCostCny` 同为非空 `number`，无单价版本时显示 0；页面级空态只能用 `overview === null` 判断。
3. 月度成本构成（generation/judge/embedding/rerank）仍取 `eval_price_versions.month_cost_cny`（月度归集表），run 级分项取 `eval_usage_records`；两者口径不同，均来自 DB，不是硬编码比例。
4. 文档库「上传」仍只提示走知识库端点；「同步」为整包重拉。两者不在本轮 8 项范围，保持现状未伪造写入。
5. 新建 run 弹窗的「预计耗时/预计成本」在 `EvalConsole.vue` 用「数据集题数 × 历史 p95 均值」与「× 本月单题均价」推导，并在 UI 标注口径。严格看仍属前端生成耗时/成本；若 Owner 要求全部由服务端下发，需要新增 estimate 端点（本轮不改 http.adapter/share-type）。

## 7. 审查结论

第 1 轮：FAIL（代码纯净度 6 项、测试达标度 8 项）。

第 2 轮复审：

- 代码纯净度：**PASS**。6 项 FAIL 全部关闭；事务改为单连接 `transaction()`，删除第二套指标口径，回调注入改为直接依赖，行数全部 < 400。
- 测试达标度：第 2 轮仍判 FAIL，剩余 9 项。随后完成第 2 轮返工：
  1. `taskDetail` 的 `doneCount` 改为统计该 run 的 `eval_case_runs`，不再由 `progress` 反推；阶段耗时改为该 run 全部 case 的同名 span 均值；新增 `E-9002` 用例（progress=50 但真实 3 题）与 `E-1041` 均值断言。
  2. 新增 `docs/evidence/EVAL-RED.log`，记录三轮真实 RED 原始输出。
  3. `EvalDataset` 成功导入后重新打开弹窗断言 body 与名称已清空。
  4. `EvalConsole` 估算成本改用非旧值的 `costPerQuestionCny=0.0187`，断言 `¥0.56` 且旧值不存在。
  5. `EvalTasks` 补无 stages 显示 `—`、tasks 变化后重新拉取 slot detail 两个用例。
  6. `EvalIndex` 断言全部 5 个输入不预填、有当前值时按钮可用。
  7. `EvalDash` 补版本详情 `costCny` 与 layers 权重用例。

第 2 轮返工后门禁：`pnpm typecheck` 0 错误，全量 `83 文件 / 644 通过 / 1 跳过`，client build 通过。

第 3 轮（返工上限后的复审）：**FAIL**

复审确认已关闭：真实成本分项、`doneCount` 取逐题结果、index source、导入成功/失败与清空、测试隔离、schema skip、TDD RED 日志已落盘。

当时未关闭、已在用户要求继续后收口：

1. **阶段均值覆盖**：已遍历全部 6 个阶段与总耗时对账，并断言瓶颈阶段。
2. **报告数字同步**：已统一为当轮实测数字，后续轮次以最新门禁输出为准。
3. **`EvalIndex` 按钮断言**：先断言按钮存在，再断言 disabled；另补“参数非法时禁用”用例。
4. **`EvalTasks` 调用断言**：首测补 `fetchEvalTask('E-1042')`。
5. **running `doneLabel`**：补运行中详情用例，断言按阶段 `doneCount` 展示且不出现“剩余约”。
6. **`createRun`**：补用例断言绑定 payload、刷新任务与报告、切到任务页。

第 4 轮（用户要求继续后的收口复核）：

- 代码纯净度：**PASS**。断言只增不减；未越出 eval lane；事务、依赖、行数结论未被破坏。
- 测试达标度：**PASS**。上轮 9 项全部关闭；最终全量 87 文件 / 683 通过 / 1 跳过。

**最终判定：PASS**。T-43 审查门禁通过，可以迁移。

## 8. 冻结集对接与 integration 回流复审

范围：`eval_dataset_versions.split/meta`、`eval_cases` 真实字段、冻结集导入器、seed 的 `run_id/expected_behavior`、`EvalCase` 未判定状态与 `EvalConsole.openCase` 挂载时序。

真实数据核对：

- `docs/eval/frozen/smoke/smoke.json`：40 题。
- `docs/eval/frozen/full/full.json`：500 题。
- `docs/eval/frozen/full/corpus.json`：4998 facts。
- 实际导入 lane 库后为 `v1` 冒烟集（fact 22 / multi 14 / refusal 4）与 `v2` 全量集（fact 275 / multi 175 / refusal 50，gold facts 4998）；连续导入两次保持 v1/v2。

实现结论：

- 冻结字段按 `case_key/question/answer/reference_contexts/query_type/difficulty/source_format/source_doc_id/source_file/expected_behavior` 落库，评分字段留空。
- case 用稳定 id UPSERT，只删冻结文件中不存在的 key；源文件 sha 未变保留 `eval_case_runs`，变化时清理逐题结果并重置 `score/passed/why`。
- 两个文件先全部解析，再在一个 `withTransaction` 中落库；`currentSplit` 在事务内按本次导入 id 切换，目标 split 未导入直接抛错。
- `negative` 归入拒答，Demo seed 显式写 `refusal → refuse`，schema 迁移对旧 refusal 行做幂等 backfill。

第 5 轮子 agent 复审：

- 代码纯净度：**PASS**。无阻塞项；`nextVersionLabel`、`withTransaction`、`stableId` 均已单份复用；`eval-frozen.ts` 业务语句 249 行。
- 测试达标度：**PASS**。full 行级映射、失败快照、schema 类型/默认值/升级、哈希变化清理、corpus 非法结构、空数组、无落库断言均通过。
- 后续修复：`TraceConsole` 的 `passed=null` 已改为显示 `待判定`，来源条测试直接断言，不再存在未判定显示 pass 的路径。
- 后续修复：索引重建弹窗在没有当前版本时不再把 dimensions/chunkSize/overlap 预填成 0，三个数字输入保持空值，并由非空校验禁用创建。

门禁结果：

```text
pnpm typecheck      share-type / server / client 0 错误
vitest run          87 文件 / 683 通过 / 1 跳过（既有 skip）
client build        ✓ built
```

TDD 证据：`EVAL-RED.log` 的 RED 4（空数组）、RED 5（corpus 结构）、RED 6（哈希变化未重置评分）均为真实断言失败；RED 6 为临时回退实现的回归 RED，已在日志中标注。其余冻结行为未伪造首次 RED。

## 9. 全模块真实数据收口（第 6 轮）

范围：13 页的前端读模型、评测报告/Case、任务列表、成本与单价、文档库、配置/索引/Prompt/数据集动作。

后端改为事实源：

- 报告分桶、题型均分、失败归因与 Case 详情改读 `eval_case_runs`，按 `task_id` 关联；`eval_cases.score/passed/why` 不再参与报告。
- 成本月度汇总、成本构成、日成本与单价月用量改读 `eval_usage_records`；`forecast` 无预测来源时为 `null`。
- 任务列表的 `progress`、通过率、p95、成本分别由 case_runs 计数、case_runs 聚合、trace span 分位值、usage 求和计算；`taskDetail.cost.total` 同步为 usage 三项之和。
- `preset_id` 已落 `eval_tasks`，详情绑定显示真实预设名；`seedDemo` 增加 `NODE_ENV=test` / `KORE_EVAL_SEED_DEMO=1` 守卫。
- 文档库 chunk 总数过滤软删除文档，状态映射区分 `indexed / processing / failed`。

前端改为诚实展示：

- 移除 Prompt「假数据」徽标、配置「上限 10」、前端预计耗时/成本推导、假上传/同步、按分数排序、0.8 失分结论、dirty 索引的 0 规模。
- 无成本/无运行/无失败时显示 `—` 或空态；Case 的 `answerKind` 区分「参考答案 / 模型回答」；未判定 Case 不能显示成 pass。

真实 lane 库核验（`kore_eval_lane`）：

```text
eval_dataset_versions  2  （v1 冻结冒烟集 40，v2 冻结全量集 500）
eval_cases             540（当前 smoke 40，score/passed 全为 null）
eval_tasks             0
eval_metric_versions   0
eval_config_versions   0
eval_index_versions    0
eval_prompt_templates  0
eval_price_versions    0
eval_cost_days         0
```

对应接口 smoke：overview `vpass=null / monthCost=0`，cases 为 40 条未判定冻结题，config/index/prompts/prices/todos/activities 为空，docs 为空列表，costSummary 全空；没有 seed 指标被当作事实返回。

第 6 轮子 agent 复审：

- 代码纯净度：**PASS**。上轮 3 个阻塞项（stage 误写“已完成”、progress 与真实题数冲突、answer 语义混用）全部关闭；`preset_id` 通路真实。
- 测试达标度：**PASS**。成本 breakdown、任务 p95/cost、报告 buckets/types/failures、空 run、空 usage、EvalCost 空态、EvalIndex dirty 均有断言；RED 9 记录成本旧实现回退的真实失败。

最终门禁：

```text
pnpm typecheck      0 错误
vitest run          87 文件 / 683 通过 / 1 跳过
client build        ✓ built
```

剩余 P3：`eval_tasks.stage` 仍是 seed/执行器上报字段；`cases` 按当前数据集找最新 run；`syncPrices` 实际为刷新；`monthCostCny` 无 usage 时为 0（既有 number 契约）。均不阻塞本轮真实数据对接。
