# REAL-QA 真实验收实录

- 运行时间：2026-11-23T16:19:04.063Z
- 脚本：`scripts/real-qa-smoke.ts`（`pnpm demo:kb`）
- PG：`postgres://postgres:****@localhost:5433/KoreAi`，schema=`kore`，KB=`10000000-0000-4000-8000-000000000001`，indexVersion=`20000000-0000-4000-8000-000000000001`，片段数=334（非活跃 revision 残留 0，检索不参与命中）

## 1. 启动方式

- 后端 HTTP（端口 3101）：入口 `startServer(3101)`（`apps/server/src/bootstrap/bootstrap.ts`，经 `@kore/server` 导出；内部 `createChatModule()` 默认 real 装配 + `createHttpServer(controller).listen(3101)`）。当前未登记独立 server start script，本地联调在装配根调用该入口即可。
- 前端开发：`pnpm --filter @kore/client dev` → http://localhost:5173/

## 2. 主问题（自然语言问句）：上传上限是多少

- 答案全文：

```
以下回答基于检索片段抽取生成，未调用大模型。《04-实施路线与人工审查.md》（Kore-Rag 实施路线、TDD 门禁与人工审查 / 14. 停止并请求人工介入的条件）：- 需要改变双控件、三种过程状态、RAG 单 attempt 或 Agentic 强制思考。
- 需要改变 Demo 既有 UI、十一项指标、共享事件、DB schema 或上传上限。
- 测试只能靠硬编码、假工具、删除断言或修改正确基线变绿。
- 原源码事实与 01 审计不一致。
- 跨 Worktree 所有权冲突、migration 冲突或共享契约漂移。
- 需要访问未授权目录、密钥、真实用户数据或他人未提交改动。[[1]]《07-外部多Agent开发与Git-Worktree规范.md》（Kore-Rag 外部多 Agent 开发与 Git Worktree 规范 / 12. Review 与停止条件）：出现以下情况必须暂停并请求人类介入：
- 需要改变 Demo 既有布局/样式/交互，或新增控件影响响应式。
- 需要改变 RAG 单 attempt、双控件或 Agentic 强制思考语义。
- 需要修改共享事件、DB schema、十一项指标或上传上限。
- 测试无法在不伪造核心逻辑的情况下通过。
- 发现原源码事实与审计文档不一致。
- 需要暴露密钥、访问未授权目录或操作他人 Worktree。
- 视觉差异无法确认是字体抗锯齿还是实际偏差。[[2]]《PRD.md》（Kore-Rag 产品需求文档（PRD） / 10. 外部开发目标与非目标）：外部开发必须支持多个 Agent 在隔离 Git Worktree 中按 TDD 迁移，契约、测试、实现和 review 可追踪。该要求不属于 Kore-Rag 产品内部 Agent 功能。
当前不做：
- 重新设计一套视觉主题。
- 在 RAG 中实现自主规划、多轮补证或权威性自我校验。
- 用模板、预写文本或假工具冒充 Agentic 真实思考。
- 在本轮创建 Kore-Rag、执行 migration、编写业务代码或实际创建 Git Worktree。
- 把文档完成等同于实现和测试完成。
仍需 G0 最终确认：
- D-13：上传上限 20MB→Demo 50MB。
- D-14：D…[[3]]
```

### 引用清单

