/**
 * 负责：prompts 分类的评测演示种子数据。
 * 不负责：写入数据库、日期平移或其他分类的数据。
 * 被谁调用：eval-seed 汇总导出，eval-seed-writer 消费。
 */
import type { SeedPrompt } from './types.js'

export const SEED_PROMPTS: SeedPrompt[] = [
  {
    "key": "answer",
    "name": "回答 Prompt",
    "note": "知识库问答主模板",
    "version": "v5",
    "body": "你是 KoreAI 的知识库问答助手。仅依据给定证据回答，不使用外部知识。\n\n## 证据\n{{context}}\n\n## 问题\n{{question}}\n\n## 约束\n- 每个结论后标注引用编号，如 [[1]]\n- 证据不足时说明缺什么，不要编造\n- 回答语言与问题一致，先结论后依据\n\n## 输出格式\n{{format}}",
    "variables": [
      {
        "key": "context",
        "value": "（运行时注入 Top-K 片段）"
      },
      {
        "key": "question",
        "value": "（用户问题原文）"
      },
      {
        "key": "format",
        "value": "markdown，正文不超过 400 字"
      }
    ],
    "history": [
      {
        "label": "v5",
        "createdAt": "2026-11-19T15:12:00+08:00"
      },
      {
        "label": "v4",
        "createdAt": "2026-11-17T18:20:00+08:00"
      },
      {
        "label": "v3",
        "createdAt": "2026-11-16T09:40:00+08:00"
      }
    ],
    "sortOrder": 0
  },
  {
    "key": "judge",
    "name": "Judge Prompt",
    "note": "RAGAS 打分模板",
    "version": "v3",
    "body": "你是评测裁判。根据问题、参考答案与模型回答给出判定。\n\n## 问题\n{{question}}\n\n## 参考答案\n{{gold}}\n\n## 模型回答\n{{answer}}\n\n只输出 JSON：{\"pass\":true|false,\"reason\":\"...\",\"missing\":[]}",
    "variables": [
      {
        "key": "question",
        "value": "（用例问题）"
      },
      {
        "key": "gold",
        "value": "（gold facts）"
      },
      {
        "key": "answer",
        "value": "（被测回答）"
      }
    ],
    "history": [
      {
        "label": "v3",
        "createdAt": "2026-11-17T10:04:00+08:00"
      },
      {
        "label": "v2",
        "createdAt": "2026-11-14T16:22:00+08:00"
      }
    ],
    "sortOrder": 1
  },
  {
    "key": "analysis",
    "name": "查询分析 Prompt",
    "note": "槽位与意图抽取",
    "version": "v2",
    "body": "分析用户问题，抽取字段槽位与检索意图。\n\n问题：{{question}}\n\n输出 JSON：{\"intent\":\"fact_lookup|multi_hop|chat\",\"slots\":[],\"queries\":[]}",
    "variables": [
      {
        "key": "question",
        "value": "（用户问题原文）"
      }
    ],
    "history": [
      {
        "label": "v2",
        "createdAt": "2026-11-16T11:08:00+08:00"
      },
      {
        "label": "v1",
        "createdAt": "2026-11-15T20:31:00+08:00"
      }
    ],
    "sortOrder": 2
  }
]
