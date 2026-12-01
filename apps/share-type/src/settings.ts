/**
 * 运行设置契约（v4 §4.2）：四组 21 项真实工程参数。
 * 全局默认 + 单库覆盖：KB 只保存显式 override，有效值 = 全局 published + KB override。
 * `stream.*` 是 Demo 原型实现参数，不属于运行设置，禁止进入本契约。
 */

export type RuntimeSettingsScope = 'global' | 'kb'

export type RuntimeSettingValue = string | number | boolean

export type RuntimeSettingType = 'int' | 'float' | 'bool' | 'text' | 'select'

export interface RuntimeSettingField {
  /** 点分字段路径，与后端运行时配置键一致。 */
  key: string
  group: string
  label: string
  type: RuntimeSettingType
  defaultValue: RuntimeSettingValue
  min?: number
  max?: number
  step?: number
  unit?: string
  options?: string[]
  /** 该字段影响的子系统；UI 据此标注生效边界。 */
  subsystem: 'retrieval' | 'answer' | 'index' | 'provider' | 'agent'
  /** active = 当前 run 真实读取；pending = 已持久化但对应子系统未接入。 */
  effect: 'active' | 'pending'
  /** 生效边界的唯一说明来源；UI 直接展示，不在组件内另写一套。 */
  note: string | null
}

export interface RuntimeSettingGroup {
  id: string
  label: string
  code: string
  description: string
  fields: RuntimeSettingField[]
}

export interface RuntimeSettingsValues {
  [key: string]: RuntimeSettingValue
}

/** 设置值不合契约；只在 HTTP 入口映射为 400，其余异常照常上抛为 500。 */
export class SettingValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SettingValidationError'
  }
}

export interface RuntimeSettingsState {
  scope: RuntimeSettingsScope
  /** 当前作用域的有效值（已合并 override）。 */
  values: RuntimeSettingsValues
  /** 全局 published 值。 */
  global: RuntimeSettingsValues
  /** 单库显式覆盖；scope=global 时为 null。 */
  override: RuntimeSettingsValues | null
  /** 当前生效配置版本号。 */
  version: number
  updatedAt: string | null
}

