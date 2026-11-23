/**
 * 欢迎屏推荐问题：仅用于对齐版式的占位数据，不来自 Demo 的 mock，也不是产品数据。
 * 接查询分析/知识库接口后整块替换并删除本文件。
 */
export interface WelcomeSuggestion {
  group: string
  question: string
  hint: string
}

export const welcomeSuggestions: WelcomeSuggestion[] = [
  { group: '流程与时限', question: '偏差发生后的首次处置时限是多久？', hint: '偏差处理 · p2' },
  { group: '流程与时限', question: '异常放行需要哪些人签字？', hint: '异常放行 · p4' },
  { group: '文档与版本', question: '索引重建后，旧版本的引用还能打开吗？', hint: '索引管理 · p1' },
  { group: '权限与审计', question: '谁可以删除已归档的会话？', hint: '权限细则 · p3' }
]
