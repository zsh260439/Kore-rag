/**
 * 负责：metrics 分类的评测演示种子数据。
 * 不负责：写入数据库、日期平移或其他分类的数据。
 * 被谁调用：eval-seed 汇总导出，eval-seed-writer 消费。
 */
import type { SeedMetricVersion } from './types.js'

export const SEED_METRIC_VERSIONS: SeedMetricVersion[] = [
  {
    "id": "v6",
    "sha": "5c1e0a9",
    "kind": "全量 120 题",
    "caseCount": 120,
    "tokensLabel": "1.02M",
    "costCny": 1.42,
    "durationMs": 666000,
    "metrics": {
      "recallK": 71,
      "ctxRecall": 64.2,
      "mrr": 0.712,
      "ctxPrec": 62.5,
      "ndcg": 0.664,
      "faith": 79.8,
      "ansRel": 77.4,
      "halluc": 9.2,
      "p95": 12.8,
      "costPerQ": 0.029,
      "fallback": 6.4
    },
    "opt": "基线：正文定长切分 + 单路 BM25，无重排",
    "files": "index/split.py · retrieval/bm25.py",
    "createdAt": "2026-11-12T09:00:00+08:00"
  },
  {
    "id": "v7",
    "sha": "8d2b771",
    "kind": "全量 120 题",
    "caseCount": 120,
    "tokensLabel": "1.08M",
    "costCny": 1.51,
    "durationMs": 582000,
    "metrics": {
      "recallK": 82.6,
      "ctxRecall": 73.8,
      "mrr": 0.782,
      "ctxPrec": 70.1,
      "ndcg": 0.731,
      "faith": 83.6,
      "ansRel": 81.9,
      "halluc": 7.1,
      "p95": 10.1,
      "costPerQ": 0.026,
      "fallback": 5.1
    },
    "opt": "切分改成按章节，向量召回与 BM25 并联后 RRF 融合",
    "files": "index/split.py · retrieval/vector.py · fusion/rrf.py",
    "createdAt": "2026-11-13T09:00:00+08:00"
  },
  {
    "id": "v8",
    "sha": "c93f4e0",
    "kind": "冒烟 30 题",
    "caseCount": 30,
    "tokensLabel": "0.42M",
    "costCny": 0.58,
    "durationMs": 208000,
    "metrics": {
      "recallK": 87.4,
      "ctxRecall": 79.5,
      "mrr": 0.821,
      "ctxPrec": 76.4,
      "ndcg": 0.774,
      "faith": 86.9,
      "ansRel": 85.2,
      "halluc": 5.4,
      "p95": 8.6,
      "costPerQ": 0.024,
      "fallback": 4.2
    },
    "opt": "接 bge-reranker 做二阶段重排，TopN 收到 5",
    "files": "retrieval/rerank.py",
    "createdAt": "2026-11-14T09:00:00+08:00"
  },
  {
    "id": "v9",
    "sha": "2a7c358",
    "kind": "冒烟 30 题",
    "caseCount": 30,
    "tokensLabel": "0.44M",
    "costCny": 0.61,
    "durationMs": 220000,
    "metrics": {
      "recallK": 89.1,
      "ctxRecall": 81.6,
      "mrr": 0.838,
      "ctxPrec": 78.9,
      "ndcg": 0.792,
      "faith": 88.4,
      "ansRel": 87.1,
      "halluc": 4.6,
      "p95": 8,
      "costPerQ": 0.022,
      "fallback": 3.6
    },
    "opt": "查询改写：口语问题补两条同义查询，只做召回不下发",
    "files": "query/rewrite.py",
    "createdAt": "2026-11-15T09:00:00+08:00"
  },
  {
    "id": "v10",
    "sha": "7f10bb2",
    "kind": "全量 120 题",
    "caseCount": 120,
    "tokensLabel": "1.16M",
    "costCny": 1.63,
    "durationMs": 492000,
    "metrics": {
      "recallK": 89.6,
      "ctxRecall": 82.4,
      "mrr": 0.845,
      "ctxPrec": 80.2,
      "ndcg": 0.801,
      "faith": 89.6,
      "ansRel": 88.3,
      "halluc": 4.1,
      "p95": 6.9,
      "costPerQ": 0.019,
      "fallback": 2.9
    },
    "opt": "并发 4 → 8，首 token 命中缓存，去掉串行等待",
    "files": "runtime/pool.py · llm/cache.py",
    "createdAt": "2026-11-16T09:00:00+08:00"
  },
  {
    "id": "v11",
    "sha": "e5a09c4",
    "kind": "全量 120 题",
    "caseCount": 120,
    "tokensLabel": "1.19M",
    "costCny": 1.71,
    "durationMs": 474000,
    "metrics": {
      "recallK": 91.2,
      "ctxRecall": 85.1,
      "mrr": 0.872,
      "ctxPrec": 84.6,
      "ndcg": 0.841,
      "faith": 93.8,
      "ansRel": 91.6,
      "halluc": 2.7,
      "p95": 6.9,
      "costPerQ": 0.018,
      "fallback": 2.1
    },
    "opt": "答案生成加引用校验，没出处的句子重写一遍",
    "files": "generate/answer.py · guard/cite.py",
    "createdAt": "2026-11-17T09:00:00+08:00"
  },
  {
    "id": "v12",
    "sha": "a41f9c2",
    "kind": "全量 120 题",
    "caseCount": 120,
    "tokensLabel": "1.24M",
    "costCny": 1.86,
    "durationMs": 440000,
    "metrics": {
      "recallK": 93.5,
      "ctxRecall": 87.9,
      "mrr": 0.894,
      "ctxPrec": 86.8,
      "ndcg": 0.872,
      "faith": 95.6,
      "ansRel": 93.4,
      "halluc": 1.8,
      "p95": 6.4,
      "costPerQ": 0.017,
      "fallback": 1.4
    },
    "opt": "多路召回融合 + 长片段二次切分，召回率再 +3.7",
    "files": "retrieval/multi.py · index/split.py",
    "createdAt": "2026-11-19T09:00:00+08:00"
  }
]
