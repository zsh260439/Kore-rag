# REAL-QA 真实验收实录（双用例）

- 运行时间：2026-11-23T17:48:44.531Z
- 脚本：`scripts/real-qa-smoke.ts`
- 生成器：deepseek-flash（真实 LLM 生成：model=deepseek-flash，usage 来自 provider 响应（source=provider）。）
- PG：`postgres://postgres:****@localhost:5433/KoreAi`，schema=`kore`，KB=`10000000-0000-4000-8000-000000000001`，indexVersion=`20000000-0000-4000-8000-000000000001`
- 语料基线替换：旧示例库（14 文档 / 334 片段）已被真实语料替换；本轮 kore 30 文档 / 30 片段 / 30 条 1024 维向量，public 原样未动。

## 1. 启动方式

- 本脚本为进程内真实验收：`createChatModule()` 默认 real 装配（真实 PG 检索端口 + llm 工厂 defaultGenerator + PgRuntimeStore），不经 HTTP 端口。
- 浏览器逐 delta 实测在独立 3102 后端实例 + 独立前端实例上进行，截图见 `docs/evidence/ui/`；Main 的 3101 未被打扰。

## 2. 主用例（真实语料支撑）：接口版本与兼容规则

- 答案全文：

```
接口版本与兼容规则如下：

- 对外接口采用 URL 版本号，版本一旦发布不得做破坏性变更 [1]。
- 路径形如 /v1/、/v2/ [1]。
- 新增可选字段不算破坏性变更 [1]。
- 删除字段、修改字段类型、收紧取值范围属于破坏性变更，必须升大版本 [1]。
- 弃用流程：发布弃用公告，标注弃用日期；旧版本至少保留 6 个月；6 个月后返回 410 Gone，不再返回兼容逻辑 [1]。
- 字段命名统一蛇形命名（snake_case）；同一含义在不同版本中不得改名 [1]。
- 版本记录：v1.1 2026-09-08，弃用保留期由 3 个月延长为 6 个月 [1]。
```

- Top1 命中：API-SPEC-001-接口版本与兼容（章节 接口版本与兼容），BM25=82.97，向量距离=0.6906，通道=[bm25, vector]

### 引用清单

| 编号 | 文档 | 章节 | BM25 score | chunkId | 片段 |
| --- | --- | --- | --- | --- | --- |
| [1] | API-SPEC-001-接口版本与兼容 | 接口版本与兼容 | 82.97 | `5cd2f9b1-1d8b-4a22-aebd-a98b06ce18a3` | 接口版本与兼容 概述 对外接口采用 URL 版本号，版本一旦发布不得做破坏性变更。 版本规则 路径形如 /v1/、/v2/。 新增可选字段不算破坏性变更。 删除字段、修改字段类型、收紧取值范围属于破坏性变更，必须升大版本。 弃用流程 发布弃 |

### 真实指标与断言

| 指标 | 值 |
| --- | --- |
| 终态 status | ok |
| 终态事件 | run.completed |
| stopReason | — |
| gate | pass |
| retrievalAttempts | 1 |
| candidateCount | 48 |
| recalled | 29 |
| kept | 4 |
| cites（标记次数） | 7 |
| citedEvidenceCount | 1 |
| citedDocumentCount | 1 |
| citationErrors | [] |
| drops | {"low_score":0,"duplicate":19,"budget":25} |
| model | deepseek-flash |
| usage | {"input":1018,"output":185,"total":1203,"source":"provider"} |
| ttft / genMs | 707 / 1146 |
| stream | {"chunks":185,"batches":null,"chars":291,"ms":639,"rate":455.4,"peak":291} |
| 事件数 | 200 |
| 事件序列 | run.accepted → stage.started → stage.completed → stage.started → stage.completed → route.decided → stage.started → stage.completed → retrieval.completed → evidence.completed → stage.started → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → stage.completed → citations.ready → stream.metrics → run.completed |
| 检索断言 retrievalOk | 通过（kept>0 且引用证据>0） |
| 编造防护 | 通过（未出现 50MB / 具体上限数值） |
| 持久化读回 | persisted=true，status=ok，事件=200，匹配=true |

