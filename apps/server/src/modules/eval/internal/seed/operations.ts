/**
 * 负责：operations 分类的评测演示种子数据。
 * 不负责：写入数据库、日期平移或其他分类的数据。
 * 被谁调用：eval-seed 汇总导出，eval-seed-writer 消费。
 */
import type { SeedPrice, SeedActivity, SeedTodo, SeedCostDay } from './types.js'

export const SEED_PRICES: SeedPrice[] = [
  {
    "operation": "generation",
    "provider": "DeepSeek",
    "model": "deepseek-flash",
    "unitPriceCny": 1,
    "unitLabel": "¥1.0 / 百万 in · ¥2.0 / 百万 out",
    "monthUsageLabel": "18.4M tok",
    "monthCostCny": 94.8
  },
  {
    "operation": "judge",
    "provider": "DeepSeek",
    "model": "deepseek-chat",
    "unitPriceCny": 2,
    "unitLabel": "¥2.0 / 百万 in · ¥8.0 / 百万 out",
    "monthUsageLabel": "3.1M tok",
    "monthCostCny": 21.2
  },
  {
    "operation": "embedding",
    "provider": "SiliconFlow",
    "model": "Qwen3-Embedding-0.6B",
    "unitPriceCny": 0.05,
    "unitLabel": "¥0.05 / 百万 tok",
    "monthUsageLabel": "172M tok",
    "monthCostCny": 8.6
  },
  {
    "operation": "rerank",
    "provider": "SiliconFlow",
    "model": "Qwen3-Reranker-4B",
    "unitPriceCny": 0.1,
    "unitLabel": "¥0.10 / 百万 tok",
    "monthUsageLabel": "38M tok",
    "monthCostCny": 3.8
  }
]

export const SEED_ACTIVITIES: SeedActivity[] = [
  {
    "seedKey": "act-1",
    "occurredAt": "2026-11-19T16:02:00+08:00",
    "message": "E-1042 由 RT 创建，使用配置 v3 / 索引 v7",
    "kind": "运行中"
  },
  {
    "seedKey": "act-2",
    "occurredAt": "2026-11-19T15:58:00+08:00",
    "message": "索引 v7 构建完成，30 篇文档 / 1284 chunks",
    "kind": "索引"
  },
  {
    "seedKey": "act-3",
    "occurredAt": "2026-11-19T15:41:00+08:00",
    "message": "配置 v3 保存：阈值 0.30 → 0.35，最大输出 1000 → 1200",
    "kind": "配置"
  },
  {
    "seedKey": "act-4",
    "occurredAt": "2026-11-19T14:38:00+08:00",
    "message": "E-1041 完成，通过率 96.7%，p95 6.9s",
    "kind": "评测"
  },
  {
    "seedKey": "act-5",
    "occurredAt": "2026-11-19T14:06:00+08:00",
    "message": "数据集 v4 发布，新增 2 条多跳用例",
    "kind": "数据集"
  },
  {
    "seedKey": "act-6",
    "occurredAt": "2026-11-19T11:20:00+08:00",
    "message": "E-1040 完成，通过率 93.3%",
    "kind": "评测"
  }
]

export const SEED_TODOS: SeedTodo[] = [
  {
    "seedKey": "todo-1",
    "severity": "warn",
    "title": "索引参数未生成版本",
    "detail": "chunk 480 / overlap 80 与当前索引 v7（420 / 60）不一致，新建 run 前需创建索引版本。",
    "targetPage": "config",
    "actionLabel": "去处理",
    "needsAction": true,
    "sortOrder": 0
  },
  {
    "seedKey": "todo-2",
    "severity": "err",
    "title": "2 条失败 case 待归因",
    "detail": "Q06 Webhook 重试链路、Q08 热点 key 治理。失败集中在多跳类型。",
    "targetPage": "case",
    "actionLabel": "查看 case",
    "needsAction": true,
    "sortOrder": 1
  },
  {
    "seedKey": "todo-3",
    "severity": "info",
    "title": "E-1042 运行中",
    "detail": "已到生成阶段，进度 63%。",
    "targetPage": "tasks",
    "actionLabel": "打开任务",
    "needsAction": true,
    "sortOrder": 2
  },
  {
    "seedKey": "todo-4",
    "severity": "info",
    "title": "配置 v2 已归档",
    "detail": "保留 10 个版本上限，v1 将在下次保存后转入归档。",
    "targetPage": "config",
    "actionLabel": "版本列表",
    "needsAction": false,
    "sortOrder": 3
  }
]

export const SEED_COST_DAYS: SeedCostDay[] = [
  {
    "date": "2026-11-05",
    "costCny": 42,
    "complete": true
  },
  {
    "date": "2026-11-06",
    "costCny": 58,
    "complete": true
  },
  {
    "date": "2026-11-07",
    "costCny": 51,
    "complete": true
  },
  {
    "date": "2026-11-08",
    "costCny": 74,
    "complete": true
  },
  {
    "date": "2026-11-09",
    "costCny": 63,
    "complete": true
  },
  {
    "date": "2026-11-10",
    "costCny": 88,
    "complete": true
  },
  {
    "date": "2026-11-11",
    "costCny": 96,
    "complete": true
  },
  {
    "date": "2026-11-12",
    "costCny": 71,
    "complete": true
  },
  {
    "date": "2026-11-13",
    "costCny": 54,
    "complete": true
  },
  {
    "date": "2026-11-14",
    "costCny": 62,
    "complete": true
  },
  {
    "date": "2026-11-15",
    "costCny": 48,
    "complete": true
  },
  {
    "date": "2026-11-16",
    "costCny": 39,
    "complete": true
  },
  {
    "date": "2026-11-17",
    "costCny": 28,
    "complete": false
  },
  {
    "date": "2026-11-18",
    "costCny": 18,
    "complete": false
  }
]
