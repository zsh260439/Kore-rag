# REAL-CORPUS 真实语料迁移 + BM25 长查询实录（A 分区）

- 运行时间：2026-11-24T01:00:29+08:00（Asia/Shanghai）
- 分区：A 真实语料迁移、BM25 长查询分词/OR 兜底；归属 `scripts/migrate-original-kb.ts`、`scripts/ingest-kb.ts`、`apps/server/src/common/query-text.ts`、`retrieval/bm25-search.ts`
- 结论：原项目 public Demo 语料只读迁入 kore schema，public 行数前后核对一致；真实文档名/章节/内容保留；长自然问句不再被合取语义卡在空匹配。

## 1. 真实来源 → 接入点

| 能力 | 原项目绝对路径（只读参照） | 新仓库绝对路径 |
| --- | --- | --- |
| 语料数据源（PG public，`KoreAi` 库，本机 `localhost:5433`） | `C:\Users\123\Desktop\Mustfollow-prompt\apps\server\src\database\data-source.ts`；密钥配置 `Mustfollow-prompt\apps\server\.env.local`（只读引用，未复制进仓库） | `scripts/migrate-original-kb.ts`（只读 SELECT → kore 写入） |
| 入库入口（原 `docs/migration/*.md` 切块脚本被替换为真实 KB 迁移） | 原 `scripts/ingest-kb.ts` 示例语料路径 | `scripts/ingest-kb.ts`（薄封装，调用 `runOriginalKbMigration`） |
| 查询归一化（NFKC + 标点归位 + 压空白） | `Mustfollow-prompt\apps\server\src\common\text\normalize.ts` | `apps/server/src/common/query-text.ts`（`normalizeQueryText`） |
| 查询词表 / 信号词抽取 | `Mustfollow-prompt\apps\server\src\modules\knowledge\pipeline\query-understanding\knowledge-query-engine.terms.ts` | `query-text.ts`（停用词剥离 + 词元抽取；不做同义词扩展） |
| BM25 查询执行 | `Mustfollow-prompt\apps\server\src\modules\knowledge\pipeline\candidate-retrieval\knowledge-bm25.service.ts` | `retrieval/bm25-search.ts`（查询表达式组装改走 `buildBm25QueryText`，SQL 构造器语义不变） |

## 2. 迁移口径

- **只读 public**：迁移全程对 public 仅 SELECT；不增删改 public 任何行。
- **只搬活跃修订**：仅迁移 `chunk.revisionId = document.activeRevisionId` 的片段；陈旧修订片段保留在 public，不搬运。
- **主键与保真**：文档 / 修订 / 片段保留原 UUID 作为锚点；文档名、章节路径、正文、扩展名、`sourceKind` 原样保留；原 KB / 文档主键写入片段 `tags`（`migrated-original` / `original-kb:<id>` / `original-doc:<id>` / `primary-title:<title>`），不在日志与证据文档回传。
- **幂等 + prune**：重复执行 `ON CONFLICT DO UPDATE`；源库已不存在的文档按「片段 → 解绑 active_revision → 修订 → 文档」顺序清理；陈旧修订由既有 `pruneStaleRevisions` 收口。
- **向量回填**：有真实 provider 时由索引构建器全量重嵌；无密钥则 embedding 恒 NULL，向量通道诚实空返回。

## 3. 迁移实录计数

### public 只读核对（迁移前后）

| 表 | 迁移前 | 迁移后 | 结论 |
| --- | --- | --- | --- |
| `public.knowledge_bases` | 1 | 1 | 一致，未破坏原数据 |
| `public."knowledge_document"` | 30 | 30 | 一致 |
| `public.knowledge_chunks` | 61 | 61 | 一致 |

### kore schema 计数

| 项 | 迁移前（示例 KB） | 迁移后（真实 KB） |
| --- | --- | --- |
| 文档 | 14 | 30 |
| 片段 | 334 | 30（活跃修订片段；31 条陈旧修订未搬） |
| 非空 embedding | 0 | 30（1024 维，真实 provider 重嵌） |
| prune 旧文档 | — | 14（示例 KB 文档全部清理） |
| 陈旧修订残留片段 | — | 0 |

- 二次执行（幂等复测）：prune 旧文档 `0`，维度不重建（已是 1024），重嵌 `30 / 30`，public 仍 `1 / 30 / 61` 一致。
- 源 KB 名：`eval30-2026-11-17T17-00-33-391Z`（原主键不回传）。
- 文档样例（真实名称保留）：`API-SPEC-001-接口版本与兼容`、`API-SPEC-002-错误码约定`、`API-SPEC-003-限流配额说明`、`CACHE-DESIGN-001-缓存击穿与互斥重建`、`HR-EXP-001-差旅报销标准` 等，共 30 篇。

