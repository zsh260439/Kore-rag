/**
 * 负责：traces 分类的评测演示种子数据。
 * 不负责：写入数据库、日期平移或其他分类的数据。
 * 被谁调用：eval-seed 汇总导出，eval-seed-writer 消费。
 */
import type { SeedSpan, SeedTrace } from './types.js'

export const SEED_SPANS: SeedSpan[] = [
  {
    "name": "查询分析",
    "ms": 110,
    "note": "查询分析 · 110ms — 意图与槽位抽取完成，本轮未触发查询改写。",
    "input": "当前问题 + 历史 0 轮\nmodel=deepseek-flash · rewrite=on",
    "output": "intent=fact_lookup\ndomains=[ops]\nslots=[首次响应时限, 止损时限]\nrewrite=skipped",
    "tokens": 0
  },
  {
    "name": "候选召回",
    "ms": 210,
    "note": "候选召回 · 210ms — BM25 12 条 + 向量 18 条，RRF 后 16 条进入重排。",
    "input": "query=原问\ntopK=8 · hybrid=bm25+vector",
    "output": "bm25=12\nvector=18\nfused=16 (rrf k=60)",
    "tokens": 0
  },
  {
    "name": "重排",
    "ms": 274,
    "note": "重排 · 274ms — Cross-Encoder 取 Top 5，最高相关度见证据列表。",
    "input": "16 条候选 · Qwen3-Reranker-4B",
    "output": "topN=5\nscore=[0.94,0.88,0.81,0.62,0.55]",
    "tokens": 0
  },
  {
    "name": "证据门禁",
    "ms": 38,
    "note": "证据门禁 · 38ms — 槽位覆盖判定完成，未触发证据扩张。",
    "input": "slots=2 · threshold=0.35",
    "output": "covered=2/2\npass=true\nrecovery=off",
    "tokens": 0
  },
  {
    "name": "生成",
    "ms": 4520,
    "note": "生成 · 4520ms — 按模板输出，引用标注随答案下发。",
    "input": "prompt v5 · evidence 3 段\nmax_tokens=1200 · temp=0",
    "output": "tokens=218\ncitations=[1][2]\nfinish=stop",
    "tokens": 218
  },
  {
    "name": "Judge",
    "ms": 610,
    "note": "Judge · 610ms — 按 gold facts 判定，逐条核对覆盖情况。",
    "input": "gold=3 facts · answer=218 tok",
    "output": "pass=true\nmissing=[]",
    "tokens": 96
  }
]

