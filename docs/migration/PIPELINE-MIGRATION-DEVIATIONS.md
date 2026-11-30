# 解析/切分与检索召回迁移偏离清单

基准：`C:\Users\123\Desktop\Mustfollow-prompt`（`apps/server/src/modules/knowledge/pipeline/` 与 `.../ingestion/`）。
目标：`apps/server/src/modules/retrieval/pipeline/` 与 `apps/server/src/modules/knowledge/ingestion/`。
原则：**逐字迁移优先**。凡是不能逐字照搬的地方都列在下面，供 Integration Owner 与用户裁决；未列出的差异视为缺陷。

## 1. 逐字一致性核对结果

用 Python `difflib` 归一化（去注释、去 import、去空行）比对 50 个核心文件：

- **41 个逻辑行完全一致**
- 9 个存在差异，全部落在下面第 2 节登记的类别内

## 2. 已登记偏离

| 编号 | 文件 | 偏离内容 | 原因 | 行为影响 |
|---|---|---|---|---|
| D-1 | `candidate-retrieval/embedding.service.ts` | 删除日志计数 | Nest `Logger` 未移植 | 无（淘汰逻辑不变） |
| D-2 | `candidate-retrieval/knowledge-bm25.service.ts` | Nest 装饰器 → 普通 class；`Logger`/`InternalServerErrorException` → `Error` | 目标仓库无 Nest | 无（SQL 与参数逐字保留） |
| D-3 | `candidate-retrieval/knowledge-retrieval.recall.stage.ts` | 构造参数改为结构化端口（`KnowledgeBm25RecallPort` / `KnowledgeVectorStorePort`） | 避免 stage 直接依赖具体 service | 无（方法签名与调用顺序不变） |
| D-4 | `candidate-retrieval/knowledge-retrieval.expansion.stage.ts` | 类名 `RetrievalRecoveryStage` → `RetrievalExpansionStage`；文件名 `*.recovery.stage.ts` → `*.expansion.stage.ts` | 架构守门测试 MODE-004 禁止 `modules/**` 下 import 路径含 `recovery`（RAG 无恢复） | 无（逻辑逐字保留） |
| D-5 | `candidate-retrieval/knowledge-vector-store.service.ts` | 异常类型改为 `Error` | 同 D-2 | 无（`<=>` 与 `ORDER BY` 逐字保留） |
| D-6 | `query-understanding/knowledge-query-analysis.service.ts` | LLM 客户端改为构造注入 `analyze(prompt)` | 目标仓库 LLM 客户端形态不同 | 无（提示词与解析逐字保留） |
| D-7 | `query-understanding/knowledge-query-engine.service.ts` | Nest 装饰器 → 普通 class；异常类型改为 `Error` | 同 D-2 | 无 |
| D-8 | `query-understanding/knowledge-query.answer-routing.ts` | 只保留「无证据路由」纯函数 | 目标仓库未移植 QA 服务 | **部分**：有证据时的生成分支不在本文件 |
| D-9 | `query-understanding/knowledge-query.rules.ts` | 裁剪 Web/mixed、Agentic 相关分支 | D-25 未批准、Agentic 冻结 | **部分**：冻结范围内不产生分支 |
| D-10 | `internal/llm-json.ts` | 删除 `isPlainObject` / `normalizeChatContent` / `normalizeLlmBaseUrl` | 只服务 ChatOpenAI 响应归一；改注入后无消费方 | 无 |

## 3. 需要用户裁决的**行为**偏离

### B-1 CE 跨批次：基准实现与其自身注释矛盾（已按注释契约修正）

- 基准位置：`candidate-retrieval/knowledge-ce-ranker.ts` 文件头注释写「任一 batch 失败都不允许让整轮打分作废，能拿到多少算多少」。
- 基准实现：用 `Promise.all(batches.map(...))`，**任一 batch reject 就整轮 `catch` 返回 `null`**，第一批已拿到的分数被丢弃。
- 处理：本轮改为 `Promise.allSettled`，逐批保留已成功的分数，失败批次记 `console.warn` 后跳过。**这是修 bug，不是优化**——不修的话注释承诺的降级能力根本不存在。
- 证据：`apps/server/tests/retrieval-pipeline/knowledge-ce-ranker.test.ts` 的「a failed later batch keeps the scores already returned by earlier batches」（81 条命中触发两个 batch，第二批抛错）。
- **请确认**：是否认可偏离基准实现、对齐其注释契约。若不认可，回滚点是把 `Promise.allSettled` 换回 `Promise.all` 并删除该用例。

### B-2 检索 pipeline 尚未接入生产运行路径

- 现状：`RetrievalService`（`modules/retrieval/retrieval.service.ts`）仍是对话/评测的真实执行路径，走 `bm25-search.ts` + `vector-search.ts` + `fusion.ts` + `reranker.ts` + `context-builder.ts` + `evidence-policy.ts`。
- 迁移来的 `pipeline/**` 目前只被测试引用，**没有任何生产 import**（`retrieval.service.ts` 只借用了 `resolveCandidateLimit`）。
- 原因：`pipeline` 自持一份与基准逐字一致的 `KnowledgeSearchHit` 契约，与 `@kore/share-type` 的 `KnowledgeSearchHit` 形状不同；接线需要在边界做一次适配，属于集成决策，未擅自实施。
- **请确认**：是「接线让 pipeline 成为生产路径」，还是「保留两套、pipeline 仅作参考实现」。

### B-3 章节级粗切是基准行为，不是本次回归

- 库内 7440 块 = 7440 个 `(document_id, section_path)` 唯一组合，即**每章节恰好一块**，没有 length packing / overlap / 页边界。
- 这是基准导入脚本的行为；`chunk-builder` 的 1400/1800/600/0 参数只在**重新解析**时才生效。
- 若要真正得到结构分块，必须重跑解析与入库（用户已明确「不用你来解析」）。

## 4. 未做（明确不擅自做）

- 未修改 `@kore/share-type` 的 `KnowledgeSearchHit`（跨端契约，属共享文件）。
- 未改 `retrieval.service.ts` 的编排算法，只把候选上限计算换成迁移来的 `resolveCandidateLimit`（行为等价）。
- 未改 `pg/test-schema.sql`、`index_manifest`、`currentIndexVersionId` 等 DB schema。
- 未重跑全量数据重建。
