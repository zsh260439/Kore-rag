import {
  RUNTIME_SETTING_FIELDS,
  countRuntimeOverrides,
  normalizeFieldValue,
  type RuntimeSettingField,
  type RuntimeSettingValue,
  type RuntimeSettingsScope,
  type RuntimeSettingsState,
  type RuntimeSettingsValues,
} from '@kore/share-type'

export interface ScopeOption {
  id: RuntimeSettingsScope
  label: string
}

/** 作用域文案唯一来源；选项顺序与文案都从这里派生，不另写一份。 */
const SCOPE_LABELS: Record<RuntimeSettingsScope, string> = {
  global: '全局默认',
  kb: '单库覆盖',
}

const SCOPE_ORDER: RuntimeSettingsScope[] = ['global', 'kb']

/** 作用范围切换：全局默认 / 单库覆盖（与基准 .seg 两项一一对应）。 */
export const SCOPE_OPTIONS: ScopeOption[] = SCOPE_ORDER.map((id) => ({
  id,
  label: SCOPE_LABELS[id],
}))

export function scopeLabelOf(scope: RuntimeSettingsScope): string {
  return SCOPE_LABELS[scope]
}

export type SettingsDraft = Record<string, string | boolean>

export interface SettingChange {
  key: string
  label: string
  group: string
  before: RuntimeSettingValue
  after: RuntimeSettingValue
}

/** 统一展示：布尔按开关语义，空文本按「本地默认」显示，不编造值。 */
export function formatSettingValue(value: RuntimeSettingValue): string {
  if (typeof value === 'boolean') return value ? '开启' : '关闭'
  if (value === '') return '本地默认'
  return String(value)
}

export function toSettingsDraft(values: RuntimeSettingsValues): SettingsDraft {
  return Object.fromEntries(
    RUNTIME_SETTING_FIELDS.map((field) => {
      const value = values[field.key]
      return [field.key, typeof value === 'boolean' ? value : String(value)]
    }),
  )
}

export function fromSettingsDraft(draft: SettingsDraft): RuntimeSettingsValues {
  return Object.fromEntries(
    RUNTIME_SETTING_FIELDS.map((field) => {
      const value = draft[field.key]
      if (field.type === 'bool') return [field.key, value === true]
      if (isNumericField(field)) {
        return [field.key, Number(clampDraftValue(field, String(value ?? '')))]
      }
      return [field.key, String(value ?? field.defaultValue).trim()]
    }),
  )
}

export type RuntimeNumericSettingField = RuntimeSettingField & { type: 'int' | 'float' }

/** 数值字段收窄：夹紧与取整只对 int/float 成立，文本与枚举走 trim 分支。 */
export function isNumericField(field: RuntimeSettingField): field is RuntimeNumericSettingField {
  return field.type === 'int' || field.type === 'float'
}

export function clampDraftValue(field: RuntimeNumericSettingField, raw: string): string {
  const text = raw.trim()
  if (text === '') return String(field.defaultValue)
  const numeric = Number(text)
  if (!Number.isFinite(numeric)) return String(field.defaultValue)

  // 收敛规则只有 share-type 一份：这里只负责把输入夹进范围，取整与精度仍走 normalizeFieldValue。
  const bounded = Math.min(Math.max(numeric, field.min ?? numeric), field.max ?? numeric)
  return String(normalizeFieldValue(field, bounded))
}

export function diffSettings(
  base: RuntimeSettingsValues,
  next: RuntimeSettingsValues,
): SettingChange[] {
  return RUNTIME_SETTING_FIELDS.filter((field) => base[field.key] !== next[field.key]).map(
    (field) => ({
      key: field.key,
      label: field.label,
      group: field.group,
      before: base[field.key],
      after: next[field.key],
    }),
  )
}

export function dirtyGroups(base: RuntimeSettingsValues, next: RuntimeSettingsValues): string[] {
  return [...new Set(diffSettings(base, next).map((change) => change.group))]
}

export function overrideCountOf(state: RuntimeSettingsState): number {
  return countRuntimeOverrides(state.global, state.override)
}