export const SEED_TRACES: SeedTrace[] = [
  {
    "id": "tr-1041-q01",
    "caseKey": "Q01",
    "taskId": "E-1041",
    "spans": [
      {
        "name": "查询分析",
        "ms": 110,
        "note": "查询分析 · 110ms — 意图与槽位抽取完成，本轮未触发查询改写。",
        "input": "当前问题 + 历史 0 轮",
        "output": "intent=fact_lookup\nslots=[首次响应时限, 止损时限]",
        "tokens": 0
      },
      {
        "name": "候选召回",
        "ms": 210,
        "note": "候选召回 · 210ms — BM25 12 条 + 向量 18 条，RRF 后 16 条进入重排。",
        "input": "query=原问 · topK=8",
        "output": "bm25=12\nvector=18\nfused=16",
        "tokens": 0
      },
      {
        "name": "重排",
        "ms": 274,
        "note": "重排 · 274ms — Cross-Encoder 取 Top 5，最高相关度见证据列表。",
        "input": "16 条候选 · Qwen3-Reranker-4B",
        "output": "topN=5\nscore=[0.94,0.88,0.81,0.62,0.55]",
        "tokens": 0
      },
      {
        "name": "证据门禁",
        "ms": 38,
        "note": "证据门禁 · 38ms — 两个槽位均命中具体值，pass，无需扩张。",
        "input": "slots=2 · threshold=0.35",
        "output": "covered=2/2\npass=true",
        "tokens": 0
      },
      {
        "name": "生成",
        "ms": 4520,
        "note": "生成 · 4520ms — 输出 218 tokens，两次引用标注，无修补。",
        "input": "prompt v5 · evidence 3 段",
        "output": "tokens=218\ncitations=[1][2]",
        "tokens": 218
      },
      {
        "name": "Judge",
        "ms": 610,
        "note": "Judge · 610ms — pass=true，missing=[]，两个时限均给出且引用正确。",
        "input": "gold=3 facts",
        "output": "pass=true\nmissing=[]",
        "tokens": 96
      }
    ]
  },
  {
    "id": "tr-1041-q06",
    "caseKey": "Q06",
    "taskId": "E-1041",
    "spans": [
      {
        "name": "查询分析",
        "ms": 132,
        "note": "查询分析 · 132ms — 判为多跳，抽出 3 个槽位。",
        "input": "当前问题 + 历史 0 轮",
        "output": "intent=multi_hop\nslots=[重试策略, 死信队列, 保留期]",
        "tokens": 0
      },
      {
        "name": "候选召回",
        "ms": 246,
        "note": "候选召回 · 246ms — 两路召回后融合 18 条。",
        "input": "query=原问 · topK=8",
        "output": "bm25=14\nvector=21\nfused=18",
        "tokens": 0
      },
      {
        "name": "重排",
        "ms": 298,
        "note": "重排 · 298ms — Top 5 中第 2 条仅 0.52，相关度偏低。",
        "input": "18 条候选",
        "output": "topN=5\nscore=[0.79,0.52,0.44,0.41,0.38]",
        "tokens": 0
      },
      {
        "name": "证据门禁",
        "ms": 41,
        "note": "证据门禁 · 41ms — 3 个槽位只覆盖 2 个，「保留期」未命中但未触发扩张。",
        "input": "slots=3 · threshold=0.35",
        "output": "covered=2/3\npass=true\nrecovery=off  ← 应触发未触发",
        "tokens": 0
      },
      {
        "name": "生成",
        "ms": 4860,
        "note": "生成 · 4860ms — 输出 196 tokens，只给了重试与死信两个环节。",
        "input": "prompt v5 · evidence 3 段",
        "output": "tokens=196\ncitations=[1][2]\nfinish=stop",
        "tokens": 196
      },
      {
        "name": "Judge",
        "ms": 1284,
        "note": "Judge · 1284ms — gold 覆盖 2/3，missing=[72 小时保留期]。",
        "input": "gold=3 facts · answer=196 tok",
        "output": "pass=false\nscore=0.4\nmissing=[72 小时保留期]",
        "tokens": 120
      }
    ]
  },
  {
    "id": "tr-1041-q08",
    "caseKey": "Q08",
    "taskId": "E-1041",
    "spans": [
      {
        "name": "查询分析",
        "ms": 124,
        "note": "查询分析 · 124ms — 判为多跳，抽出发现手段与治理动作两组槽位。",
        "input": "当前问题 + 历史 0 轮",
        "output": "intent=multi_hop\nslots=[发现手段, 治理动作]",
        "tokens": 0
      },
      {
        "name": "候选召回",
        "ms": 232,
        "note": "候选召回 · 232ms — 融合 15 条，热点治理类文档只召回 1 篇。",
        "input": "query=原问 · topK=8",
        "output": "bm25=11\nvector=17\nfused=15",
        "tokens": 0
      },
      {
        "name": "重排",
        "ms": 281,
        "note": "重排 · 281ms — Top 5 分布断层，第 3 名起低于 0.5。",
        "input": "15 条候选",
        "output": "topN=5\nscore=[0.66,0.48,0.42,0.39,0.35]",
        "tokens": 0
      },
      {
        "name": "证据门禁",
        "ms": 36,
        "note": "证据门禁 · 36ms — 治理动作只覆盖 2/3 项，未触发扩张。",
        "input": "slots=2 · threshold=0.35",
        "output": "covered=2/2\npass=true\nrecovery=off  ← 覆盖不足未拦",
        "tokens": 0
      },
      {
        "name": "生成",
        "ms": 4380,
        "note": "生成 · 4380ms — 治理动作只列本地缓存、key 拆分、限流三项。",
        "input": "prompt v5 · evidence 3 段",
        "output": "tokens=182\ncitations=[1][2]",
        "tokens": 182
      },
      {
        "name": "Judge",
        "ms": 902,
        "note": "Judge · 902ms — gold 覆盖 2/3，missing=[读隔离 / 副本分流]。",
        "input": "gold=3 facts · answer=182 tok",
        "output": "pass=false\nscore=0.5\nmissing=[读隔离 / 副本分流]",
        "tokens": 108
      }
    ]
  }
]
