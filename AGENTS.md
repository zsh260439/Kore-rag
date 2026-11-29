# Kore-Rag 项目准则入口

本文件是**执行入口、硬约束摘要与权威文档指针**，不是规则正文。完整规则唯一来源是 `docs/migration/`；冲突时按 `SPEC.md` §1 与 `00-迁移总纲.md` §3 的优先级裁决：

1. 用户最新明确决定
2. `PRD.md` / `SPEC.md`
3. `koreai-app.html` 的最终 computed style、DOM 与既有交互
4. `00`～`07` 专项附件
5. 原项目源码与旧规格声明

## 每次开工先读

- `docs/migration/SPEC.md`：§1 权威顺序、§3 模式契约、§4 RAG 执行、§5 过程投影、§7 NDJSON、§9 TDD、§10 测试清单、§13 验收门
- `docs/migration/PRD.md`：§4 双控件、§5 三种过程状态、§7 UI 基线、§9 用户故事
- `docs/migration/00-迁移总纲.md` §3/§8、`02-目标架构与契约.md`、`03-功能迁移矩阵.md`
- `docs/migration/04-实施路线与人工审查.md` §2/§14、`05-前端重构与验收.md` §1/§3/§9/§10、`06-指标口径与验收基线.md`、`07-外部多Agent开发与Git-Worktree规范.md` §5/§7/§12
- `docs/migration/G0-决策记录.md`、`docs/decisions.md`、`docs/declined.md`
- `docs/migration/CODEGEN_RULES.copy.md` 与全局 `C:\Users\123\.codex\AGENTS.md`
- `docs/plan/tasks.json`（任务唯一事实源）、`docs/evidence/EXEC-LOG.md`、`HANDOFF.md`（状态快照，需按原文复核）

## 视觉基准

- 唯一参考文件：`C:\Users\123\WorkBuddy\2026-11-13-00-32-07\koreai-app.html`
- SHA256：`3090CB0A5FBB5C47EC8788676C2000422D3D14DDEE491E0FE9B7B41483474D8B`
- 以最终 CSS 层叠后的 computed style、DOM 和真实交互为准；不得只看文件前段旧规则，也不得用摘要覆盖实测值。
- 1440×900 最终实测：`--bg:#faf9f6`、`--panel:#fff`、`--side:#fcfcf9`、`--line:#e5e9e4`、`--t1:#202a30`、`--accent:#176b75`、`--r2:8px`、`--r4:12px`；主壳展开 236px、收起 64px；`.thread .wrap` 最大宽度 824px；`.composer` 760px；`.page` 最大宽度 1240px。
- `05` 中的 `#fbfbfc`、`.wrap 728px` 等是旧锚点，已被真实 HTML 后段覆盖；涉及视觉时先重新测量，不把旧附件值当最终值。
- Demo 的 `mockSSE`、随机业务数、静态答案、假 RRF/CE、假成本/进度/错误栈不得进入实现。

## 产品与架构不变量

- 单一 AppShell，主导航为对话、知识库、链路追踪、设置、评测台；Console 使用 `#kc-root` 独立壳。
- `mode` 与 `think` 独立：`agentic + think=false` 返回 `400 INVALID_RUN_OPTIONS`；`processKind` 只能是 `dots | template | reasoning`。
- RAG 固定单计划、单次知识库 attempt、无自主 recovery、无动态工具；direct 的 `retrievalAttempts=0`；think 只改变过程投影，不改变检索计划。
- Web/mixed（D-25）与 Agentic（`G-AGENTIC-START`）未批准前保持冻结，不伪造执行、思考、工具或来源。
- 共享契约只放 `apps/share-type`；客户端、服务端和测试消费同一类型与 fixture，不复制第二套契约。
- DB 是会话、消息、配置、文档、版本、评测与成本的唯一持久事实源；Redis/BullMQ 可重建，不能作为唯一事实。
- 无数据为 `null`，UI 显示 `—`；不得用 0、100 或随机数补齐。检索漏斗必须满足 `duplicate = candidateCount - recalled` 与 `recalled = kept + low_score + budget`。
- `answer.delta` 只含真实答案；`reasoning.delta` 只进过程区；错误、停止和降级用独立事件表达。

## 编码硬约束

