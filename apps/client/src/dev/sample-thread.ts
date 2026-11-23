import type { ThreadMessage } from '../types/thread'

/**
 * 仅用于预览 `?thread=demo` 的版式样例，不是产品数据，也不来自 Demo 的 mock。
 * 接入 run 事件后删除本文件与 ChatPage 中的 seed 分支。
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
    role: 'user',
    at: '09:14',
    text: '那复核人可以是同一班的同事吗？',
    status: 'ok'
  },
  {
    id: 'm-4',
    role: 'assistant',
    at: '09:14',
    text: '',
    status: 'stopped',
    process: { kind: 'dots', narrative: '', hasAnswerDelta: false }
  }
]
