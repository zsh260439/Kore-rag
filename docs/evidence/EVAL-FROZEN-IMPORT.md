# 冻结评测集对接说明

日期：2026-11-29
数据源：`C:\Users\123\Desktop\Kore-Rag\docs\eval\frozen`

## 1. 真实字段与落库映射

冻结集结构（`smoke.json` / `full.json`）：

```json
{
  "id": "SMK-001",
  "source_format": "pdf_native",
  "query_type": "single_hop",
  "difficulty": "easy",
  "question": "...",
  "ground_truth": "...",
  "reference_contexts": ["..."],
  "source_file": "S01-...pdf",
  "expected_behavior": "refuse"
}
```

| 冻结字段 | eval 表字段 | 说明 |
|---|---|---|
| `id` | `eval_cases.case_key` | `SMK-001` / `FUL-001` |
| `question` | `eval_cases.question` | 原样 |
| `ground_truth` | `eval_cases.answer` | 原样，不做摘要 |
| `reference_contexts` | `eval_cases.reference_contexts` | jsonb 原始数组 |
| `reference_contexts` | `eval_cases.evidence` | 映射为 `{document, snippet, score:null}`，供 Case 页证据列表 |
| `query_type` | `eval_cases.query_type` | `single_hop / multi_hop / table_extract / ambiguous / negative` 原样保留 |
| `query_type` 的 UI 投影 | `eval_cases.kind` | `single_hop/table_extract → fact`，`multi_hop/ambiguous → multi`，`negative → refusal` |
| `difficulty` | `eval_cases.difficulty` | 原样 |
| `source_format` | `eval_cases.source_format` | 原样 |
| `source_file` | `eval_cases.source_file` | 原样 |
| `source_file` 前缀 | `eval_cases.source_doc_id` | `S01` / `F028` |
| `expected_behavior` | `eval_cases.expected_behavior` | 缺省按 `negative` 推导 `refuse`，其余 `answer` |
| 无 | `eval_cases.score/passed/why/spans` | 留空占位，等真实 run 回填 |
| 数据集 | `eval_dataset_versions.split/meta` | `smoke`/`full` 与分布、源文件哈希 |

## 2. 实际导入结果（eval lane）

- `冻结冒烟集`：40 题，`fact 22 / multi 14 / refusal 4`，当前数据集。
- `冻结全量集`：500 题，`fact 275 / multi 175 / refusal 50`。
- `gold_fact_count`：冒烟集无独立 facts 数组，存 0 占位，UI 显示 `—`；全量集按 `corpus.json` 计算为 4998。
- 两套集合的 `source` 分别为 `docs/eval/frozen/smoke/smoke.json`、`docs/eval/frozen/full/full.json`。

## 3. 幂等与校验

- 数据集以 `source` 路径为幂等键；重复导入保持原 label，不新增版本。
- case 按 `(dataset_version_id, case_key)` UPSERT，稳定 id 保留已有 `eval_case_runs`；只删除冻结文件中已不存在的旧题。
- 源文件哈希变化时才清理该数据集的旧逐题结果；哈希未变不会误删评测记录。
- 两个文件先全部解析，再在一个事务内落库；任一文件非法都不会留下半套数据。
- 未知 `query_type`、非法 `reference_contexts`、缺字段会在入口抛错，不静默落库。
- 全量集缺少或损坏 `corpus.json` 会显式失败，不把 gold fact 数落成 0。
- `meta.sourceSha256` 记录源文件哈希，后续可核对冻结集是否被替换。

## 4. 运行方式

```ts
await service.seedFrozen(
  'C:/Users/123/Desktop/Kore-Rag/docs/eval/frozen',
  'smoke'
)
```

不传目录时默认使用仓库内 `docs/eval/frozen`。

## 5. 已知边界

- `docs/eval/frozen/` 在主工作区被 `.gitignore` 忽略，不在当前分支产物中；部署/CI 需要挂载或复制该目录后才能导库。
- 当前共享契约仍只有 `fact/multi/refusal` 三型；`query_type/difficulty/source_format` 已落库，但页面暂不展示，待契约扩展后再对齐。
- 尚未执行真实评测 run，`score/passed/why/spans` 均为空；Case/报告页会显示诚实空态或 `—`。
