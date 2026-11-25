# REAL-EMBEDDING 真实 Embedding 实录（A 分区）

- 运行时间：2026-11-24T01:00:29+08:00（Asia/Shanghai）
- 分区：A 真实 embedding；归属 `apps/server/src/modules/llm/embedding/**`、`apps/server/src/modules/retrieval/pg/index-builder.ts`、`embedding-schema.ts`、`pg-retrieval-port.ts`、`retrieval.module.ts`
- 结论：provider 已配置并完成真实向量化；真实模型名 / 维度 / 指纹 / 命中距离均取自 provider 响应与真实查询，未估算补齐；无密钥路径保留 null 实现并诚实空返回。

## 1. 配置项（只记名称，不含值）

| 配置项 | 用途 | 来源 |
| --- | --- | --- |
| `EMBEDDING_API_KEY` | provider 鉴权密钥 | 进程环境变量 / 只读 env 文件兜底；进程内读取，不打印、不入库、不提交 |
| `EMBEDDING_BASE_URL` | OpenAI 兼容接口地址 | 同上 |
| `EMBEDDING_MODEL` | 真实模型名 | 同上 |
| `EMBEDDING_DIMENSIONS` | 真实向量维度 | 同上 |
| `KORE_PROVIDER_ENV_FILE` | 只读 env 文件绝对路径；`process.env` 显式注入优先于文件值 | 环境变量 |

- 密钥纪律：未把原项目 `.env.local` 复制进 kore-rag；代码、日志、证据文档均未记录密钥值；env 文件只做只读解析。
- provider 家族：OpenAI 兼容 `/v1/embeddings`（SiliconFlow 托管），主机记为 `api.siliconflow.cn`；完整地址与密钥脱敏。

## 2. 真实来源 → 接入点

| 能力 | 原项目绝对路径（只读参照） | 新仓库绝对路径 |
| --- | --- | --- |
| provider 装配（OpenAIEmbeddings：apiKey/baseURL/model/dimensions/encodingFormat=float/空串占位） | `C:\Users\123\Desktop\Mustfollow-prompt\apps\server\src\modules\knowledge\pipeline\candidate-retrieval\embedding.service.ts` | `apps/server/src/modules/llm/embedding/http-embedding-port.ts`、`embedding-env.ts`、`create-embedding-port.ts`、`embedding.port.ts` |
| 向量入库 / 补齐（按 KB + 索引版本批量回填） | 原 `knowledge-vector-store.service.ts` 写入路径 | `apps/server/src/modules/retrieval/pg/index-builder.ts` |
| 向量维度对齐（列 / HNSW 索引按真实维度重建，仅 kore schema） | —（本期新增） | `apps/server/src/modules/retrieval/pg/embedding-schema.ts` |
| 检索查询向量注入点 | 原 candidate-retrieval 注入点 | `apps/server/src/modules/retrieval/pg/pg-retrieval-port.ts`、`retrieval.module.ts` |

## 3. 实测指标（真实 provider 响应）

| 指标 | 值 | 口径 |
| --- | --- | --- |
| model | `Qwen/Qwen3-Embedding-0.6B` | 取配置模型名，provider 连通实测通过 |
| dimensions | `1024` | 配置维度；返回向量逐条校验长度一致 |
| fingerprint | `Qwen/Qwen3-Embedding-0.6B:1024` | `model:dimensions`，入库与检索两侧共用 |
| 单条向量维度 | `1024` | 探针 `embed('接口版本与兼容')` 实测 |
| 批量向量维度 | `[1024, 1024]` | 探针 `embedMany(['错误码约定','限流配额说明'])` 实测，等长同序 |
| 探针耗时 | `237 ms` | 单条 + 批量并发本地测量，受网络/排队影响，不作 SLA |
| 迁移写入向量 | `30 / 30` | 真实语料全部经 provider 重嵌（见 REAL-CORPUS.md） |
| 维度重建 | `8 → 1024` | kore schema `knowledge_chunks.embedding` 列与 HNSW 部分索引同步重建；public 列未触碰 |

### 向量通道检索实录（kore 真实库，真实查询向量）

- 查询：「接口版本与兼容规则」
- 向量通道命中 5 条；Top1：`API-SPEC-001-接口版本与兼容 / 接口版本与兼容`，cosine distance `0.3023`。
- 融合后 Top1 同为该文档（bm25 `82.23`，vec `0.691`）。

## 4. 降级与校验口径

- 缺密钥 / BaseURL / 模型 / 合法维度任一：退回 null 端口（`available=false`、`dimensions=null`），`embed` / `embedMany` 一律返回 `null`；向量通道静默空返回，不编造向量。
- 空文本：内部占位串补齐，不破坏批量位置契约。
- 批量校验：返回条数与入参不一致、任一向量维度与配置不符，抛 `EmbeddingProviderError`，不按位置静默回填。
- 超时：单请求 `AbortController` 30s 中止；查询侧 provider 异常降级为向量通道空返回，不重试、不发起第二轮检索。
- 检索侧 `embed` 为异步端口；provider 运行期异常在装配层捕获为空向量，BM25 通道不受影响。

## 5. 测试与类型检查

- `apps/server/tests/embedding.port.test.ts`：6 用例（null 端口、env 解析、BaseURL 去后缀、缺配置降级、mock fetch 批量排序回填、条数/维度校验抛错、HTTP 非 2xx 抛错）。
- `apps/server/tests/index-builder.test.ts`：4 用例（embedCorpus 透传、null provider 不写向量、真实端口批量回填统计、embedMany=null 中止回填）。
- 定向回归：`pg.retrieval.integration.test.ts` 4 通过、`pg.real-kb.integration.test.ts` 4 通过。
- server `tsc -p apps/server/tsconfig.json --noEmit`：本分区新增/改动文件 0 类型错误。

## 6. 仍未消除的缺口

- **无 embedding 缓存**：原项目进程内查询缓存本期未迁移；单轮单次调用，重复同词重复请求 provider。
- **无查询/文档指令前缀**：与原项目一致，未引入 instruction 前缀；如后续换模型需复核指令口径。
- **维度漂移代价**：切换模型导致维度变化时，`reconcileEmbeddingDimension` 会清空 kore 历史向量并重建索引，需全量重嵌。
- **provider 家族单一**：仅适配 OpenAI 兼容 `/embeddings` 一种请求/响应形态。
- **env 文件解析为最小实现**：不做变量插值展开；与 B 分区 `loadEnvFile` 口径独立，未跨分区复用。
