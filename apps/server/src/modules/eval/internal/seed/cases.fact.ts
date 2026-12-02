/**
 * 负责：fact 类评测演示种子。
 * 不负责：其它 kind 的 case 与写入逻辑。
 * 被谁调用：cases.ts 汇总。
 */
import type { SeedCase } from './types.js'

export const SEED_FACT_CASES: SeedCase[] = [
  {
    "key": "Q01",
    "kind": "fact",
    "question": "P1 告警的首次响应时限和止损时限分别是多少？",
    "answer": "P1 告警要求 <b>5 分钟内完成首次响应</b><span class=\"cite\">[1]</span>，<b>30 分钟内止损</b><span class=\"cite\">[2]</span>。超时未处置自动升级到值班主管，并记录升级时间<span class=\"cite\">[2]</span>。",
    "score": 1,
    "passed": true,
    "why": "",
    "evidence": [
      {
        "document": "OPS-ALERT-001-告警分级与响应时限.md · 第 2 节",
        "snippet": "P1 级别告警须在 5 分钟内完成首次响应，30 分钟内完成止损处置……",
        "score": 0.94
      },
      {
        "document": "OPS-RUNBOOK-002-故障处置流程.md · 第 3 节",
        "snippet": "超时未处置的告警自动升级至值班主管，并写入升级时间与操作者……",
        "score": 0.88
      }
    ],
    "sortOrder": 0
  },
  {
    "key": "Q02",
    "kind": "fact",
    "question": "接口版本升级时，旧版本的最低兼容期是多久？",
    "answer": "旧版本至少保留 <b>6 个月兼容期</b><span class=\"cite\">[1]</span>，重大变更需提前 30 天通告<span class=\"cite\">[2]</span>。",
    "score": 1,
    "passed": true,
    "why": "",
    "evidence": [
      {
        "document": "API-SPEC-001-接口版本与兼容.md · 第 3 节",
        "snippet": "旧版本至少保留 6 个月兼容期，重大变更提前 30 天通告……",
        "score": 0.91
      },
      {
        "document": "API-SPEC-003-限流配额说明.md · 第 1 节",
        "snippet": "版本下线计划需同步到配额与限流配置……",
        "score": 0.83
      }
    ],
    "sortOrder": 1
  },
  {
    "key": "Q04",
    "kind": "fact",
    "question": "限流配额按什么维度计量，超限返回哪个状态码？",
    "answer": "配额按<b>调用方 + 接口</b>两个维度计量<span class=\"cite\">[1]</span>，超限返回 <b>429</b>，响应头带配额重置时间<span class=\"cite\">[2]</span>。",
    "score": 1,
    "passed": true,
    "why": "",
    "evidence": [
      {
        "document": "API-SPEC-003-限流配额说明.md · 第 2 节",
        "snippet": "配额按调用方与接口维度计量，按分钟窗口结算……",
        "score": 0.9
      },
      {
        "document": "API-SPEC-002-错误码约定.md · 第 4 节",
        "snippet": "超限返回 429，响应头 X-RateLimit-Reset 给出重置时间……",
        "score": 0.85
      }
    ],
    "sortOrder": 3
  },
  {
    "key": "Q07",
    "kind": "fact",
    "question": "Redis 集群规范要求的最小主节点数是多少？",
    "answer": "集群至少 <b>3 主 3 从</b>，共 6 个节点<span class=\"cite\">[1]</span>，保证单节点故障时仍可选举。",
    "score": 1,
    "passed": true,
    "why": "",
    "evidence": [
      {
        "document": "CACHE-DESIGN-004-Redis-集群规范.md · 第 1 节",
        "snippet": "生产集群至少 3 主 3 从，共 6 节点……",
        "score": 0.93
      }
    ],
    "sortOrder": 6
  },
  {
    "key": "Q09",
    "kind": "fact",
    "question": "错误码 429 与 503 的语义边界是什么？",
    "answer": "<b>429</b> 表示请求过多、可退避重试<span class=\"cite\">[1]</span>；<b>503</b> 表示服务暂不可用，需看 Retry-After<span class=\"cite\">[2]</span>。",
    "score": 1,
    "passed": true,
    "why": "",
    "evidence": [
      {
        "document": "API-SPEC-002-错误码约定.md · 第 2 节",
        "snippet": "429 请求过多可重试，503 服务不可用需等待恢复……",
        "score": 0.9
      }
    ],
    "sortOrder": 8
  },
  {
    "key": "Q11",
    "kind": "fact",
    "question": "缓存预热在发布前后的时间窗要求是什么？",
    "answer": "发布前 <b>30 分钟</b>开始预热，发布后观察 <b>15 分钟</b><span class=\"cite\">[1]</span>，命中率回落到 85% 以下即回滚。",
    "score": 1,
    "passed": true,
    "why": "",
    "evidence": [
      {
        "document": "CACHE-DESIGN-002-缓存雪崩与预热.md · 第 3 节",
        "snippet": "发布前 30 分钟预热，发布后观察 15 分钟……",
        "score": 0.9
      }
    ],
    "sortOrder": 10
  },
  {
    "key": "Q12",
    "kind": "fact",
    "question": "告警收敛窗口默认多长，静默最长可以设多久？",
    "answer": "收敛窗口默认 <b>5 分钟</b>，静默最长 <b>4 小时</b><span class=\"cite\">[1]</span>。",
    "score": 1,
    "passed": true,
    "why": "",
    "evidence": [
      {
        "document": "OPS-ALERT-006-告警收敛与静默.md · 第 2 节",
        "snippet": "同一指纹 5 分钟内合并为一条，静默上限 4 小时……",
        "score": 0.91
      }
    ],
    "sortOrder": 11
  },
  {
    "key": "Q13",
    "kind": "fact",
    "question": "故障复盘必须在几个工作日内归档？",
    "answer": "P1 <b>3 个工作日</b>内归档，P2 <b>5 个工作日</b><span class=\"cite\">[1]</span>，归档入口在值班空间。",
    "score": 1,
    "passed": true,
    "why": "",
    "evidence": [
      {
        "document": "OPS-RUNBOOK-004-故障复盘与归档.md · 第 1 节",
        "snippet": "P1 三个工作日、P2 五个工作日内完成复盘归档……",
        "score": 0.93
      }
    ],
    "sortOrder": 12
  },
  {
    "key": "Q14",
    "kind": "fact",
    "question": "变更窗口和冻结期分别是什么时候？",
    "answer": "常规窗口 <b>周二至周四 10:00–16:00</b>，大促前 <b>7 天</b>进入冻结期<span class=\"cite\">[1]</span>。",
    "score": 1,
    "passed": true,
    "why": "",
    "evidence": [
      {
        "document": "OPS-CHANGE-007-变更窗口与灰度.md · 第 1 节",
        "snippet": "变更窗口为周二至周四 10:00—16:00，冻结期 7 天……",
        "score": 0.9
      }
    ],
    "sortOrder": 13
  },
  {
    "key": "Q15",
    "kind": "fact",
    "question": "服务等级里 P95 延迟的承诺值是多少？",
    "answer": "核心接口 P95 承诺 <b>≤ 800ms</b><span class=\"cite\">[1]</span>，月度达标率低于 99.5% 触发赔付评估。",
    "score": 1,
    "passed": true,
    "why": "",
    "evidence": [
      {
        "document": "OPS-SLA-005-服务等级与赔付口径.md · 第 2 节",
        "snippet": "核心接口 P95 ≤ 800ms，达标率 99.5% 为赔付线……",
        "score": 0.92
      }
    ],
    "sortOrder": 14
  },
  {
    "key": "Q16",
    "kind": "fact",
    "question": "审计日志至少保留多久？",
    "answer": "审计日志保留 <b>180 天</b>，涉及资金与权限的保留 <b>3 年</b><span class=\"cite\">[1]</span>。",
    "score": 1,
    "passed": true,
    "why": "",
    "evidence": [
      {
        "document": "SEC-BASE-002-审计日志要求.md · 第 3 节",
        "snippet": "常规审计日志 180 天，资金与权限类 3 年……",
        "score": 0.94
      }
    ],
    "sortOrder": 15
  },
  {
    "key": "Q17",
    "kind": "fact",
    "question": "凭据轮换的周期和提前通知时间？",
    "answer": "凭据 <b>90 天</b>轮换一次，轮换前 <b>7 天</b>通知调用方<span class=\"cite\">[1]</span>，双活期内新旧同时可用。",
    "score": 1,
    "passed": true,
    "why": "",
    "evidence": [
      {
        "document": "API-SPEC-007-鉴权与凭据轮换.md · 第 2 节",
        "snippet": "凭据 90 天轮换，提前 7 天通告，双活 24 小时……",
        "score": 0.9
      }
    ],
    "sortOrder": 16
  },
  {
    "key": "Q18",
    "kind": "fact",
    "question": "写接口的幂等键有效期是多久？",
    "answer": "幂等键有效期 <b>24 小时</b><span class=\"cite\">[1]</span>，同键同参返回首次结果，同键异参返回 <b>409</b>。",
    "score": 1,
    "passed": true,
    "why": "",
    "evidence": [
      {
        "document": "API-SPEC-004-幂等与重试约定.md · 第 2 节",
        "snippet": "幂等键保留 24 小时，同键异参返回 409……",
        "score": 0.93
      }
    ],
    "sortOrder": 17
  },
  {
    "key": "Q19",
    "kind": "fact",
    "question": "游标分页单页最大条数和默认条数？",
    "answer": "默认 <b>20</b> 条，单页上限 <b>100</b> 条<span class=\"cite\">[1]</span>，超出按上限截断并在响应头提示。",
    "score": 1,
    "passed": true,
    "why": "",
    "evidence": [
      {
        "document": "API-SPEC-006-分页与游标.md · 第 1 节",
        "snippet": "默认 20，单页最大 100，超出部分不返回……",
        "score": 0.88
      }
    ],
    "sortOrder": 18
  },
  {
    "key": "Q20",
    "kind": "fact",
    "question": "数据分级一共几级，对外分享需要什么级别？",
    "answer": "分 <b>L1–L4</b> 四级<span class=\"cite\">[1]</span>，对外分享只允许 L1，L2 及以上需脱敏并经数据Owner 审批。",
    "score": 1,
    "passed": true,
    "why": "",
    "evidence": [
      {
        "document": "DATA-SPEC-002-数据分级与脱敏.md · 第 1 节",
        "snippet": "L1 公开、L2 内部、L3 敏感、L4 极敏感……",
        "score": 0.92
      }
    ],
    "sortOrder": 19
  },
  {
    "key": "Q21",
    "kind": "fact",
    "question": "样本销毁需要保留什么凭证？",
    "answer": "销毁需留存 <b>销毁工单 + 复核签名</b><span class=\"cite\">[1]</span>，凭证保留 3 年。",
    "score": 1,
    "passed": true,
    "why": "",
    "evidence": [
      {
        "document": "DATA-SPEC-003-留存与销毁.md · 第 4 节",
        "snippet": "销毁须有工单与双人复核签名，凭证留存 3 年……",
        "score": 0.9
      }
    ],
    "sortOrder": 20
  },
  {
    "key": "Q22",
    "kind": "fact",
    "question": "温控设备多久校准一次？",
    "answer": "每 <b>6 个月</b>校准一次<span class=\"cite\">[1]</span>，超期未校准的数据在放行审核中标记为不可用。",
    "score": 1,
    "passed": true,
    "why": "",
    "evidence": [
      {
        "document": "MD-ENE-02-温控设备校准.md · 第 2 节",
        "snippet": "校准周期 6 个月，超期数据标记不可用……",
        "score": 0.91
      }
    ],
    "sortOrder": 21
  },
  {
    "key": "Q23",
    "kind": "fact",
    "question": "抽样检验的 AQL 取值按什么确定？",
    "answer": "按 <b>批量 + 检验水平</b> 查表确定 AQL<span class=\"cite\">[1]</span>，关键项取 0.65，一般项取 2.5。",
    "score": 1,
    "passed": true,
    "why": "",
    "evidence": [
      {
        "document": "MD-QA-03-检验批抽样规则.md · 第 3 节",
        "snippet": "关键项 AQL 0.65，一般项 2.5，按批量查表……",
        "score": 0.89
      }
    ],
    "sortOrder": 22
  }
]
