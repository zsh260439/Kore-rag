# 评审与修正记录（第 1 轮）

日期：2026-11-23
范围：`apps/share-type`、`apps/server`（retrieval / query / runs / chat）、`scripts/rag-smoke.ts`
方式：两个独立只读评审 Agent（编码规范合规 / 规范符合性与缺陷），评审结论由执行 Agent 逐条复源码后处置。

## 1. 评审发现并已修正（影响正确性）

| 编号 | 问题 | 位置 | 修法 | 证据 |
|---|---|---|---|---|
| F-01 | 检索期间 abort 后异常冒泡，run 无终态、execute reject | `rag-run-executor` 检索分支 | 统一 try/catch：abort→stopped、范围错误→INVALID_INPUT、其余→PROVIDER_ERROR；中止后不再写摘要事件 | RAG-009b「检索中被 abort」 |
| F-02 | provider 抛错时丢弃已发 delta，`trace.ans` 与流不一致（违反 06 §3 硬验收） | `generate` 分支 | 以累积 buffer 为唯一答案来源，错误只进终态 | RAG-009b「中途抛错」 |
| F-03 | 空回答被记为 ok | 同上 | 空文本→err `EMPTY_MODEL_RESPONSE` | RAG-009b「空文本」 |
| F-04 | 融合层按 limit 截断但 recalled 取合并全量，`recalled = kept + low_score + budget` 会破 | `fusion.ts` | 融合不再截断；limit 只作为 SQL 候选上限；`RetrievalOutcome.candidateLimit` 上报真实值 | RAG-002b（40 候选） |
| F-05 | span `start` 实际是结束偏移（start > ms） | `beginStage/endStage` | 开始时记录 start、结束时记录 ms；skipped 阶段 ms=0 | smoke `run-dots.payload.json` stages |
| F-06 | ttft 用 generator 相对时间，漏掉检索等待；stream.ms 等同 genMs；rate/peak 恒 null | `buildStreamTrace` | ttft=首个 delta 相对 run 起点；ms=首末 delta 间隔；rate/peak 由真实字符与 1 秒窗口计算 | 同上 `trace.ttft`/`generation.stream` |
| F-07 | `cites` 统计含悬空标记，与 06「合法引用标记出现次数」不符 | `mapCitations` | 返回 `markerCount/validMarkerCount`，cites 取 valid | RAG-007b |
| F-08 | 引用可能映射到越界 indexVersion / document | `mapCitations` | 增加 scope 校验，越界进 `OUT_OF_SCOPE_CITATION` | RAG-007b 越界用例 |
| F-09 | direct 路由被写成 `gate=blocked/not_executed` | `run-payload` | direct 显式 `pass + not_required:<route>` | smoke 直答路径 |
| F-10 | 队列允许 `agentic+think=false` 入队，直到执行器才抛 | `RunQueue.enqueue` | 入队即 `assertRunOptions`，非法组合不进队列 | MODE-002 入队用例 |
| F-11 | 改写无条件删「的」，破坏「目的/标的」等实词 | `rewrite.service` | 只去前缀、疑问后缀、句末标点，不删实词 | RAG-003「目的/标的」用例 |
| F-12 | 寒暄前缀匹配把 `highway/history` 判为 direct | `fixed-plan` | 改为整词集合匹配 | RAG-001 用例 |
| F-13 | 配置未 clamp，`finalK=100` 可直接进执行 | `createFixedPlan` | 计划期 `clampConfig`，执行期不再二次修正 | 常量收敛 |
| F-14 | planId 未包含 candidateMultiplier/targetChars/ceEnabled 等执行配置 | `hashPlan` | 指纹纳入完整执行配置 | RAG-001（同输入同 ID） |
| F-15 | 证据模板在 coverage=null 时宣称「覆盖满足需求」 | `process-narrative` | pass 且无需求时改为「未配置证据需求，不做覆盖判定」 | PROC-004b |
| F-16 | 架构测试只 grep 单文件静态 import | `architecture.test.ts` | 递归扫描 `src/modules/**` 全部 import；补「retrieval 不依赖 runs」 | MODE-004 |

## 2. 已识别、本期不修（有明确理由，需在下阶段处理）

| 编号 | 问题 | 理由 | 归属 |
|---|---|---|---|
| D-01 | `plan.requirements` 恒为空，真实 gate 只能判「有/无证据」 | 证据需求应由查询分析产出，本期未实现查询分析；伪造需求会制造假 degraded | P2（查询分析） |
| D-02 | CE 分与排除词在 RAG 路径恒为 null/[] | 无 CE provider 与否定词解析；算法本身已保留并有单测（重排用例），接线在 P5 | P5（provider 接线） |
| D-03 | 检索 SQL 以构造器 + 端口 fixture 验证，未连真实 PG/pgvector | 本期无数据库环境（G0-N2）；过滤条件已可断言，P5 用同条件跑集成 | P5 |
| D-04 | seq 由内存 buffer 分配，跨进程恢复会从 1 重来 | 本期无持久化事件表；P3 引入 DB seq 与幂等 | P3 |
| D-05 | 终态 `messageId/partialMessageId` 恒为 null | 本期无消息表；已显式置 null 而非伪造 ID | P3 |
| D-06 | `RunQueue.steer` 只写不读 | 插话语义是「入队 + 下一轮执行」，真正的 pending message 关联需要消息表 | P3 |

## 3. 测试变更说明（需 review）

| 测试 | 变更 | 原因 |
|---|---|---|
| RAG-003「改写后计划记录 rewrittenQuery」 | 期望值由「冷链药品运输温度要求」改为「冷链药品的运输温度要求」 | 原期望隐含「删除所有『的』」，会破坏「目的/标的」等实词，属规范外的语义漂移；新期望保留实词，同时新增「实词不被改写」用例防止回退 |

## 4. 未采纳的评审建议

| 建议 | 不采纳原因 |
|---|---|
| 删除 `rerankCandidates` 的 CE 分支与 `excludedTerms` | 属原项目真实算法（01 ML-04/ML-08），删除等于丢算法；已改为补单测覆盖，不再是无覆盖死分支 |
| 把 `budget` 拆成 topK/token/内容重复三个字段 | 02 §5.3 明确 budget 涵盖 topK/token/context 限制；新增字段属契约变更，需先改 02 |
| 用 AST/依赖图替代源码正则做架构测试 | 当前无 TS AST 依赖；正则已从单文件扩到全目录 + import 白名单，先满足「能挡住回潮」；AST 化列入 P5 工具链 |
