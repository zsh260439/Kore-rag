/**
 * 负责：multi 类评测演示种子。
 * 不负责：其它 kind 的 case 与写入逻辑。
 * 被谁调用：cases.ts 汇总。
 */
import type { SeedCase } from './types.js'

export const SEED_MULTI_CASES: SeedCase[] = [
  {
    "key": "Q03",
    "kind": "multi",
    "question": "缓存击穿和缓存雪崩的处置差异在哪？",
    "answer": "击穿是<b>单 key 失效瞬间打满回源</b>，用互斥重建兜住<span class=\"cite\">[1]</span>；雪崩是<b>大批 key 同时过期</b>，用随机 TTL 与预热错峰<span class=\"cite\">[2]</span>。",
    "score": 0.9,
    "passed": true,
    "why": "",
    "evidence": [
      {
        "document": "CACHE-DESIGN-001-缓存击穿与互斥重建.md · 第 1 节",
        "snippet": "击穿指单 key 失效瞬间大量请求回源，使用互斥重建……",
        "score": 0.92
      },
      {
        "document": "CACHE-DESIGN-002-缓存雪崩与预热.md · 第 2 节",
        "snippet": "雪崩指大批 key 同时过期，使用随机 TTL 与预热……",
        "score": 0.86
      }
    ],
    "sortOrder": 2
  },
  {
    "key": "Q06",
    "kind": "multi",
    "question": "Webhook 重试与死信队列如何衔接？",
    "answer": "Webhook 投递失败后按 <b>1s / 5s / 30s</b> 重试三次<span class=\"cite\">[1]</span>，仍失败则进入死信队列等待人工处理<span class=\"cite\">[2]</span>。",
    "score": 0.4,
    "passed": false,
    "why": "漏答死信队列的 72 小时保留期，gold facts 覆盖 1 / 2。",
    "evidence": [
      {
        "document": "API-SPEC-005-Webhook-重试机制.md · 第 2 节",
        "snippet": "失败按 1s / 5s / 30s 重试三次，指数退避……",
        "score": 0.79
      },
      {
        "document": "API-SPEC-005-Webhook-重试机制.md · 第 4 节",
        "snippet": "仍失败进入死信队列，保留 72 小时供人工重放……",
        "score": 0.52
      }
    ],
    "sortOrder": 5
  },
  {
    "key": "Q08",
    "kind": "multi",
    "question": "热点 key 的发现手段和治理动作分别有哪些？",
    "answer": "热点 key 通过<b>采样与监控</b>发现<span class=\"cite\">[1]</span>，治理手段包括本地缓存、key 拆分与限流<span class=\"cite\">[2]</span>。",
    "score": 0.5,
    "passed": false,
    "why": "治理动作只答两项，漏「读隔离 / 副本分流」，gold 覆盖 2 / 3。",
    "evidence": [
      {
        "document": "CACHE-DESIGN-005-热点-key-发现与治理.md · 第 2 节",
        "snippet": "通过采样与监控发现热点 key，按 QPS 与带宽排序……",
        "score": 0.66
      },
      {
        "document": "CACHE-DESIGN-005-热点-key-发现与治理.md · 第 3 节",
        "snippet": "治理包括本地缓存、key 拆分、限流与读隔离……",
        "score": 0.48
      }
    ],
    "sortOrder": 7
  },
  {
    "key": "Q24",
    "kind": "multi",
    "question": "灰度发布怎么控制放量节奏，出问题怎么回滚？",
    "answer": "按 <b>1% → 10% → 50% → 100%</b> 四档放量<span class=\"cite\">[1]</span>，每档观察 15 分钟；错误率超基线 2 倍或 P95 超 800ms 触发自动回滚<span class=\"cite\">[2]</span>。",
    "score": 1,
    "passed": true,
    "why": "",
    "evidence": [
      {
        "document": "API-SPEC-008-灰度发布与回滚.md · 第 2 节",
        "snippet": "四档放量，每档观察 15 分钟……",
        "score": 0.9
      },
      {
        "document": "OPS-SLA-005-服务等级与赔付口径.md · 第 3 节",
        "snippet": "错误率或 P95 越线自动回滚……",
        "score": 0.84
      }
    ],
    "sortOrder": 23
  },
  {
    "key": "Q25",
    "kind": "multi",
    "question": "热点 key 的治理动作里，读隔离和副本分流分别解决什么？",
    "answer": "读隔离把热点读打到<b>本地缓存</b>，挡住回源<span class=\"cite\">[1]</span>；副本分流把读分散到<b>多副本</b>，摊平单节点压力<span class=\"cite\">[2]</span>。",
    "score": 1,
    "passed": true,
    "why": "",
    "evidence": [
      {
        "document": "CACHE-DESIGN-003-热点key治理.md · 第 2 节",
        "snippet": "读隔离用本地缓存承接……",
        "score": 0.9
      },
      {
        "document": "CACHE-DESIGN-004-Redis-集群规范.md · 第 3 节",
        "snippet": "副本分流按 hash tag 打散……",
        "score": 0.85
      }
    ],
    "sortOrder": 24
  },
  {
    "key": "Q26",
    "kind": "multi",
    "question": "安全事件从发现到定级要做哪几步？",
    "answer": "先<b>隔离受影响资产</b>，再<b>固定证据</b><span class=\"cite\">[1]</span>；定级按影响面与数据级别判定，P0 需 15 分钟内上报<span class=\"cite\">[2]</span>。",
    "score": 1,
    "passed": true,
    "why": "",
    "evidence": [
      {
        "document": "SEC-IR-003-安全事件响应.md · 第 2 节",
        "snippet": "先隔离、再取证，避免现场被破坏……",
        "score": 0.88
      },
      {
        "document": "SEC-IR-003-安全事件响应.md · 第 4 节",
        "snippet": "P0 15 分钟内上报安全负责人……",
        "score": 0.83
      }
    ],
    "sortOrder": 25
  },
  {
    "key": "Q27",
    "kind": "multi",
    "question": "值班交接必须交接哪些内容？",
    "answer": "交接 <b>未闭环告警</b>、<b>进行中的变更</b> 与 <b>已知风险</b><span class=\"cite\">[1]</span>，交接单需双方确认后归档。",
    "score": 1,
    "passed": true,
    "why": "",
    "evidence": [
      {
        "document": "OPS-ONCALL-003-值班交接与升级路径.md · 第 1 节",
        "snippet": "交接未闭环告警、在途变更与已知风险……",
        "score": 0.9
      }
    ],
    "sortOrder": 26
  }
]
