# Kore-Rag 外部多 Agent 开发与 Git Worktree 规范

版本：v1.0-review.1  
日期：2026-11-22  
状态：迁移协作预案；本文件不代表已创建仓库、分支或 Worktree  
适用范围：**外部重构开发 Agent**，不是 Kore-Rag 产品内部的 Agentic 功能。

## 1. 目标与基本原则

目标是在不改变技术栈、不破坏 Demo UI、不混淆 RAG/Agentic 的前提下，让多个外部 Agent 可以并行完成契约、TDD、RAG 后端和 Vue UI，并由人类统一审查和集成。

强制原则：

1. 一个 Worktree 只承担一个明确 lane；一个文件同一时间只有一个 owner。
2. 共享契约先冻结，测试先失败，功能后实现，主分支只收绿色交付。
3. Agent 不直接推 main、不自行合并 PR、不修改别人的 Worktree、不强行覆盖共享基线。
4. 任何规范偏差先写 change request，经用户/集成 owner 批准后实施。
5. 每个 PR 必须能追溯到 PRD、SPEC、测试 ID、旧模块映射和回滚点。
6. 当前只启动 RAG lanes；Agentic 外部开发 lane 等 G-RAG 后另行批准。

## 2. 推荐工作区布局

不要把 Worktree 放在主仓库内部，避免 Vite、测试扫描和 IDE 递归索引。

```text
C:\Users\123\Desktop\
  Kore-Rag\                         # main / integration，仅集成 owner 写
  Kore-Rag-worktrees\
    contracts\                      # 文档与共享契约
    tdd-rag\                        # RAG 测试、fixtures、视觉基线
    rag-backend\                    # NestJS RAG 实现
    demo-ui\                        # Vue Demo 复刻与过程组件
    agentic-backend\                # 未来，G-RAG 后才创建
```

主分支建议为 `main`。功能分支：

| Worktree | 分支 | 外部 Agent 角色 |
|---|---|---|
| `contracts` | `docs/contracts` | Contract Owner |
| `tdd-rag` | `test/rag-contracts` | Test Owner |
| `rag-backend` | `feat/rag-core` | RAG Backend Owner |
| `demo-ui` | `feat/demo-ui` | UI Owner |
| `agentic-backend` | `feat/agentic-core` | 未来 Agentic Owner |

## 3. 未来初始化命令（仅供批准后执行）

前置条件：G-CONTRACT 已由用户批准；`C:\Users\123\Desktop\Kore-Rag` 已有初始 main commit 和可安装的 monorepo 骨架。

```powershell
$root = 'C:\Users\123\Desktop\Kore-Rag'
$wt = 'C:\Users\123\Desktop\Kore-Rag-worktrees'

git -C $root worktree add "$wt\contracts" -b docs/contracts
git -C $root worktree add "$wt\tdd-rag" -b test/rag-contracts
git -C $root worktree add "$wt\rag-backend" -b feat/rag-core
git -C $root worktree add "$wt\demo-ui" -b feat/demo-ui

git -C $root worktree list
```

依赖安装在各 Worktree 分别执行，使用同一个 pnpm store 可以节省磁盘，但 `node_modules` 不共享：

```powershell
pnpm --dir "$wt\contracts" install --frozen-lockfile
pnpm --dir "$wt\tdd-rag" install --frozen-lockfile
pnpm --dir "$wt\rag-backend" install --frozen-lockfile
pnpm --dir "$wt\demo-ui" install --frozen-lockfile
```

本任务当前没有执行上述命令。若 Kore-Rag 尚未初始化，不能绕过 G0 直接拿这些命令创建业务代码。

## 4. 文档如何进入新仓库

用户批准文档后，将以下文件作为新仓库 `docs/migration/` 的只读开工包：

- `PRD.md`、`SPEC.md`。
- 本外部开发规范。
- `00`～`06` 专项附件。
- `CODEGEN_RULES.md` 的项目内副本或明确只读引用；若复制，记录来源 hash 和日期。
- 真实 Demo HTML 作为视觉事实源，记录路径/hash；不把 mock JS 当业务实现。

Contract Owner 负责复制和校验，不在复制时擅自改写。后续变更通过 PR 和版本号完成。

## 5. 目录所有权

