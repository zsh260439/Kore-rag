# REAL-CONSOLE 知识库 / 文档 / 索引管理端点实录（C 分区）

- 运行时间：2026-11-24（Asia/Shanghai）
- 分区：C Console 在线管理端点；归属代码 `apps/server/src/modules/knowledge/**`，契约类型 `apps/share-type/src/knowledge.ts`
- 结论：KB CRUD、文档列表 / 上传、单 KB 与聚合统计、索引版本触发端点已装配；计数全部来自真实 `kore` 表 `COUNT/GROUP BY`，空库计数字段为 0，仅无来源标量用 `null`；索引构建端口未注入时诚实返回 501，不伪造构建成功。
- 写库范围仅限 `kore` schema；`public.knowledge_chunks` 不触碰。

## 1. 端点清单

| 方法 | 路径 | 状态 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/console/stats` | 已装配 | 聚合看板总览 |
| GET | `/api/knowledge-bases` | 已装配 | KB 列表（排除 `status='deleted'`） |
| POST | `/api/knowledge-bases` | 已装配 | 创建 KB（名称非空校验） |
| PATCH | `/api/knowledge-bases/:kbId` | 已装配 | 仅允许改名 |
| DELETE | `/api/knowledge-bases/:kbId` | 已装配 | 软删除（`status='deleted'`） |
| GET | `/api/knowledge-bases/:kbId/stats` | 已装配 | 单 KB 文档 / 片段 / 索引版本计数与状态分桶 |
| GET | `/api/knowledge-bases/:kbId/documents` | 已装配 | 文档列表（排除 `deleted_at` 非空），带真实片段数 |
| POST | `/api/knowledge-bases/:kbId/documents/upload?name=` | 已装配 | 原始字节落盘后立即解析、切块并补向量 |
| POST | `/api/knowledge-bases/:kbId/index-versions` | 已装配 | 重建**当前**索引版本；带 label 返回 400，不新建版本 |

- knowledge 控制器为可选装配：fixture 回退路径不挂载，Console 路由保持 404 旧语义。
- CORS 预检已放行 `PATCH/DELETE` 与 `Content-Type/Idempotency-Key` 头。

## 2. 契约与计数口径

### 2.1 响应类型（`share-type/knowledge.ts`）

- `ConsoleStats`：`knowledgeBaseCount, documentCount, chunkCount, indexVersionCount, documents{indexed,processing,failed}, generatedAt`。
- `KnowledgeBaseStats`：`kbId, documentCount, chunkCount, indexVersionCount, documents{indexed,processing,failed,deleted}, indexVersions[]`。
- `IndexVersionSummary`：`id, label, createdAt, documentCount, chunkCount, status`。
- `KnowledgeDocumentSummary`：`id, knowledgeBaseId, name, ext, status, chunkCount, createdAt, updatedAt`。

### 2.2 状态派生规则（不编造构建耗时 / 状态）

- 文档状态分桶：`indexed / processing / failed` 取自 `knowledge_documents.status`；`deleted` 由 `deleted_at IS NOT NULL` 派生。空桶计 0。
- 索引版本 `status`：`chunkCount > 0 → ready`，否则 `dirty`；`failed` 保留契约，当前构建路径不写入该状态。
- 文档 `ext`：扩展名小写提取；无扩展名或尾点为 `null`。
- 计数全部真实 SQL：`count(*)`、`count(DISTINCT document_id)`、`GROUP BY status`；无来源的平均分块、就绪率、最近活动时间等标量本期不聚合（见 §5）。

### 2.3 错误映射

| 错误码 | HTTP | 触发场景 |
| --- | --- | --- |
| `INVALID_INPUT` | 400 | KB / 文档名称空白；文档大小非有限数 / 负数；超 50MB；非法 JSON |
| `NOT_FOUND` | 404 | 未知 KB（含已软删）查询 stats / documents / 改名 / 删除 / 构建 |
| `INDEX_BUILD_PENDING` | 501 | 索引构建端口未注入，或该 KB 无索引版本且解析 / manifest 管线待接 |
| `PROVIDER_ERROR` | 500 | 其余内部错误 |

## 3. 索引构建适配层（A 分区接线）

- 端口 `IndexBuilderPort.buildIndex(kbId, documentIds)`；`a-index-builder.ts` 的 `createAIndexBuilder` 适配检索分区公开 `KnowledgeIndexBuilder`。
- A 定稿签名：`buildKnowledgeIndex({ kbId, indexVersionId, force?, batchSize? })` → `{ kbId, indexVersionId, provider, fingerprint, dimensions, total, embedded, skipped, batches, dimensionRecreated }`；`embedCorpus(texts)` → `number[][] | null`；`reconcileSchema()` → `{ dimensions, recreated }`。本适配层调用与该签名兼容。
- 当前实现：回读该 KB 最新 `index_versions`，调用 `buildKnowledgeIndex({ kbId, indexVersionId })`；构建后直连 `kore.knowledge_chunks` 回读真实 `chunkCount / documentCount`。
- `IndexBuildResult`：`indexVersionId, label, documentCount, chunkCount, status: 'ready' | 'failed'`。
- 缺口（如实标注）：新建 IndexVersion manifest、文档解析 / 切块、按 `documentIds` 过滤尚未由 A 公开 API 暴露；`documentIds` 入参当前透传但过滤能力待 A 开放；该 KB 无索引版本时抛 501 待接，不伪造构建成功。

## 4. 验证记录

### 4.1 集成测试（真实 PG，`knowledge.console.integration.test.ts`，3 用例）

- 聚合计数与直连 SQL 逐一对齐（KB / 文档 / 片段 / 索引版本与状态分桶）。
- KB CRUD + 文档上传往返：创建 → 文档登记（`status=dirty`，`chunkCount=0`）→ 统计回读 → 软删除；种子 UUID 前缀 `9...`，`afterAll` 清理。
- 未知 KB 返回 404 `NOT_FOUND`；既有 KB 在 builder 端口未注入时返回 501 `INDEX_BUILD_PENDING`。
- DB 不可达时集成测试自动跳过。

### 4.2 本地冒烟（2026-11-24，临时端口 3199）

- 3101 被旧 dev 实例（PID 9444）占用（非本轮所起，未杀）；未动该进程，改用临时端口 3199 起新实例验证。
- 只读往返：`GET /api/console/stats` 200 真实计数；`GET /api/knowledge-bases` 200；单 KB `GET /stats` 200；`GET /documents` 200；未知 KB 404。
- 写往返：`POST /api/knowledge-bases` 201 → `POST /api/knowledge-bases/:kbId/documents` 201（`status=dirty`，`chunkCount=0`）→ `GET /stats` 200（1 文档 / 0 片段 / 0 版本）→ `DELETE /api/knowledge-bases/:kbId` 200。
- 探针残留行已硬删除清理；临时启动脚本已删除。

### 4.3 基线计数（直连 SQL，2026-11-24）

`knowledge_bases=1`、活跃 `knowledge_documents=30`、`knowledge_chunks=30`（向量 30/30，embedding 列 `vector(1024)`，指纹 `Qwen/Qwen3-Embedding-0.6B`）、`index_versions=1`；种子 KB `10000000-0000-4000-8000-000000000001`，索引版本 `20000000-0000-4000-8000-000000000001`（label `kore-v1`）；`public.knowledge_chunks=61` 未变。

## 5. 缺口（如实标注，非阻塞）

- **未聚合指标**：02 契约中的平均分块数、就绪率、最近活动时间、活动事件流本批未落地；统计只覆盖文档 / 片段 / 版本计数与状态分桶。
- **文档内容管线**：上传已真实落盘并解析（PDF / DOCX / Markdown / 纯文本）、结构切块、补 embedding；解析失败文档落 `failed` 并回传原因。
- **索引新建管线**：仍只重建当前索引版本，不新建版本行、不写新 manifest；该能力待补（`POST /index-versions` 收到 label 已改为 400，不再静默复用旧版本）。
- **其余管理 API**：queue 编辑、消息重生成 / 反馈、Provider、Prompt、数据集、评测、成本等不在本批范围。
