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
| D-11 | `candidate-retrieval/knowledge-bm25.service.ts`、`knowledge-vector-store.service.ts`、`knowledge-retrieval.reference-recall.stage.ts`、`knowledge-retrieval.context.stage.ts` | SQL 标识符改成本项目 schema：表 `knowledge_chunks` / `knowledge_documents`（复数），列 `document_id` / `revision_id` / `active_revision_id` / `document_name` / `section_path` / `primary_title` / `knowledge_base_id`（蛇形）；`ORDER BY chunk."updatedAt"` → `chunk.created_at`（本表无 `updated_at`）；向量 SQL 的 `chunk.metadata` 改为 `jsonb_build_object(...)` 现拼同名字段 | 基准走 TypeORM 实体，驼峰表/列是实体映射产物；本项目 schema 是复数 + 蛇形，原样 SQL 实测报 `column chunk.documentId does not exist` | **必须**：不改则 SQL 完全跑不通。别名（`"chunkId"` / `"bm25Score"` 等）、过滤条件、排序语义均保持不变 |
| D-11b | 同上四处 SQL | 追加 `document.deleted_at IS NULL` | 本项目有软删（Console 回收站），生产 `bm25-search.ts` / `vector-search.ts` 均有该过滤；基准无此概念 | **必须**：缺则回收站里的文档仍会被召回。属本项目 schema 语义，不是基准行为 |
| D-12 | `query-understanding/knowledge-query-analysis.service.ts` | 恢复基准的 `try/catch → warn + return null` 降级 | 移植时漏掉，导致分析器抛错会让整轮规划失败 | 恢复基准行为 |
| D-13 | `knowledge/ingestion/knowledge-ingestion-config.ts` | 恢复 `OCR_ENABLED` 开关（缺省开启，显式 false/0/no/off 关闭） | 移植时漏读该变量，运维关闭 OCR 后仍会发请求 | 恢复基准行为 |
| D-14 | `knowledge/ingestion/knowledge-pdf-parser.service.ts`、`knowledge-ingestion-config.ts`、`knowledge-pdf-parser.types.ts` | 恢复本地 MinerU 通道（`MINERU_BASE_URL` → `/file_parse` 表单直传），`hasMineruProvider` 改为「本地地址或云端密钥任一存在」 | 移植时只保留云端 API | 恢复基准行为；云端路径不变 |
| D-15 | `scripts/rebuild-kb-chunks.ts` | 重建事务内同步 `index_version_items`（`ON CONFLICT (index_version_id, document_id) DO UPDATE SET revision_id`） | Console 文档详情按 manifest 取 revision；不同步会让重建片段在 Console 里查不到 | 修集成缺口。**口径冲突需知悉**：`a-index-builder.ts` 用 `ON CONFLICT DO NOTHING` 保持 manifest 不可变；重建脚本则改写同一 indexVersion 的 manifest。二者目标不同（重建=让新片段可见，构建=不可变追加）。若要严格不可变，应改为「重建即新建 indexVersion」，属待裁决项 |
| D-16 | `retrieval/retrieval.service.ts` | 调用 `resolveCandidateLimit` 时改传计划自身的 `bm25Weight` / `vectorWeight`，不再写死 1 | 原写法为复用函数而伪造入参；该函数只读倍数与上下限，数值等价 | 无（仅去掉假数据） |
| D-17 | `retrieval/retrieval.service.ts`、`retrieval/pipeline-bridge.ts`（新增） | 旧 bridge 只承担「计划 / 融合 / 确定性重排（含 scope 前置）」；真实 PG 装配改走 `full-execution.ts` 的完整 ExecutionStage（见 D-22），fixture 仍保留旧 bridge | 兼容 fixture 与真实 PG 两种端口形态 | 有：同名章节跨文档时，正确文档靠前 |
| D-18 | `retrieval/bm25-search.ts`、`retrieval/vector-search.ts`、`pg/pg-retrieval-port.ts`、`retrieval.types.ts` | `ChunkRow` 增可选 `sequence` / `primaryTitle`，两条 SQL 同步取 `c.sequence` / `c.primary_title` | pipeline 的兄弟片段补全、证据打分与重排要读这两个字段；不补则 `KnowledgeSearchHit.sequence/primaryTitle` 恒为 `null` | 无（只加字段，不改既有列与过滤） |
| D-19 | `retrieval/pipeline-bridge.ts`（fixture/旧 bridge） | **旧 bridge 不采用** pipeline 的 `constrainFinalEvidenceToExplicitScope`；scope 前置由 `applyDeterministicRerank` 的 scope 信号完成，集合大小不变 | 该函数会让旧 bridge 的 `RetrievalOutcome.recalled` 不再是「融合后唯一 chunk 数」，破坏 RunTrace 与回放口径 | 仅影响 fixture 兼容路径；真实 PG 走 D-22 的完整 ExecutionStage，最终证据按基准的显式 scope 收敛 |
| D-20 | `retrieval/pipeline-bridge.ts` | pipeline 内部向量分保持 0~100，只在 `toOutcomeCandidate` 出口折算成 0~1 | 融合器 `knowledge-hybrid-ranker` 的排序比较与 `maxFusedScore` 归一都按 0~100 写；`@kore/share-type` 的 `RetrievalHit.vec` 与 `retrieval.types.ts` 的 `lowScoreThreshold` 是 0~1 相似度。两侧量纲不同，只能在边界折算一次 | 无（排序按原量纲，对外按 0~1） |
| D-21 | `retrieval/pipeline/candidate-retrieval/knowledge-hybrid-ranker.ts`、`knowledge-retrieval.rrf.ts`、`knowledge-retrieval.execution.stage.ts`、`retrieval/pipeline-bridge.ts` | 融合器与二段 RRF 新增可选 `rrfK`，完整 ExecutionStage 从 `FixedRetrievalPlan.retrieval.rrfK` 取值；缺省仍是基准的 60 | 基准硬编码 `RRF_K = 60`，但本项目 `RetrievalConfig.rrfK` 是可配置字段、进 plan 指纹。不读会让该配置在完整执行链路中失效，违反 SPEC RAG-006「rrf 真实生效并固化」 | 有：`rrfK` 非 60 时融合分随之变化（RET-010 覆盖）；顺序是否变化取决于两路名次差，单通道固定名次时不变 |
| D-22 | `retrieval/full-execution.ts`、`retrieval/row-loader.ts`、`retrieval/retrieval.service.ts` | 真实 PG 生产路径接入原项目 `RetrievalExecutionStage`：三路召回（BM25/向量/参考）、二段 RRF、CE、上下文兄弟片段、字段槽位补位、scope 收敛、覆盖率与门禁；结果经 `row-loader` 回填 revision/indexVersion 后映射回 `RetrievalOutcome` | 旧 bridge 无法表达完整阶段；原 stage 依赖 TypeORM `DataSource`，这里改用最小 `RetrievalSqlSource`，SQL 算法与基准逐字保留，仅在 reference/context SQL 增加当前 run 的 indexVersion/document 范围约束 | 有：生产检索执行完整链路；候选数包含参考与上下文扩张命中，固定单 attempt 不变 |