## 4. BM25 长查询实测（kore 真实库）

查询处理口径：NFKC + 标点归位 → 停用虚词剥离 → 字母数字 token 保留原词、CJK 展开滑动二元组 → 词元以 ` OR ` 连接。仍是单轮单通道检索：无 recovery、无二次检索、无同义词扩展。

| 查询 | 塑形词元 | BM25 表达式（节选） | BM25 命中 | 融合候选 / 召回 / 入证 |
| --- | --- | --- | --- | --- |
| 上传上限是多少 | `上传上限` | `上传 OR 传上 OR 上限` | 3 | 27 / 24 / 4 |
| 请问系统对于用户单次上传的文件大小有没有限制，最大允许上传多少 MB？ | `MB 问系统对于用户单次上传 文件大小 限制 最大允许上传` | `MB OR 问系 OR 系统 OR 单次 OR 上传 OR 文件 OR 大小 OR 限制 OR 最大 OR 允许 …` | 17 | 41 / 27 / 4 |
| 接口版本与兼容规则 | 整段塑形 + bigram OR | `接口 OR 口版 OR 版本 …` | 11 | 48 / 29 / 4 |

### 融合后 Top 命中实录

**查询「上传上限是多少」**

| 通道 | 文档 / 章节 | bm25 | vec(cosine dist) | 入证 |
| --- | --- | --- | --- | --- |
| bm25+vector | API-SPEC-003-限流配额说明 / 限流配额说明 | 2.89 | 0.515 | 是 |
| bm25+vector | EVAL-RAG-003-分块策略参数 / 分块策略参数 | 2.77 | 0.439 | 是 |
| bm25+vector | HR-EXP-001-差旅报销标准 / 差旅报销标准 | 3.72 | 0.286 | 是 |
| vector | API-SPEC-001-接口版本与兼容 / 接口版本与兼容 | — | 0.376 | 是 |

**查询「接口版本与兼容规则」（对照正例）**

| 通道 | 文档 / 章节 | bm25 | vec(cosine dist) | 入证 |
| --- | --- | --- | --- | --- |
| bm25+vector | API-SPEC-001-接口版本与兼容 / 接口版本与兼容 | 82.23 | 0.691 | 是 |
| bm25+vector | API-SPEC-004-认证与密钥管理 / 认证与密钥管理 | 3.68 | 0.403 | 是 |
| bm25+vector | CACHE-DESIGN-003-限流与熔断 / 限流与熔断 | 4.49 | 0.375 | 是 |
| bm25+vector | API-SPEC-003-限流配额说明 / 限流配额说明 | 3.40 | 0.374 | 是 |

## 5. 诚实缺口与未消除项

- **主问题在真实 KB 内无直接答案**：30 篇真实文档中不含「文件上传大小限制 / 上传上限 / 50MB」类条目；主问题 Top 命中为近似相关（住宿上限、限流配额、召回上限）。答案生成侧必须按证据不足口径作答，不得据此编造上传限额结论。
- **陈旧修订未迁移**：public 中 31 条非活跃修订片段保留原样，未搬运到 kore；如需历史版本比对，需另开迁移口径。
- **未复用 public 既有向量**：kore 向量全部经真实 provider 重新嵌入，未直接复制 public 存量 1024 维向量。
- **示例规划文档未删除**：`docs/migration/` 下 SPEC/PRD 等规划文件原样保留、未被覆盖；kore schema 内的示例 KB 片段已在迁移中 prune。
- **长查询 OR 兜底提高了召回**：候选噪声随之上升，精排 / gate / 证据阈值口径沿用既有策略，未在本分区调整。
- **端到端真实生成**：本分区只保证检索与语料；真实 KB → 真实生成的端到端复测待装配接线（C）与生成侧（B）汇合后进行。

## 6. 测试与类型检查

- 定向单测：`query-text.test.ts` 5 通过、`query-text.or.test.ts` 4 通过、`embedding.port.test.ts` 6 通过、`index-builder.test.ts` 4 通过。
- 定向 PG 集成：`pg.retrieval.integration.test.ts` 4 通过、`pg.real-kb.integration.test.ts` 4 通过（真实库可达即跑，不可达 skip）。
- server `tsc -p apps/server/tsconfig.json --noEmit`：本分区新增/改动文件 0 类型错误。
