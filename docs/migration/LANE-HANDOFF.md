# Lane 接续说明（2026-11-29 18:00）

五个 lane 与主工作区始终指向同一提交，工作区干净。
后续在该 lane 目录新开 Codex 会话时，把本文件对应小节作为开场上下文。
动手前先用 `git log --oneline -1` 确认自己的 HEAD 与 `main` 一致；不一致先停下来报告。

## 0. 通用规则（每个 lane 都适用）

1. 只在 lane 自己的 worktree 里工作：`C:\Users\123\Desktop\Kore-Rag-worktrees\<lane>`。
2. 只改 `environment-registry.md` §8.1 列出的本 lane 独占目录。
3. `environment-registry.md` §8.2 的共享文件一律不改，需要变更就在回复里提出。
4. 每轮结束前必须：`tsc`（server）+ `vue-tsc`（client）0 错误，`vitest run` 全绿。
5. 提交信息用中文；不 push、不改 `main`。
6. 发现别的模块缺东西，只报告，不跨目录改。

## 1. knowledge（知识库）

- 分支：`feat/knowledge-console`
- 端口 3111 / schema `kore_knowledge`
- 上轮已交付：描述字段全链路、回收站、文档软删与恢复、命中测试、单文档重建、请求目标解析安全修复
- 未闭合：无
- 下一步建议：按 `docs/plan/tasks.json` 里 knowledge 相关未完成项继续

## 2. settings（设置）

- 分支：`feat/settings-console`
- 端口 3112 / schema `kore_settings`
- 上轮已交付：按 v4 基线重建配置项、配置版本发布、运行态覆盖
- 未闭合：AGENTS.md 第 6 条要求的审查 agent 被中断，未取得最终结论
- 下一步建议：先补做代码纯净度与测试达标度审查，再继续功能

## 3. trace（链路追踪）

- 分支：`feat/trace-console`
- 端口 3113 / schema `kore_trace`
- 上轮已交付：v4 页面与动效复刻、虚拟列表、失败 run 错误条、指标滚动、验收脚本逐帧断言
- 未闭合：审查 agent 未取得最终结论（同 settings）
- 下一步建议：先补审查，再处理「评测 Case → 链路追踪来源条」的跨 lane 契约

## 4. eval（评测台）

- 分支：`feat/eval-console`
- 端口 3114 / schema `kore_eval_lane`（测试另用 `kore_eval_test`）
- 上轮已交付：两级导航 13 页、真实知识库数据接线、成本月度汇总下发、种子时间重锚
- 未闭合（会话自己列出、未处理）：
  1. `apps/server/src/modules/eval/eval.service.ts` 711 行，超 400 行硬约束
  2. 成本分项 72/18/10 硬拆，未读 `eval_usage_records`
  3. 新建 run / 索引重建弹窗仍写死「6 分 20 秒 / ¥0.42 / 约 2 分钟 / ¥0.12」
  4. 「保存为版本」「导入用例」「最近 run 点击」只做跳转，未接真实行为
  5. `eval-pages.ts` 13 页已接真实端点却仍标 `source: 'pending'`（11 处），测试把该错误固化
  6. 若干 `?? 0` 违反「无数据显示 —」
  7. schema 测试在 DB 不可用时静默 return
  8. 前端执行器槽位仍按 30 题与 p95 推算耗时
- 依赖：`data-trace-eval-context` 由 trace lane 实现，不要自己造
- 下一步建议：按上面顺序处理，优先 1 和 5（硬约束 + 口径错误）

## 5. integration（集成）

- 分支：`integration-lane`
- 端口 3100 / schema `kore`
- 职责：接收各 lane 的合并、跑全量验证、维护共享文件与 `docs/plan/tasks.json`
- 合并预演已通过：四个功能 lane 依次 merge 0 冲突，结果与基线逐文件一致

## 6. 独立工程：RAGAS 冻结评测集

- 位置：主工作区 `docs/eval/`，不进 lane，也不入库（`docs/eval/frozen/` 已 gitignore）
- 当前状态：40 条冒烟集已生成，独立多样性审查第一轮 FAIL，第二轮被暂停未写回
- 续接入口：`docs/eval/frozen/STATE.md` 的「续接顺序建议」
- 不要把这个工程的改动提交到 Git

## 7. 历史证据分支（只读，勿改）

- `wip/snapshot-1129`（f112be8）：拆分前完整快照
- `archive/*`：各 lane 迁移时的原始提交
- `baseline/lanes-1129`：当前统一基线
## 8. 总集成：自动检查与合并

主工作区提供一条命令，自动完成「冲突预检 → 合并 → 全量验证 → 失败回滚」：

```powershell
cd C:\Users\123\Desktop\Kore-Rag
pnpm lane:check     # 只预演：哪些 lane 有新提交、会不会冲突，不改任何分支
pnpm lane:merge     # 真合并：每个 lane 合并后立刻跑 pnpm verify，失败自动回退
pnpm lane:promote   # 合并全部通过后，把 integration-lane 快进到 main
```

行为说明：

- 只处理 `feat/knowledge-console`、`feat/settings-console`、`feat/trace-console`、`feat/eval-console` 四个功能分支。
- 有未提交改动的 lane 会被跳过，不会替你提交。
- 合并用 `--no-ff`，保留每个 lane 的边界，便于整批回滚。
- 合并后 `pnpm verify` 失败时，`integration-lane` 会 `reset --hard` 回到合并前的 HEAD。
- 脚本不会 push，也不会改任何功能 lane 的工作区。

推荐节奏：某个 lane 说「已完成，可以迁移」后跑一次 `pnpm lane:check`，确认只有它一个有待合并提交，再跑 `pnpm lane:merge`。
