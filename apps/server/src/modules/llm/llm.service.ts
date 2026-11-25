import type { AnswerGenerator, GenerateInput, GenerateResult } from '../runs/rag-run-executor.js'

/**
 * 生成路径选择：
 * - `real`：显式真实 provider 生成；
 * - `extractive`：显式抽取式降级（本地片段拼装，标注未调用大模型）；
 * - `fixture`：进程内脚本回退；
 * - 缺省（null/undefined）：provider 已配置走 real，未配置诚实降级到 extractive。
 */
export type GeneratorSource = 'real' | 'extractive' | 'fixture'

export interface LlmServiceDeps {
  real: AnswerGenerator
  extractive: AnswerGenerator
  fixture: AnswerGenerator
  providerConfigured: boolean
}

/**
 * LLM 模块服务：按来源选择生成器并透传执行器端口。
 * 选择发生在工厂内部；执行器与调用方只认 AnswerGenerator 端口。
 */
export class LlmService {
  constructor(private readonly deps: LlmServiceDeps) {}

  generatorFor(source: GeneratorSource | null | undefined): AnswerGenerator {
    if (source === 'fixture') return this.deps.fixture
    if (source === 'extractive') return this.deps.extractive
    if (source === 'real') return this.deps.real
    return this.deps.providerConfigured ? this.deps.real : this.deps.extractive
  }

  generate(source: GeneratorSource | null | undefined, input: GenerateInput): Promise<GenerateResult> {
    return this.generatorFor(source).generate(input)
  }
}
