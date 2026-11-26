/**
 * 评测台内部 section 元数据：导航标签与诚实空态文案。
 * 四个 section 目前均无后端端点，这里只承载展示文案，不携带任何统计数据。
 */

export type EvalSection = 'dash' | 'tasks' | 'config' | 'dataset'

export interface EvalSectionMeta {
  id: EvalSection
  label: string
  emptyTitle: string
  emptyDescription: string
}

export const EVAL_SECTIONS: EvalSectionMeta[] = [
  {
    id: 'dash',
    label: '总览',
    emptyTitle: '暂无评测数据',
    emptyDescription: '完成评测后可查看汇总指标'
  },
  {
    id: 'tasks',
    label: '评测',
    emptyTitle: '暂无评测任务',
    emptyDescription: '配置数据集与评测方案后可开始运行'
  },
  {
    id: 'config',
    label: '配置',
    emptyTitle: '暂无评测配置',
    emptyDescription: '创建评测方案后可管理模型与指标'
  },
  {
    id: 'dataset',
    label: '数据集',
    emptyTitle: '暂无数据集',
    emptyDescription: '导入用例后可用于评测与回放'
  }
]

/** 按 section id 回查元数据；id 取值由 EvalSection 联合类型穷尽保证。 */
export function sectionById(id: EvalSection): EvalSectionMeta {
  return EVAL_SECTIONS.find((section) => section.id === id)!
}
