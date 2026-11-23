import type { ThreadMessage } from '../types/thread'

/**
 * 仅用于对齐视觉的占位数据，不是产品数据，也不来自 Demo 的 mock。
 * 接后端时由 RunPayload 映射替换，本文件连同引用一起删除。
 */
export const sampleThread: ThreadMessage[] = [
  {
    id: 'm-1',
    role: 'user',
    at: '09:12',
    text: '偏差记录里哪些字段是必须留痕的？',
    status: 'ok'
  },
  {
    id: 'm-2',
    role: 'assistant',
    at: '09:12',
    text:
      '按《偏差处理规范》3.2，必填字段分三类：**发生时间与批次**、**判定依据**、**处置人与复核人**[[1]]。\n\n' +
      '缺任一项时系统不允许提交，草稿保留 7 天[[2]]。',
    status: 'ok',
    process: {
      kind: 'template',
      narrative: '已检索 1 个知识库，命中 12 个候选片段\n按证据阈值保留 4 条，预算内拼接 3 条',
      hasAnswerDelta: true
    }
  },
  {
    id: 'm-3',
    role: 'assistant',
    at: '09:13',
    text: '',
    status: 'run',
    process: { kind: 'dots', narrative: '', hasAnswerDelta: false }
  }
]