| 路径 | 唯一写 owner | 其他人 |
|---|---|---|
| `docs/migration/**` | Contract Owner | 只读；变更提交 request |
| `apps/share-type/**` | Contract Owner | 只读并依赖已合并版本 |
| `tests/**`、`fixtures/**` | Test Owner | 实现 Agent 不修改正确断言 |
| `apps/server/**` | RAG Backend Owner | 只读；通过接口协作 |
| `apps/client/**` | UI Owner | 只读；通过接口协作 |
| root `pnpm-workspace.yaml`、CI、lint 配置 | Integration Owner | 需 PR |
| DB migrations | 当前 RAG Backend Owner | 其他 lane 禁止并行写 migration |
| Agentic modules | 未来 Agentic Owner | RAG lane 不提前实现 |

共享类型沿用原技术栈中的 `apps/share-type`，由 Contract Owner 独占维护；不得让 client/server 各自复制不同的 mode/event 类型，也不另建第二套 contracts 包。

## 6. TDD 跨 Worktree 交接

### 6.1 顺序

```text
G-CONTRACT
  ↓
Contract PR 合并 main
  ↓
Test Owner 从 main 写 RAG 合同/行为/UI 测试 → 本地 RED → 提交测试 commit
  ↓
Backend / UI 分别 cherry-pick 自己需要的测试 commit
  ↓
最小实现 → GREEN → REFACTOR → 全量相关回归
  ↓
功能 PR（包含测试 commit + 实现 + 证据）→ 集成 owner review → 合并
```

RED 测试分支不单独合入 main，避免 main 长期失败。功能分支合并时必须包含对应测试，因此不会先有无测试实现，也不会有长期无实现测试。

### 6.2 测试提交拆分

Test Owner 至少分为：

1. `test(rag): add fixed pipeline contract tests`：MODE/RAG/PROC 后端与纯函数。
2. `test(chat): add dual controls and process projection tests`：UI-001～003、过程组件。
3. `test(e2e): add rag lifecycle coverage`：E2E-001～002。

Backend/UI 只 cherry-pick 与自己相关的 commit。E2E 可在两者集成后由 Integration/Test Owner 激活；不得通过 mock 整个后端或整个前端伪造通过。

### 6.3 RED/GREEN 证据

每次提交/PR 记录：

```text
Requirement IDs: PRD-RAG-02 / SPEC §4
Test IDs: RAG-001, RAG-002
RED commit: <sha>
RED command: <exact command>
RED assertion: <expected vs actual>
GREEN commit: <sha>
GREEN command: <exact command>
Regression: <typecheck/lint/coverage/integration>
Artifacts: <CI link>
```

大日志放 CI artifacts，不将临时截图、数据库、node_modules 或密钥提交仓库。

## 7. 并行开发协议

### 7.1 Contract Owner

- 冻结 `ExecutionMode/RunOptions/ProcessKind`、RunPayload、NDJSON 和 API schema。
- 提供模式组合、事件顺序和错误 schema 的语言无关 JSON fixture。
- 未经 review 不改变 Demo 字段和十一项指标。
- 发现 Spec 问题时只提交变更提案，不在 backend/UI 分支顺手改契约。

### 7.2 Test Owner

- 从真实 Demo 捕获视觉基线，记录浏览器、字体、viewport、hash。
- 编写有效 RED；不得写依赖随机 timer、静态假命中或未实现 Agentic 的当前测试。
- 维护 fixture 和测试数据；不替实现 Agent 修改业务代码。
- UI 基线更新只能由 Test Owner 根据用户批准的差异执行，UI Owner 无权自行更新截图让测试变绿。

### 7.3 RAG Backend Owner

- 只实现 `mode='rag'` 执行器和固定检索主链。
- 不 import 原 AgentService 作为 RAG 快捷路径，不创建动态 recovery。
- 保留算法，按 01 映射整合薄壳；每个结构 PR 附行为 fixture。
- Agentic 只实现共享类型，不实现假 planner、假 reasoning 或占位成功响应。

### 7.4 UI Owner

- 按最终 computed style 复刻 Demo，不创建新主题。
- 实现独立 ModeSwitch、RAG Think 开关、三点、伪 CoT 投影和 Agentic 强制思考状态。
- 所有真实数据来自 contracts/API/store；禁止 mockSSE、假命中、假计时器。
- 不改共享 API 类型；发现后端契约缺口，向 Contract Owner 提交 request。

### 7.5 Integration Owner（建议由人类或单独集成 Agent 担任）

