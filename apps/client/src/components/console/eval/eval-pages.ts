import type { EvalPageId } from './eval-nav'

export interface EvalPageAction {
  kind: 'outline' | 'primary'
  label: string
  /** 页头动作行为键：由 EvalConsole 统一分发，未知动作不渲染禁用态伪按钮。 */
  act?:
    | 'newRun'
    | 'saveConfig'
    | 'savePrompt'
    | 'copyPrompt'
    | 'importCases'
    | 'exportCost'
    | 'exportReport'
    | 'syncPrices'
    | 'copyIndexParams'
    | 'rebuildIndex'
    | 'syncDocs'
    | 'uploadDocs'
    | 'goTasks'
    | 'goConfig'
    | 'goReport'
    | 'goDash'
}

export interface EvalPageMeta {
  title: string
  sub?: string
  actions: EvalPageAction[]
  /** live：数据由 eval-store 的真实 GET 端点下发；knowledge：直接读知识域表。 */
  source: 'live' | 'knowledge'
  emptyTitle: string
  emptyDescription: string
}

export const PAGE_META: Record<EvalPageId, EvalPageMeta> = {
  dash: {
    title: '概览',
    actions: [{ kind: 'primary', label: '新建 run', act: 'newRun' }],
    source: 'live',
    emptyTitle: '暂无评测数据',
    emptyDescription: '完成评测后可查看版本综合分与最近 run'
  },
  activity: {
    title: '活动',
    actions: [],
    source: 'live',
    emptyTitle: '暂无活动记录',
    emptyDescription: '配置、索引、数据集与评测动作会登记在此'
  },
  todo: {
    title: '待办',
    actions: [{ kind: 'outline', label: '打开配置', act: 'goConfig' }],
    source: 'live',
    emptyTitle: '暂无待办',
    emptyDescription: '索引未版本化、失败 case 与运行中任务会出现在这里'
  },
  tasks: {
    title: '任务队列',
    actions: [
      { kind: 'outline', label: '查看报告', act: 'goReport' },
      { kind: 'primary', label: '新建 run', act: 'newRun' }
    ],
    source: 'live',
    emptyTitle: '暂无评测任务',
    emptyDescription: '绑定配置、索引与数据集版本后可创建 run'
  },
  report: {
    title: '报告',
    actions: [{ kind: 'outline', label: '切换 run', act: 'goTasks' }, { kind: 'outline', label: '导出', act: 'exportReport' }],
    source: 'live',
    emptyTitle: '暂无报告',
    emptyDescription: '完成一次评测 run 后可查看分数分布与失分归因'
  },
  case: {
    title: 'Case 审查',
    actions: [],
    source: 'live',
    emptyTitle: '暂无 Case',
    emptyDescription: '评测 run 产生逐题 case 后可在此审查'
  },
  config: {
    title: '配置版本',
    actions: [
      { kind: 'outline', label: '保存为版本', act: 'saveConfig' },
      { kind: 'primary', label: '新建 run', act: 'newRun' }
    ],
    source: 'live',
    emptyTitle: '暂无配置版本',
    emptyDescription: '创建配置方案后可管理检索、生成与评测参数'
  },
  index: {
    title: '索引版本',
    actions: [{ kind: 'outline', label: '复制参数', act: 'copyIndexParams' }, { kind: 'primary', label: '重建索引', act: 'rebuildIndex' }],
    source: 'live',
    emptyTitle: '暂无索引版本',
    emptyDescription: '知识库构建索引后可在此查看版本与片段数'
  },
  prompt: {
    title: 'Prompt 管理',
    actions: [
      { kind: 'outline', label: '复制', act: 'copyPrompt' },
      { kind: 'primary', label: '保存', act: 'savePrompt' }
    ],
    source: 'live',
    emptyTitle: '暂无 Prompt 模板',
    emptyDescription: 'answer / analysis / judge 模板会在此维护版本'
  },
  dataset: {
    title: '数据集',
    actions: [{ kind: 'outline', label: '导入用例', act: 'importCases' }],
    source: 'live',
    emptyTitle: '暂无数据集',
    emptyDescription: '导入用例后可用于评测与回放'
  },
  docs: {
    title: '文档库',
    actions: [{ kind: 'outline', label: '同步', act: 'syncDocs' }, { kind: 'primary', label: '上传', act: 'uploadDocs' }],
    source: 'knowledge',
    emptyTitle: '暂无文档',
    emptyDescription: '知识库端点未返回文档'
  },
  cost: {
    title: '用量与账单',
    actions: [{ kind: 'outline', label: '导出', act: 'exportCost' }],
    source: 'live',
    emptyTitle: '暂无用量记录',
    emptyDescription: 'provider 调用记账后可查看按日与按 run 的成本'
  },
  price: {
    title: '单价表',
    actions: [{ kind: 'outline', label: '同步单价', act: 'syncPrices' }],
    source: 'live',
    emptyTitle: '暂无单价版本',
    emptyDescription: '登记 PriceVersion 后用于成本预估与对账'
  }
}

export function pageMeta(id: EvalPageId): EvalPageMeta {
  return PAGE_META[id]
}