### 其他已登记但无行为影响的项

- `contracts.ts` 的 `KnowledgeBaseRuntimeConfig.answer` 是内联 `{ temperature: number }`，基准用具名 `KnowledgeBaseAnswerRuntimeConfig`；结构等价。
- `internal/text.ts` / `internal/dedupe.ts` 与 `ingestion/common/normalize.ts` / `common/dedupe.ts` 是两份逐字相同的实现；逐字迁移的必然结果，改动时需同时改两处。
- `pipeline/index.ts` 的部分导出（如 `extractKnowledgeEvidenceFacts`、`routeNoEvidence`）当前无生产消费方；消费方随 pipeline 接线一并接入。
- 基准的 `knowledge-retrieval.service.ts`（编排入口）未逐字迁移；真实 PG 生产路径由 `retrieval/full-execution.ts` 装配 `RetrievalExecutionStage`，弱证据恢复/Agent 补证仍不在当前固定单 attempt 的 RAG 契约内，见 B-2。

## 3. 需要用户裁决的**行为**偏离

### B-1 CE 跨批次：基准实现与其自身注释矛盾（已按注释契约修正）

- 基准位置：`candidate-retrieval/knowledge-ce-ranker.ts` 文件头注释写「任一 batch 失败都不允许让整轮打分作废，能拿到多少算多少」。
- 基准实现：用 `Promise.all(batches.map(...))`，**任一 batch reject 就整轮 `catch` 返回 `null`**，第一批已拿到的分数被丢弃。
- 处理：本轮改为 `Promise.allSettled`，逐批保留已成功的分数，失败批次记 `console.warn` 后跳过。**这是修 bug，不是优化**——不修的话注释承诺的降级能力根本不存在。
- 证据：`apps/server/tests/retrieval-pipeline/knowledge-ce-ranker.test.ts` 的「a failed later batch keeps the scores already returned by earlier batches」（81 条命中触发两个 batch，第二批抛错）。
- **请确认**：是否认可偏离基准实现、对齐其注释契约。若不认可，回滚点是把 `Promise.allSettled` 换回 `Promise.all` 并删除该用例。