| 编号 | 文档 | 章节 | BM25 score | chunkId | 片段 |
| --- | --- | --- | --- | --- | --- |
| [1] | 04-实施路线与人工审查.md | Kore-Rag 实施路线、TDD 门禁与人工审查 / 14. 停止并请求人工介入的条件 | 10.08 | `109366a1-9144-4bd6-8217-9087ac97db33` | - 需要改变双控件、三种过程状态、RAG 单 attempt 或 Agentic 强制思考。 - 需要改变 Demo 既有 UI、十一项指标、共享事件、DB schema 或上传上限。 - 测试只能靠硬编码、假工具、删除断言或修改正确基线变 |
| [2] | 07-外部多Agent开发与Git-Worktree规范.md | Kore-Rag 外部多 Agent 开发与 Git Worktree 规范 / 12. Review 与停止条件 | 9.35 | `dc96d5fe-b193-4dcf-87df-8fb9e02fb44a` | 出现以下情况必须暂停并请求人类介入： - 需要改变 Demo 既有布局/样式/交互，或新增控件影响响应式。 - 需要改变 RAG 单 attempt、双控件或 Agentic 强制思考语义。 - 需要修改共享事件、DB schema、十一项 |
| [3] | PRD.md | Kore-Rag 产品需求文档（PRD） / 10. 外部开发目标与非目标 | 7.45 | `2e142128-511f-407b-87e8-ac116f71e60c` | 外部开发必须支持多个 Agent 在隔离 Git Worktree 中按 TDD 迁移，契约、测试、实现和 review 可追踪。该要求不属于 Kore-Rag 产品内部 Agent 功能。 当前不做： - 重新设计一套视觉主题。 - 在  |

### 真实指标

| 指标 | 值 |
| --- | --- |
| 终态 status | ok |
| 终态事件 | run.completed |
| stopReason | — |
| gate | pass |
| retrievalAttempts | 1 |
| candidateCount | 6 |
| recalled | 6 |
| kept | 3 |
| cites（标记次数） | 3 |
| citedEvidenceCount | 3 |
| citedDocumentCount | 3 |
| citationErrors | [] |
| drops | {"low_score":0,"duplicate":0,"budget":3} |
| model | extractive-evidence |
| usage | {"input":null,"output":null,"total":null,"source":"unknown"} |
| ttft / genMs | 42 / 1 |
| stream | {"chunks":4,"batches":null,"chars":980,"ms":0,"rate":null,"peak":980} |
| 事件数 | 19 |

#### 阶段 span

| span | service | status | ms |
| --- | --- | --- | --- |
| prepare_run | runs | ok | 0 |
| rewrite_query | query | skipped | 0 |
| hybrid_retrieval | retrieval | ok | 40 |
| answer_generation | generation | ok | 1 |

## 3. 对照诊断（术语形式查询）：上传上限 50MB

- 答案全文：

```
以下回答基于检索片段抽取生成，未调用大模型。《00-迁移总纲.md》（Kore-Rag 迁移总纲与变更预审 / 5. 本轮提请 review 的全部重要变更）：| D-12a | mode/think 分别进入 run/queue 快照                         | 用户已确认   | `agentic+think=false` 非法；composer 后续切换不改活跃 / 排队 run                           |
| D-13  | 上传上限采用 Demo 的 50MB                                   | **待确认** | 原后端为 20MB；推荐 50MB 可配置、代码硬上限 50MB，大文件异步解析                              …[[1]]《04-实施路线与人工审查.md》（Kore-Rag 实施路线、TDD 门禁与人工审查 / 14. 停止并请求人工介入的条件）：- 需要改变双控件、三种过程状态、RAG 单 attempt 或 Agentic 强制思考。
- 需要改变 Demo 既有 UI、十一项指标、共享事件、DB schema 或上传上限。
- 测试只能靠硬编码、假工具、删除断言或修改正确基线变绿。
- 原源码事实与 01 审计不一致。
- 跨 Worktree 所有权冲突、migration 冲突或共享契约漂移。
- 需要访问未授权目录、密钥、真实用户数据或他人未提交改动。[[2]]《04-实施路线与人工审查.md》（Kore-Rag 实施路线、TDD 门禁与人工审查 / 3. P0：G0 文档与变更审查 / 工作）：- 确认 D-01～D-24；重点确认双控件、三种过程状态、RAG 优先和外部 Worktree。
- 决定待项 D-13 上传 50MB、D-14 指标展示/发布阈值、D-25 RAG 固定 Web/mixed。
- 为每份文档记录版本、hash、reviewer 和批准范围。[[3]]
```

### 引用清单