#### 阶段 span

| span | service | status | ms |
| --- | --- | --- | --- |
| prepare_run | runs | ok | 0 |
| rewrite_query | query | skipped | 0 |
| hybrid_retrieval | retrieval | ok | 201 |
| answer_generation | generation | ok | 1146 |

## 3. 诚实降级用例（证据不足）：上传上限是多少

- 答案全文：

```
知识库摘录中没有“上传上限”的相关信息，无法据此回答。现有摘录只涉及限流配额、分块策略参数、差旅报销标准和接口版本兼容，均未提及上传大小或上传数量上限。
```

- Top1 命中：API-SPEC-003-限流配额说明（章节 限流配额说明），BM25=3.30，向量距离=0.5138，通道=[bm25, vector]

### 引用清单

（本轮无合法引用映射）

### 真实指标与断言

| 指标 | 值 |
| --- | --- |
| 终态 status | ok |
| 终态事件 | run.completed |
| stopReason | — |
| gate | pass |
| retrievalAttempts | 1 |
| candidateCount | 27 |
| recalled | 24 |
| kept | 4 |
| cites（标记次数） | 0 |
| citedEvidenceCount | 0 |
| citedDocumentCount | 0 |
| citationErrors | [] |
| drops | {"low_score":0,"duplicate":3,"budget":20} |
| model | deepseek-flash |
| usage | {"input":1050,"output":48,"total":1098,"source":"provider"} |
| ttft / genMs | 674 / 939 |
| stream | {"chunks":48,"batches":null,"chars":76,"ms":347,"rate":219.02,"peak":76} |
| 事件数 | 63 |
| 事件序列 | run.accepted → stage.started → stage.completed → stage.started → stage.completed → route.decided → stage.started → stage.completed → retrieval.completed → evidence.completed → stage.started → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → answer.delta → stage.completed → citations.ready → stream.metrics → run.completed |
| 检索断言 retrievalOk | 不作硬断言（kept>0 且引用证据>0；弱相关片段的引用映射随 LLM 输出浮动，本轮=未通过） |
| 编造防护 | 通过（未出现 50MB / 具体上限数值） |
| 持久化读回 | persisted=true，status=ok，事件=63，匹配=true |

#### 阶段 span

| span | service | status | ms |
| --- | --- | --- | --- |
| prepare_run | runs | ok | 0 |
| rewrite_query | query | skipped | 0 |
| hybrid_retrieval | retrieval | ok | 82 |
| answer_generation | generation | ok | 939 |

## 4. 诚实缺口

- 向量通道按 EMBEDDING_* 环境配置装配；embedding provider 不可用 / 异常时诚实空返回，本轮实际通道以 trace.hits[].matchedBy 为准（未配置时仅 BM25 单通道）。
- 生成器按 provider 配置选择：已配置走真实 LLM（usage.source=provider）；未配置或调用失败诚实降级抽取式或落 err 终态，不静默成功、不伪造 usage。
- run / 事件 / 终态 payload 经 PgRuntimeStore 落 PG kore schema；各 run 的持久化读回结果见 metrics.persisted 字段。
- 事件流经 tracker.subscribe 长连接 NDJSON 推送；本脚本进程内回放事件序列（eventSequence），浏览器逐 delta 实测见 docs/evidence/ui/。
- 示例 KB：由 scripts/ingest-kb.ts 幂等迁移的原项目真实文档切片，不是生产语料。
- 答案仅基于检索片段 / provider 生成，未做独立外部事实校验；证据不足时由门禁输出受限回答。

## 5. 缺陷记录

（本轮运行未记录他人代码缺陷）

## 6. 已修复对照（本轮复测）

- **[revision-prune] fixed**：旧修订残留已收敛：本轮非活跃 revision 片段 0 条。