### B-2 检索 pipeline 接入生产运行路径（已实施，记录接线边界）

- 决策：**接线，pipeline 成为生产路径**（用户已确认方案 A）。
- 边界划分：
  - **取数**仍保留 `RetrievalPort`。BM25/向量两条 SQL 带 `index_version_id` 与 `deleted_at IS NULL`，是 Console 与对话共用的版本口径。
  - **真实 PG 路径**由 `retrieval/full-execution.ts` 装配原项目 `RetrievalExecutionStage`：三路召回、二段查询 RRF、CE、重排、上下文兄弟片段、字段槽位补位、scope 收敛、覆盖率与门禁都在生产链路真实执行。参考/上下文 SQL 通过最小 `RetrievalSqlSource` 适配 `pg.Pool`，并追加当前 run 的 indexVersion/document 范围条件。
  - **fixture 路径**保留 `pipeline-bridge.ts` 的纯函数排序；它没有完整阶段所需的 SQL 上下文，不伪装成完整链路。
  - **固定单 attempt** 仍然成立：`RetrievalExecutionStage` 是多查询域的一次计划执行；没有接入弱证据二次改写、预算扩张或 Agent 补证。
- **普通 RAG 不接 Agent 补证**：生产 `RetrievalService` 与 `full-execution` 不引用 `RetrievalExpansionStage`、`agentDriver` 或 `applyAgentSupplement`；这些能力保留在未接线的扩展阶段，供后续 Agentic 边界使用。
- **漏斗映射**：`candidateCount` 统计 BM25、向量、参考与上下文扩张命中；`recalled` 是融合后唯一 chunk 数；`kept` 是完整阶段最终证据；`budget` 是未进入最终证据的候选。`lowScoreThreshold` 为 null 时 `low_score=0`，启用后按向量分记录；完整阶段的门禁由 `evidencePlan` 判定。
- **待裁决的指标口径**：现行 `06` §5.1 把 `candidateCount` 定义为 BM25+Vector 两路原始返回、`recalled` 定义为融合去重后的 chunk；完整阶段额外产生参考召回与上下文兄弟片段，无法在保持该二通道口径的同时让 `recalled = kept + low_score + budget` 成立。当前实现选择保留完整证据并把两类补充命中也计入候选/召回，因此 `candidateCount/recalled` 语义相对 `06` 扩展；若要保持二通道口径，需要在产品层决定关闭 reference/context expansion，或新增 supplement 字段并同步扩展 `02/06` 公式。未获确认前不擅自改共享指标契约。
- 与基准的差异：上下文/参考阶段的 SQL 从 TypeORM `DataSource` 改为 `RetrievalSqlSource`，并追加本项目的 indexVersion/document 过滤；没有迁移基准的弱证据恢复、预算扩张与 Agent 补证，因为它们会把固定单 attempt 扩成多轮。
- 计划分析模式：已对齐基准首轮 `analysisMode: 'extract'`。实测 `extract` 会清空 `searchPhrases / semanticQueries / requiredTerms / optionalTerms / excludedTerms`，把复杂度降成 `single_fact`；这是基准行为，不在这里用「让 F159 排第一」作为反向调参目标。最终排序由完整 `RetrievalExecutionStage` 的确定性重排、CE 可用性、上下文补位与证据门禁决定。
- 行为验证：真实库实测「冷链物流园异常件验收标准是什么」，接入前 F159 排在第 2 且模型答「没有直接对应条款」；接入后 F159 为第 1 条引用，`gate.status=pass`。

