# Migration Ledger（Kore-Rag）

规则见 `04-实施路线与人工审查.md` §13 与 `07` §6.3。每行必须有唯一 `changeId`、需求/测试 ID、旧→新映射、动作、理由、行为 fixture、RED/GREEN 证据、回滚点。

## 1. 召回 28 → 9（本期）

动作：`keep` 迁移主体 / `merge` 逻辑保留换边界 / `rewrite` 保留目标换实现 / `delete` 不进入新仓库。

| changeId | 旧文件（原行数） | 新文件 | 动作 | 理由与行为 fixture |
|---|---|---|---|---|
| ML-01 | `embedding.service.ts`(114) | `providers/embedding.provider.ts`（本期未建，P5） | keep | 外部 embedding 适配；模型指纹/维度/超时，P5 集成 |
| ML-02 | `knowledge-bm25.service.ts`(106) | `retrieval/bm25-search.ts` | merge | 保留 BM25 SQL 与 active scope；本期输出可断言 SQL+参数（G0-N2） |
| ML-03 | `knowledge-vector-store.service.ts`(105) | `retrieval/vector-search.ts` | merge | 保留距离→相似度换算与 active revision 过滤 |
| ML-04 | `knowledge-ce-ranker.ts`(131) | `retrieval/reranker.ts` + CE provider | merge | CE 失败不清空融合候选；本期只保留 CE 分数应用入口 |
| ML-05 | `knowledge-hybrid-ranker.ts`(96) | `retrieval/fusion.ts` | merge | 双路加权与 RRF 只保留一种实现 |
| ML-06 | `knowledge-retrieval.rrf.ts`(120) | `retrieval/fusion.ts` | merge | RRF `Σ w/(60+rank)`；k 入快照 |
| ML-07 | `knowledge-retrieval.candidates.ts`(128) | `retrieval/fusion.ts` | merge | 同 chunk 保留 matchedBy 与各通道原始分 |
| ML-08 | `knowledge-retrieval.rerank.ts`(119) | `retrieval/reranker.ts` | merge | 确定性保护词/信号排序，不做无依据硬过滤 |
| ML-09 | `knowledge-retrieval.context-select.ts`(146) | `retrieval/context-builder.ts` | merge | 多样性选段 + token 预算 + 去重 |
| ML-10 | `knowledge-retrieval.context.stage.ts`(258) | `retrieval/context-builder.ts` | merge | 统一 EvidenceBundle，不再单设 stage class |
| ML-11 | `knowledge-retrieval.coverage.ts`(144) | `retrieval/evidence-policy.ts` | merge | gate 只输出 pass/degraded/blocked |
| ML-12 | `knowledge-retrieval.evidence-score.ts`(100) | `retrieval/evidence-policy.ts` | merge | 证据分只作解释与选择，不伪报正确率 |
| ML-13 | `knowledge-retrieval.scope-match.ts`(245) | `retrieval/evidence-policy.ts` | merge | 保留结构化编号族、兄弟冲突、排除词信号 |
| ML-14 | `knowledge-retrieval.scope-selection.ts`(151) | `retrieval/evidence-policy.ts` | merge | documentId 优先，禁止跨 KB / 旧 revision |
| ML-15 | `knowledge-retrieval.reference-evidence.ts`(60) | `retrieval/evidence-policy.ts` | rewrite | 只读 documentRole/tags，未标注不猜角色 |
| ML-16 | `knowledge-retrieval.reference-recall.stage.ts`(307) | 常规混合召回 + metadata filter | delete | SQL LIKE 猜角色必须删除；fixture：文件名含“规范”但无标签不得被硬提升 |
| ML-17 | `knowledge-retrieval.query-domain.ts`(63) | `query/fixed-plan.ts` | merge | 输出 keyword/semantic 查询域；RAG 只建一次计划 |
| ML-18 | `knowledge-retrieval.plan-merge.ts`(55) | `query/fixed-plan.ts` | delete（RAG） | RAG 无第二计划可合并；Agentic 阶段按 planDiff 重建 |
| ML-19 | `knowledge-retrieval.plan-rules.ts`(93) | `retrieval/recovery-policy.ts`（不创建） | delete（RAG） | 弱证据扩张属于 Agentic 恢复，RAG 必须无恢复 |
| ML-20 | `knowledge-retrieval.limits.ts`(49) | `retrieval/retrieval.constants.ts` | merge | 只留共享默认值与硬上限，执行值进 run 快照 |
| ML-21 | `knowledge-retrieval.recall.stage.ts`(112) | `retrieval/retrieval.service.ts` | merge | 内联双路召回编排 |
| ML-22 | `knowledge-retrieval.execution.stage.ts`(261) | `retrieval/retrieval.service.ts` | merge | 内联 候选→融合→重排→上下文→gate |
| ML-23 | `knowledge-retrieval.recovery.stage.ts`(204) | 无（Agentic 阶段重建） | delete（RAG） | RAG 不得有恢复；架构测试守门 |
| ML-24 | `knowledge-retrieval.agent-candidates.ts`(158) | `knowledge_search` 真实重查（P8） | delete | 空候选必须重新查索引，不筛空气 |
| ML-25 | `knowledge-retrieval.debug.ts`(58) | `runs/run-payload.ts` | merge | 映射 Demo trace/query/retrieval/stages/hits |
| ML-26 | `knowledge-retrieval.run.types.ts`(111) | `retrieval/retrieval.types.ts` | merge | 内部可变状态不外泄 |
| ML-27 | `knowledge-retrieval.types.ts`(20) | `retrieval/retrieval.types.ts` | merge | 跨端 DTO 放 share-type |
| ML-28 | `knowledge-retrieval.service.ts`(134) | `retrieval/retrieval.service.ts` | rewrite | 唯一编排入口，不再 new 多层 stage |

量化：28 → 9 生产文件（不含 recovery-policy），测试文件不设上限。

## 2. 其他模块（本期）

| changeId | 区域 | 本期落地 | 动作 | 说明 |
|---|---|---|---|---|
| ML-40 | query-understanding 15 + evidence-gating 9（目标 6） | `query/fixed-plan.ts`、`query/rewrite.service.ts`、`query/rag-query.service.ts` | merge | 一次 route、一份 plan；RAG 无第二阈值 |
| ML-41 | workspace chat 27（目标 5～6） | `chat/run-queue.ts` | merge | 同会话串行 + FIFO + 快照不可变 |
| ML-42 | answer-generation 7（目标 5） | `runs/run-payload.ts`、`runs/process-narrative.ts`、`runs/run-event-writer.ts` | merge | 故障句不入 answer；默认二次内容修补删除 |
| ML-43 | Agent 18 | 不实现 | delete（本期） | 合同保留，执行器待 G-AGENTIC-START |

## 3. 本轮 RED/GREEN 证据

见 `docs/evidence/`：每个阶段一份 RED 日志与 GREEN 日志，含命令、断言、commit SHA。
