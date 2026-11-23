import type { AnswerGenerator, GenerateInput, GenerateResult } from '../runs/rag-run-executor.js'

/** 生成路径选择：默认抽取式；?source=fixture 走脚本回退。 */
export type GeneratorSource = 'extractive' | 'fixture'

export interface LlmServiceDeps {
  extractive: AnswerGenerator
  fixture: AnswerGenerator
}

/**
 * LLM 模块服务：按来源选择生成器并透传执行器端口。
 * 本期默认路径是抽取式生成器，不持有任何外部模型连接。
 */
export class LlmService {
  constructor(private readonly deps: LlmServiceDeps) {}

  generatorFor(source: GeneratorSource | null | undefined): AnswerGenerator {
    return source === 'fixture' ? this.deps.fixture : this.deps.extractive
  }

  generate(source: GeneratorSource | null | undefined, input: GenerateInput): Promise<GenerateResult> {
    return this.generatorFor(source).generate(input)
  }
}