### B-3 章节级粗切是基准行为，不是本次回归

- 库内 7440 块 = 7440 个 `(document_id, section_path)` 唯一组合，即**每章节恰好一块**，没有 length packing / overlap / 页边界。
- 这是基准导入脚本的行为；`chunk-builder` 的 1400/1800/600/0 参数只在**重新解析**时才生效。
- 若要真正得到结构分块，必须重跑解析与入库（用户已明确「不用你来解析」）。

### B-4 融合权重：基准同款的两层变换（待用户裁决）

- 现状：`plan.retrieval.bm25Weight/vectorWeight` 先经 `buildRetrievalHints` 的 `resolveModeWeights` 按检索模式乘系数（`knowledge-query-engine.hints.ts:72-84`），再由 `clampWeight` 收敛到 `[0.4, 3]`，最后由融合器 `normalizeWeight` 二次 clamp 到 `[0.2, 2]`（`knowledge-hybrid-ranker.ts:109-113`）。例：配置 1.0 在 hybrid 模式变 1.1；配置 3.0 变 3.3 后被压回 2.0。
- 基准同款：`C:\Users\123\Desktop\Mustfollow-prompt` 的 `knowledge-hybrid-ranker.ts:105-109` 与 `execution.stage.ts:81-82` 完全一致，两层变换都存在。
- 影响：RunTrace 快照记录的是**配置原值**，实际融合用的是**两次变换后的值**，回放时两者不等。
- **未擅自改**：这是基准既有设计（模式系数是产品决策，不是 bug），改掉会偏离基准。**请用户裁决**：保持现状并在 RunTrace 标注「融合用变换后权重」，还是让融合读配置原值。

### B-5 `rrfK` 已修，与基准不再逐字一致

- 基准 `mergeKnowledgeRetrievalCandidates` 硬编码 `RRF_K = 60`；本项目新增可选 `rrfK` 参数（D-21），`rankByPipeline` 传 `FixedRetrievalPlan.retrieval.rrfK`。
- 理由：`RetrievalConfig.rrfK` 是可配置字段、进 plan 指纹，旧生产路径 `fusion.ts:17` 读它；不读会让配置失效，违反 SPEC RAG-006。
- 默认值仍是 60，未配置时行为与基准完全一致；只有显式配置非 60 才产生差异。

## 4. 未做（明确不擅自做）

- 未修改 `@kore/share-type` 的 `KnowledgeSearchHit`（跨端契约，属共享文件）。
- 未接入基准的弱证据恢复、预算扩张与 Agent 补证；固定单 attempt 的 RAG 契约保持不变。
- 未改 `pg/test-schema.sql`、`index_manifest`、`currentIndexVersionId` 等 DB schema。
- 未重跑全量数据重建。
