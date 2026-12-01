/**
 * 负责：presets 分类的评测演示种子数据。
 * 不负责：写入数据库、日期平移或其他分类的数据。
 * 被谁调用：eval-seed 汇总导出，eval-seed-writer 消费。
 */
import type { SeedPreset, SeedDataset } from './types.js'

export const SEED_PRESETS: SeedPreset[] = [
  {
    "id": "smoke",
    "name": "冒烟 30 题",
    "model": "deepseek-flash",
    "judge": "deepseek-chat",
    "temperature": 0,
    "maxTokens": 1200,
    "note": "每轮必跑",
    "lastUsedAt": "2026-11-19T15:50:00+08:00",
    "sortOrder": 0
  },
  {
    "id": "strict",
    "name": "严格对比",
    "model": "deepseek-flash",
    "judge": "deepseek-chat",
    "temperature": 0,
    "maxTokens": 2000,
    "note": "版本对比",
    "lastUsedAt": "2026-11-18T09:00:00+08:00",
    "sortOrder": 1
  },
  {
    "id": "cheap",
    "name": "低成本回归",
    "model": "qwen2.5-7b",
    "judge": "qwen2.5-7b",
    "temperature": 0.2,
    "maxTokens": 900,
    "note": "大批量预筛",
    "lastUsedAt": "2026-11-16T09:00:00+08:00",
    "sortOrder": 2
  }
]

export const SEED_DATASETS: SeedDataset[] = [
  {
    "label": "v4",
    "name": "冷链 30 题",
    "caseCount": 30,
    "factCount": 18,
    "multiCount": 7,
    "refusalCount": 5,
    "source": "eval-testset-30.json",
    "goldFactCount": 64,
    "judgeMethod": "judge + fact 覆盖",
    "current": true,
    "createdAt": "2026-11-19T14:06:00+08:00"
  },
  {
    "label": "v3",
    "name": "冷链 30 题",
    "caseCount": 30,
    "factCount": 18,
    "multiCount": 7,
    "refusalCount": 5,
    "source": "eval-testset-30.json",
    "goldFactCount": 64,
    "judgeMethod": "judge + fact 覆盖",
    "current": false,
    "createdAt": "2026-11-17T09:12:00+08:00"
  },
  {
    "label": "v2",
    "name": "冷链 20 题",
    "caseCount": 20,
    "factCount": 13,
    "multiCount": 4,
    "refusalCount": 3,
    "source": "eval-testset-20.json",
    "goldFactCount": 41,
    "judgeMethod": "judge + fact 覆盖",
    "current": false,
    "createdAt": "2026-11-16T08:40:00+08:00"
  }
]