| 编号 | 文档 | 章节 | BM25 score | chunkId | 片段 |
| --- | --- | --- | --- | --- | --- |
| [1] | 00-迁移总纲.md | Kore-Rag 迁移总纲与变更预审 / 5. 本轮提请 review 的全部重要变更 | 12.89 | `afdd9257-0323-4d7e-801f-2a498cf91a3a` | \| D-12a \| mode/think 分别进入 run/queue 快照 \| 用户已确认 \| `agentic+think=false` 非法；composer 后续切换不改活跃 / 排队 run \| \| D-13 \| 上 |
| [2] | 04-实施路线与人工审查.md | Kore-Rag 实施路线、TDD 门禁与人工审查 / 14. 停止并请求人工介入的条件 | 10.08 | `109366a1-9144-4bd6-8217-9087ac97db33` | - 需要改变双控件、三种过程状态、RAG 单 attempt 或 Agentic 强制思考。 - 需要改变 Demo 既有 UI、十一项指标、共享事件、DB schema 或上传上限。 - 测试只能靠硬编码、假工具、删除断言或修改正确基线变 |
| [3] | 04-实施路线与人工审查.md | Kore-Rag 实施路线、TDD 门禁与人工审查 / 3. P0：G0 文档与变更审查 / 工作 | 5.70 | `8058efad-c17d-4aa2-873e-14711e0e80a2` | - 确认 D-01～D-24；重点确认双控件、三种过程状态、RAG 优先和外部 Worktree。 - 决定待项 D-13 上传 50MB、D-14 指标展示/发布阈值、D-25 RAG 固定 Web/mixed。 - 为每份文档记录版本、 |

### 真实指标

| 指标 | 值 |
| --- | --- |
| 终态 status | ok |
| 终态事件 | run.completed |
| stopReason | — |
| gate | pass |
| retrievalAttempts | 1 |
| candidateCount | 9 |
| recalled | 9 |
| kept | 3 |
| cites（标记次数） | 3 |
| citedEvidenceCount | 3 |
| citedDocumentCount | 2 |
| citationErrors | [] |
| drops | {"low_score":0,"duplicate":0,"budget":6} |
| model | extractive-evidence |
| usage | {"input":null,"output":null,"total":null,"source":"unknown"} |
| ttft / genMs | 27 / 0 |
| stream | {"chunks":4,"batches":null,"chars":881,"ms":0,"rate":null,"peak":881} |
| 事件数 | 19 |

#### 阶段 span

| span | service | status | ms |
| --- | --- | --- | --- |
| prepare_run | runs | ok | 0 |
| rewrite_query | query | skipped | 0 |
| hybrid_retrieval | retrieval | ok | 26 |
| answer_generation | generation | ok | 0 |

## 4. 诚实缺口

- 无真实 embedding provider：embed 恒 null，向量通道空返回，本轮仅 BM25 单通道。
- 无真实 LLM 生成：答案由 ExtractiveGenerator（model=extractive-evidence）基于检索片段本地抽取拼装；无 tokenizer，usage 置 null（source=unknown），ttft/genMs 为本地测量值，不是 provider 计量。
- 示例 KB：由 scripts/ingest-kb.ts 幂等入库的 docs/migration 文档切片，不是生产语料。
- 答案仅基于检索片段拼装，未做独立事实校验；证据不足时由门禁输出受限回答。
- run / 事件 / 会话历史为进程内内存登记，重启丢失；无 DB 持久化、无长连接推送。

## 5. 缺陷记录

（本轮运行未记录他人代码缺陷）

## 6. 已修复对照（本轮复测）

- **[query-shaping] fixed**：查询塑形缺口已消除：本轮主问题 kept=3、cites=3、gate=pass；返修前自然问句 0 命中（候选/召回/保留/引用均 0，门禁 blocked）。
- **[revision-prune] fixed**：旧修订残留已收敛：本轮非活跃 revision 片段 0 条；返修前残留 59 条（检索 SQL 经 active_revision_id 过滤不参与命中）。
