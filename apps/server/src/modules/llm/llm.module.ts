import type { AnswerGenerator } from '../runs/rag-run-executor.js'
import { ExtractiveGenerator } from './generator/extractive-generator.js'
import { createFixtureGenerator } from './generator/fixture-generator.js'
import { resolveLlmProviderConfig, type LlmProviderConfig } from './provider/provider-config.js'
import { RealLlmGenerator } from './provider/real-generator.js'
import { LlmService } from './llm.service.js'

export interface LlmModule {
  service: LlmService
  extractiveGenerator: AnswerGenerator
  fixtureGenerator: AnswerGenerator
  realGenerator: AnswerGenerator
  /** 装配缺省生成器：provider 已配置为 real，否则诚实降级 extractive。 */
  defaultGenerator: AnswerGenerator
  providerConfig: LlmProviderConfig
}

/**
 * llm 模块装配根：provider 已配置时缺省走真实生成器；未配置时缺省降级到抽取式生成器。
 * fixture 生成器仅供显式回退。本期无 HTTP 端点：生成器由 chat 模块经执行器端口调用。
 */
export function createLlmModule(): LlmModule {
  const providerConfig = resolveLlmProviderConfig()
  const extractiveGenerator = new ExtractiveGenerator()
  const fixtureGenerator = createFixtureGenerator()
  const realGenerator = new RealLlmGenerator({ config: providerConfig })
  const defaultGenerator = providerConfig.configured ? realGenerator : extractiveGenerator

  return {
    extractiveGenerator,
    fixtureGenerator,
    realGenerator,
    defaultGenerator,
    providerConfig,
    service: new LlmService({
      real: realGenerator,
      extractive: extractiveGenerator,
      fixture: fixtureGenerator,
      providerConfigured: providerConfig.configured
    })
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
export { RealLlmGenerator } from './provider/real-generator.js'
export {
  LlmProviderNotConfiguredError,
  LlmEmptyQuestionError,
  LlmEmptyAnswerError
} from './provider/real-generator.js'
export { resolveLlmProviderConfig, parseLlmProviderConfig, loadEnvFile } from './provider/provider-config.js'
export type { LlmProviderConfig } from './provider/provider-config.js'