export const RUNTIME_SETTING_GROUPS: RuntimeSettingGroup[] = [
  {
    id: 'retrieval',
    label: '检索与问答',
    code: 'retrieval',
    description: '召回片段数、候选池规模与融合权重；决定一次问答拿多少证据。',
    fields: [
      {
        key: 'retrieval.workspaceTopK',
        group: 'retrieval',
        label: '回答片段数',
        type: 'int',
        defaultValue: 4,
        min: 1,
        max: 12,
        subsystem: 'retrieval',
        effect: 'active',
        note: null
      },
      {
        key: 'retrieval.previewTopK',
        group: 'retrieval',
        label: '预览片段数',
        type: 'int',
        defaultValue: 20,
        min: 1,
        max: 50,
        unit: '条',
        subsystem: 'retrieval',
        effect: 'active',
        note: '命中测试的默认条数，未显式传 topK 时读取；超过检索硬上限 12 时按 12 执行'
      },
      {
        key: 'retrieval.queryAnalysisEnabled',
        group: 'retrieval',
        label: '查询分析',
        type: 'bool',
        defaultValue: true,
        subsystem: 'retrieval',
        effect: 'active',
        note: '关闭后 run 不再改写查询，计划哈希同步变化'
      },
      {
        key: 'retrieval.bm25Weight',
        group: 'retrieval',
        label: 'BM25 权重',
        type: 'float',
        defaultValue: 1,
        min: 0.2,
        max: 3,
        step: 0.1,
        subsystem: 'retrieval',
        effect: 'active',
        note: null
      },
      {
        key: 'retrieval.vectorWeight',
        group: 'retrieval',
        label: '向量权重',
        type: 'float',
        defaultValue: 1,
        min: 0.2,
        max: 3,
        step: 0.1,
        subsystem: 'retrieval',
        effect: 'active',
        note: null
      }
    ]
  },
  {
    id: 'chunking',
    label: '索引与解析',
    code: 'chunking',
    description:
      '分块长度与解析方式；长度四项在上传与重建索引时生效，解析器与 OCR 仍待接入。',
    fields: [
      {
        key: 'chunk.targetChars',
        group: 'chunking',
        label: '目标分块',
        type: 'int',
        defaultValue: 1400,
        min: 200,
        max: 4000,
        unit: '字符',
        subsystem: 'retrieval',
        effect: 'active',
        note: '当前作为证据上下文预算，检索时直接生效'
      },
      {
        key: 'chunk.maxChars',
        group: 'chunking',
        label: '最大分块',
        type: 'int',
        defaultValue: 1800,
        min: 200,
        max: 4000,
        unit: '字符',
        subsystem: 'index',
        effect: 'active',
        note: '上传与重建索引时读取，改动后需重建才作用于已有片段'
      },
      {
        key: 'chunk.minChars',
        group: 'chunking',
        label: '最小分块',
        type: 'int',
        defaultValue: 600,
        min: 100,
        max: 2000,
        unit: '字符',
        subsystem: 'index',
        effect: 'active',
        note: '上传与重建索引时读取，改动后需重建才作用于已有片段'
      },
      {
        key: 'chunk.overlapChars',
        group: 'chunking',
        label: '重叠长度',
        type: 'int',
        defaultValue: 0,
        min: 0,
        max: 500,
        unit: '字符',
        subsystem: 'index',
        effect: 'active',
        note: '上传与重建索引时读取，改动后需重建才作用于已有片段'
      },
      {
        key: 'chunk.parser',
        group: 'chunking',
        label: '解析器',
        type: 'select',
        defaultValue: 'markdown',
        options: ['markdown', 'pdf', 'docx'],
        subsystem: 'index',
        effect: 'pending',
        note: '解析器按扩展名自动分派，此项目前不参与解析'
      },
      {
        key: 'ocr.enabled',
        group: 'chunking',
        label: '扫描件 OCR',
        type: 'bool',
        defaultValue: false,
        subsystem: 'index',
        effect: 'active',
        note: '上传与重建索引时读取；地址与模型留空则回落环境变量'
      }
    ]
  },
  {
    id: 'provider',
    label: '模型与供应商',
    code: 'provider',
    description: 'LLM / OCR 的地址与模型名；密钥仍只从环境读取，不入库。',
    fields: [
      {
        key: 'llm.baseUrl',
        group: 'provider',
        label: 'LLM 地址',
        type: 'text',
        defaultValue: '',
        subsystem: 'provider',
        effect: 'pending',
        note: 'LLM 地址当前只读环境变量 LLM_BASE_URL'
      },
      {
        key: 'llm.model',
        group: 'provider',
        label: 'LLM 模型',
        type: 'text',
        defaultValue: '',
        subsystem: 'provider',
        effect: 'pending',
        note: '模型名当前只读环境变量 LLM_MODEL'
      },
      {
        key: 'ocr.baseUrl',
        group: 'provider',
        label: 'OCR 地址',
        type: 'text',
        defaultValue: '',
        subsystem: 'provider',
        effect: 'active',
        note: 'OCR 请求地址；留空回落环境变量 OCR_BASE_URL'
      },
      {
        key: 'ocr.model',
        group: 'provider',
        label: 'OCR 模型',
        type: 'text',
        defaultValue: '',
        subsystem: 'provider',
        effect: 'active',
        note: 'OCR 模型名；留空回落环境变量 OCR_MODEL'
      },
      {
        key: 'documents.autoSync',
        group: 'provider',
        label: '文档自动同步',
        type: 'bool',
        defaultValue: true,
        subsystem: 'provider',
        effect: 'pending',
        note: '文档同步子系统未接入，暂不生效'
      },
      {
        key: 'documents.syncIntervalHours',
        group: 'provider',
        label: '同步间隔',
        type: 'int',
        defaultValue: 1,
        min: 1,
        max: 168,
        unit: '小时',
        subsystem: 'provider',
        effect: 'pending',
        note: '文档同步子系统未接入，暂不生效'
      }
    ]
  },
  {
    id: 'agent',
    label: 'Agent 与预算',
    code: 'agent',
    description: 'Agentic 执行器的轮次与工具上限；RAG 固定单 attempt，不读取这些字段。',
    fields: [
      {
        key: 'agent.maxAttemptsKb',
        group: 'agent',
        label: '知识库轮次',
        type: 'int',
        defaultValue: 3,
        min: 1,
        max: 6,
        subsystem: 'agent',
        effect: 'pending',
        note: 'Agentic 已冻结，当前 RAG 固定单 attempt'
      },
      {
        key: 'agent.maxAttemptsWeb',
        group: 'agent',
        label: '网页轮次',
        type: 'int',
        defaultValue: 2,
        min: 1,
        max: 6,
        subsystem: 'agent',
        effect: 'pending',
        note: 'Agentic 已冻结，当前 RAG 不读取网页轮次'
      },
      {
        key: 'agent.maxToolCallsKb',
        group: 'agent',
        label: '知识库单轮工具',
        type: 'int',
        defaultValue: 1,
        min: 1,
        max: 3,
        subsystem: 'agent',
        effect: 'pending',
        note: 'Agentic 已冻结，当前 RAG 固定单次检索'
      },
      {
        key: 'agent.maxToolCallsWeb',
        group: 'agent',
        label: '网页单轮工具',
        type: 'int',
        defaultValue: 2,
        min: 1,
        max: 4,
        subsystem: 'agent',
        effect: 'pending',
        note: 'Agentic 已冻结，当前 RAG 不调用工具'
      }
    ]
  }
]