- 遵守 `CODEGEN_RULES.copy.md`：禁止类型系统已保证场景的重复校验、无意义可选链/空值合并、冗余数组判空、`!!`、`=== true`、无业务处理的 `try/catch`。
- 外部不可信数据只在入口边界校验一次，内部靠 TypeScript 类型流转；极低概率并发/边界问题须说明发生概率并获用户确认后再加防御。
- 单次使用逻辑就近内联，不提前抽象；非必要不拆辅助函数。
- 纯业务逻辑单文件不超过 400 行；后端按 `modules/<domain>/` 的 `controller/service/module` 三件套组织，私有依赖收进模块内部子目录。
- Vue SFC 固定 `<template>` → `<script>` → `<style>`，无对应块可省略；新增/修改组件必须保持 `sfc-order.test.ts` 绿色。
- 前端只用 Tailwind（`@theme` 映射 Demo 变量）与项目已安装的 shadcn-vue 官方组件；不引入第二套组件库或新主题。shadcn-vue 改动先走 CLI `info/docs/search/diff`，不凭名字猜 API，不手抓 GitHub 源文件。
- 业务状态、检索分数、指标、成本、耗时和成功结论不得由前端生成；演示 fixture 必须明确标注。
- 所有 Git 提交标题和正文使用中文；任务 ID、路径、命令、哈希和代码标识符可保留原文。

## 命令执行与踩坑

1. 简单系统命令可以使用 PowerShell。
2. 涉及批量文件、中文编码、复杂路径或大量文本处理时，优先编写一次性 Python 脚本。
3. 同一种执行方式连续失败两次后立即停止重试。
4. 先说明失败原因，再选择其他方案，不要反复修改路径、引号和转义方式盲目执行。
5. 文件操作前确认目标路径，完成后检查处理结果。

本机现状（2026-11-29 实测，已用 `uv run` 拉取独立解释器）：

- `python` / `python3` 在 PATH 上指向 `%LOCALAPPDATA%\Microsoft\WindowsApps\` 的 0 字节应用商店存根，执行返回 9009，**不能用**。
- 可用的调用方式：`C:\Users\123\.local\bin\uv.exe run --python 3.12 python -X utf8 <script.py>`，uv 已缓存 CPython 3.12.13。
- 备用绝对路径（Kimi 运行时自带，含完整标准库）：`D:\KimiData\daimon-bundle\runtime\python\cpython-3.12\python.exe`。
- `C:\Users\123\.local\bin\python3.11.exe` 是 uv 跳板，底层解释器已缺失，**不可用**。

**中文输出必须显式指定 UTF-8**，否则默认 cp950 直接 `UnicodeEncodeError`：

```powershell
$uv = 'C:\Users\123\.local\bin\uv.exe'
& $uv run --python 3.12 python -X utf8 scripts\oneoff\my-task.py
```

脚本内也可 `sys.stdout.reconfigure(encoding='utf-8')` 兜底。读取/写入文件一律显式 `encoding='utf-8'`。

踩坑记录：任何命令实际报错或结果非预期，按全局规则第 7 条立刻追加到 `C:\Users\123\.codex\pitfalls\<lane>.md`；可复现的坑由集成会话合并进 `C:\Users\123\.codex\ENVIRONMENT-QUIRKS.md`。
## TDD 与验收

- 每个行为先写有效 RED（真实断言失败，不是 import/语法/环境失败），再写最小实现变 GREEN，最后在绿色状态下重构。
- 禁止删断言、放宽正确断言、mock 被测核心逻辑或改基线让测试变绿；修改已评审测试须说明原因并 review。
- 主分支只接收“测试 + 实现 + 证据”整体绿色；UI 基线由 Test Owner 维护，UI Owner 不得自行更新截图。
- 功能完成必须同时具备：真实 API/DB 来源、空/加载/失败/取消状态、可追踪测试 ID、无 mock 业务数据、指标口径可追溯。
- 当前任务门禁以 `docs/plan/tasks.json` 为准；`TASKS.md` 是生成视图，不手改。

## 当前已知缺口

- `T-11` UI-001 像素级/切片验收仍待完成；`T-12` 上传解析段未实现；`T-14` D-25 未批准；`T-16` Agentic 冻结。
- 附件只登记元数据，文件内容不落盘、不解析、不进检索；知识库索引构建端口未就绪时返回 `501 INDEX_BUILD_PENDING`。
- 评测台与设置页无真实端点，当前为诚实空态与禁用动作；队列等待项仍为进程内存；附件 GET/DELETE 端点未装配。

## 停止并请求确认

- 要改双控件、三种过程状态、RAG 单 attempt、Agentic 强制思考或 Demo 既有布局/样式/交互。
- 要改共享事件、DB schema、十一项指标、上传上限（D-13 已确认 50MB）或引入新领域。
- 测试只能靠硬编码、假工具、删断言或改正确基线变绿。
- 原源码事实与审计文档不一致，或需要访问密钥/未授权目录/他人未提交改动。

> 规则正文与例外说明以 `docs/migration/` 原文为准；本文件只负责让后续会话快速回到正确入口。
