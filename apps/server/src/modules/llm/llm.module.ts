import type { AnswerGenerator } from '../runs/rag-run-executor.js'
import { ExtractiveGenerator } from './generator/extractive-generator.js'
import { createFixtureGenerator } from './generator/fixture-generator.js'
import { LlmService } from './llm.service.js'

export interface LlmModule {
  service: LlmService
  extractiveGenerator: AnswerGenerator
  fixtureGenerator: AnswerGenerator
}

/**
 * llm 模块装配根：默认真实路径为抽取式生成器，fixture 生成器仅供回退。
 * 本期无 HTTP 端点：生成器由 chat 模块经执行器端口调用，不在此挂 controller。
 */
export function createLlmModule(): LlmModule {
  const extractiveGenerator = new ExtractiveGenerator()
  const fixtureGenerator = createFixtureGenerator()

  return {
    extractiveGenerator,
    fixtureGenerator,
    service: new LlmService({ extractive: extractiveGenerator, fixture: fixtureGenerator })
  }
}

export { ExtractiveGenerator } from './generator/extractive-generator.js'
export type { ExtractiveEvidenceRef, ExtractiveGeneratorOptions } from './generator/extractive-generator.js'
export { describeEvidenceRefs } from './generator/extractive-generator.js'
export { createFixtureGenerator } from './generator/fixture-generator.js'
export { createNullEmbeddingPort } from './embedding/embedding.port.js'
export type { EmbeddingPort } from './embedding/embedding.port.js'
export { LlmService } from './llm.service.js'
export type { GeneratorSource, LlmServiceDeps } from './llm.service.js'