export const RUNTIME_SETTING_FIELDS: RuntimeSettingField[] = RUNTIME_SETTING_GROUPS.flatMap(
  (group) => group.fields
)

export const RUNTIME_SETTING_FIELD_MAP: Record<string, RuntimeSettingField> = Object.fromEntries(
  RUNTIME_SETTING_FIELDS.map((field) => [field.key, field])
)

export const DEFAULT_RUNTIME_SETTINGS: RuntimeSettingsValues = Object.fromEntries(
  RUNTIME_SETTING_FIELDS.map((field) => [field.key, field.defaultValue])
)

/** 字段值按 schema 收敛：整数取整、浮点按 step 精度、字符串去空白、未知键丢弃。 */
export function normalizeRuntimeSettings(input: Record<string, unknown>): RuntimeSettingsValues {
  const out: RuntimeSettingsValues = { ...DEFAULT_RUNTIME_SETTINGS }
  for (const field of RUNTIME_SETTING_FIELDS) {
    const raw = input[field.key]
    if (raw === undefined) continue
    out[field.key] = normalizeFieldValue(field, raw)
  }
  return out
}

/** 单库 override 只归一化显式传入的键，缺省键保持“未覆盖”。 */
export function normalizeRuntimeOverrides(input: Record<string, unknown>): RuntimeSettingsValues {
  const out: RuntimeSettingsValues = {}
  for (const field of RUNTIME_SETTING_FIELDS) {
    const raw = input[field.key]
    if (raw === undefined) continue
    out[field.key] = normalizeFieldValue(field, raw)
  }
  return out
}

/** 单字段收敛；非法值直接报错，供发布入口返回 400，不在执行期静默修正。 */
export function normalizeFieldValue(field: RuntimeSettingField, raw: unknown): RuntimeSettingValue {
  if (field.type === 'bool') {
    if (typeof raw !== 'boolean') throw new SettingValidationError(`${field.key} 必须是布尔值`)
    return raw
  }
  if (field.type === 'text') {
    if (typeof raw !== 'string') throw new SettingValidationError(`${field.key} 必须是字符串`)
    return raw.trim()
  }
  if (field.type === 'select') {
    if (typeof raw !== 'string' || field.options === undefined || !field.options.includes(raw)) {
      throw new SettingValidationError(
        `${field.key} 只能是 ${(field.options ?? []).join(' / ')}`
      )
    }
    return raw
  }

  const numeric = typeof raw === 'number' ? raw : Number.NaN
  if (!Number.isFinite(numeric)) throw new SettingValidationError(`${field.key} 必须是数字`)
  if (field.min !== undefined && numeric < field.min) {
    throw new SettingValidationError(`${field.key} 不能小于 ${field.min}`)
  }
  if (field.max !== undefined && numeric > field.max) {
    throw new SettingValidationError(`${field.key} 不能大于 ${field.max}`)
  }

  if (field.type === 'int') return Math.round(numeric)
  const decimals = field.step === undefined ? 2 : String(field.step).split('.')[1]?.length ?? 0
  return Number(numeric.toFixed(decimals))
}

/** 有效值 = 全局 + 单库显式 override；override 为空时继承全局。 */
export function mergeRuntimeSettings(
  global: RuntimeSettingsValues,
  override: RuntimeSettingsValues | null
): RuntimeSettingsValues {
  return { ...global, ...(override ?? {}) }
}

/** 单库实际覆盖了多少字段：只统计与全局不同的键。 */
export function countRuntimeOverrides(
  global: RuntimeSettingsValues,
  override: RuntimeSettingsValues | null
): number {
  if (override === null) return 0
  return RUNTIME_SETTING_FIELDS.filter(
    (field) => field.key in override && override[field.key] !== global[field.key]
  ).length
}

/**
 * 候选数联动：与服务端 DEFAULT_RETRIEVAL_CONFIG 同一常量
 * clamp(topK × 6, 20, 120)；倍数与上下限是模块常量，不开放为设置项。
 */
export function candidateLimitOf(values: RuntimeSettingsValues): number {
  const topK = Number(values['retrieval.workspaceTopK'])
  return Math.min(Math.max(topK * 6, 20), 120)
}

/** 上下文预算：topK × 目标分块，单位字符；token 为估算值，UI 必须标注 estimate。 */
export function contextBudgetOf(values: RuntimeSettingsValues): {
  chars: number
  estimatedTokens: number
} {
  const chars = Number(values['retrieval.workspaceTopK']) * Number(values['chunk.targetChars'])
  return { chars, estimatedTokens: Math.round(chars / 1.5) }
}
