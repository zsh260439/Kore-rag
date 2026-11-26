/**
 * 评测台内部 section 元数据：导航标签、页头动作、筛选 chips 与诚实空态文案。
 * 四个 section 目前均无后端端点，这里只承载展示文案，不携带任何统计数据。
 */

export type EvalSection = 'dash' | 'tasks' | 'config' | 'dataset'

export type EvalActionKind = 'outline' | 'primary'

export interface EvalSectionAction {
  kind: EvalActionKind
  label: string
}

export interface EvalSectionMeta {
  id: EvalSection
  label: string
  /** 页头副标题（基准 .sub）；无副标题的 section 留空。 */
  sub?: string
  /** 页头动作按钮；无后端接线时按钮保持禁用，仅对齐基准结构与样式。 */
  actions: EvalSectionAction[]
  /** 评测页状态筛选 chips；其余 section 不定义。 */
  chips?: string[]
  emptyTitle: string
  emptyDescription: string
}

export const EVAL_SECTIONS: EvalSectionMeta[] = [
  {
    id: 'dash',
    label: '总览',
    actions: [{ kind: 'primary', label: '新建 run' }],
    emptyTitle: '暂无评测数据',
    emptyDescription: '完成评测后可查看汇总指标'
  },
  {
    id: 'tasks',
    label: '评测',
    sub: '运行中的任务会在此登记',
    actions: [
      { kind: 'outline', label: '查看报告' },
      { kind: 'primary', label: '新建 run' }
    ],
    chips: ['全部', '运行中', '成功', '失败', '已停止'],
    emptyTitle: '暂无评测任务',
    emptyDescription: '配置数据集与评测方案后可开始运行'
  },
  {
    id: 'config',
    label: '配置',
    sub: '配置 → 索引版本 → 后台评测 → 报告 → 归因 → 回退',
    actions: [
      { kind: 'outline', label: '保存为版本' },
      { kind: 'primary', label: '新建 run' }
    ],
    emptyTitle: '暂无评测配置',
    emptyDescription: '创建评测方案后可管理模型与指标'
  },
  {
    id: 'dataset',
    label: '数据集',
    actions: [{ kind: 'outline', label: '导入用例' }],
    emptyTitle: '暂无数据集',
    emptyDescription: '导入用例后可用于评测与回放'
  }
]

/** 按 section id 回查元数据；id 取值由 EvalSection 联合类型穷尽保证。 */
export function sectionById(id: EvalSection): EvalSectionMeta {
  return EVAL_SECTIONS.find((section) => section.id === id)!
}
