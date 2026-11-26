/**
 * 设置模块展示元数据与纯函数。
 * 当前后端尚未提供配置端点，这里只承载作用域选项与诚实空态文案，
 * 不携带任何参数值、默认值或统计数据；接入真实配置后再扩展字段模型。
 */

export type SettingsScope = 'global' | 'kb'

export interface ScopeOption {
  id: SettingsScope
  label: string
}

/** 作用范围切换：全局默认 / 单库覆盖（与基准 .seg 两项一一对应）。 */
export const SCOPE_OPTIONS: ScopeOption[] = [
  { id: 'global', label: '全局默认' },
  { id: 'kb', label: '单库覆盖' },
]

/** 字段区诚实空态文案；无后端配置时不渲染任何演示参数。 */
export const SETTINGS_EMPTY = {
  title: '暂无可配置项',
  description: '接入真实配置端点后，可在此管理检索、索引与模型参数。',
}

export type AsideCardId = 'preview' | 'changes' | 'scope'

export interface AsideCardMeta {
  id: AsideCardId
  title: string
  /** 卡片标题右侧的等宽小字（基准 .sa-h .r）；无则不渲染。 */
  hint: string | null
  /** 无数据时的空态文案（基准 .sa-empty）；生效范围卡片走真实行，留空。 */
  empty: string | null
}

/** 右侧联动预览三卡：预览 / 本次改动 / 生效范围。 */
export const ASIDE_CARDS: AsideCardMeta[] = [
  { id: 'preview', title: '联动预览', hint: '随输入重算', empty: '暂无参数可预览' },
  { id: 'changes', title: '本次改动', hint: '0 项', empty: '还没有改动' },
  { id: 'scope', title: '生效范围', hint: null, empty: null },
]

/** 作用域 id → 中文文案；未知值回退全局默认，不编造标签。 */
export function scopeLabelOf(scope: SettingsScope): string {
  return SCOPE_OPTIONS.find((option) => option.id === scope)?.label ?? SCOPE_OPTIONS[0].label
}