- 审查所有权、需求追踪、RED/GREEN、UI 差异和回滚。
- 控制合并顺序、解决跨 lane 冲突、运行集成 E2E。
- 未经用户批准不宣布 G-RAG 完成，不启动 Agentic lane。

## 8. 环境隔离

每个 Worktree 使用独立 `.env.local`，至少隔离：

| 资源 | 规则示例 |
|---|---|
| PostgreSQL database | `kore_rag_rag_backend`、`kore_rag_demo_ui` |
| Redis/BullMQ | 独立 Redis DB 或唯一 prefix，禁止共用队列名 |
| Server port | 每 lane 独立，如 3101/3102，仅示例，实际登记后使用 |
| Vite port | 每 lane 独立，如 5171/5172 |
| Docker Compose project | `kore-rag-<lane>`，独立 volume/network |
| Vector/index fixture | 独立 schema/database，禁止互相清库 |
| 浏览器 profile | Playwright 独立 output/profile |

端口和 DB 名在 `docs/migration/environment-registry.md` 登记。`.env.local`、provider key、数据库 dump、真实用户文档不得提交。

不同 lane 不共享一个正在运行的 Docker volume。需要相同数据时使用版本化 fixtures 导入，而不是连接别人的开发库。

## 9. 分支同步与冲突处理

1. 功能开始前从最新 main 创建/同步分支。
2. Contract PR 合并后，所有 lane 必须 rebase/merge 最新 main，再继续。
3. 每个工作日或跨契约变更后同步一次，避免长期漂移。
4. 不直接读取另一 Worktree 的未提交文件作为依赖；通过已推送 commit、PR 或 Contract release 协作。
5. 冲突优先保留已批准契约；不能靠“接受两边”制造重复事件或字段。
6. 禁止对共享分支 force push；个人功能分支需要 history rewrite 时先通知集成 owner。

## 10. 合并顺序

当前 RAG 推荐：

```text
1. docs/contracts
2. feat/rag-core（已包含对应测试）
3. feat/demo-ui rebase 最新 main（已包含对应测试）
4. 集成环境激活 E2E / 视觉 / migration rehearsal
5. 修复 PR（仍由对应 owner 完成）
6. G-RAG 人工验收
```

若 UI 需要联调，可使用 Backend PR 的预览环境或已推送 commit，不提前把半成品合入 main。

Agentic 未来从已通过 G-RAG 的 main 新建 Worktree，禁止从长期落后的 RAG 功能分支分叉。

## 11. Commit 与 PR 模板

Commit 使用 Conventional Commits：

```text
test(rag): add single-attempt contract
feat(rag): implement fixed retrieval plan
feat(chat): add independent mode switch
refactor(retrieval): merge forwarding stages
docs(spec): clarify agentic reasoning events
```

PR 必须包含：

```markdown
## 需求与范围
- PRD / SPEC / Test IDs:
- 本 PR 不做什么:

## 旧→新映射
- 原模块/文件:
- 新模块/文件:
- 删除及理由:

## TDD 证据
- RED commit / 失败断言:
- GREEN commit / 命令:
- 覆盖率与回归:

## UI（如适用）
- Demo hash / 浏览器 / viewport:
- 基线 diff:
- 人工确认:

## 风险与回滚
- 数据/事件/API 影响:
- 回滚 commit 或 migration:
- 未解决差异:
```

缺少上述证据、超出所有权或包含未声明 Spec 变更的 PR 不进入合并。

## 12. Review 与停止条件

出现以下情况必须暂停并请求人类介入：

- 需要改变 Demo 既有布局/样式/交互，或新增控件影响响应式。
- 需要改变 RAG 单 attempt、双控件或 Agentic 强制思考语义。
- 需要修改共享事件、DB schema、十一项指标或上传上限。
- 测试无法在不伪造核心逻辑的情况下通过。
- 发现原源码事实与审计文档不一致。
- 需要暴露密钥、访问未授权目录或操作他人 Worktree。
- 视觉差异无法确认是字体抗锯齿还是实际偏差。

## 13. 完成与清理

只有 Integration Owner 在 PR 合并、tag/回滚点记录后清理 Worktree：

```powershell
git -C C:\Users\123\Desktop\Kore-Rag worktree list
# 确认对应分支已合并且无未提交改动后，才移除指定 Worktree。
```

外部 Agent 不自行删除 Worktree、分支、数据库或证据。G-RAG 后保留 contracts、tdd 和集成环境，供 Agentic lane 复用。
