import {
  RUNTIME_SETTING_FIELDS,
  countRuntimeOverrides,
  type RuntimeSettingField,
  type RuntimeSettingValue,
  type RuntimeSettingsState,
  type RuntimeSettingsValues,
} from '@kore/share-type'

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

/** 作用域 id → 中文文案；未知值回退全局默认，不编造标签。 */
export function scopeLabelOf(scope: SettingsScope): string {
  return SCOPE_OPTIONS.find((option) => option.id === scope)?.label ?? SCOPE_OPTIONS[0].label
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
      if (field.type === 'text' || field.type === 'select') {
        return [field.key, String(value ?? field.defaultValue).trim()]
      }
      return [field.key, Number(clampDraftValue(field, String(value ?? '')))]
    }),
  )
}

export function clampDraftValue(field: RuntimeSettingField, raw: string): string {
  const text = raw.trim()
  if (text === '') return String(field.defaultValue)
  const numeric = Number(text)
  if (!Number.isFinite(numeric)) return String(field.defaultValue)

  const bounded = Math.min(Math.max(numeric, field.min ?? numeric), field.max ?? numeric)
  if (field.type === 'int') return String(Math.round(bounded))
  const decimals = field.step === undefined ? 2 : String(field.step).split('.')[1]?.length ?? 0
  return String(Number(bounded.toFixed(decimals)))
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

