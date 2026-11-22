import type { TokenUsage } from '@kore/share-type'
import type { AnswerGenerator } from '../../src/modules/runs/rag-run-executor.js'
import type { EvidenceItem } from '../../src/modules/retrieval/retrieval.types.js'

export interface GeneratorOptions {
  afterDelta?: (index: number) => void
}

export interface ScriptedGenerator extends AnswerGenerator {
  calls: number
  lastEvidence: EvidenceItem[]
  lastGrounded: boolean
}

/**
 * 真实流式生成器 fixture：按片段逐个输出，尊重 AbortSignal。
 * 它不是 mock：executor 的流、停止、引用与 token 统计都走同一条真实代码路径。
 */
export function createGenerator(chunks: string[], options: GeneratorOptions = {}): ScriptedGenerator {
  const generator: ScriptedGenerator = {
    calls: 0,
    lastEvidence: [],
    lastGrounded: false,
    async generate(input) {
      generator.calls += 1
      generator.lastEvidence = input.evidence
      generator.lastGrounded = input.grounded
      let text = ''
      let outputTokens = 0

      for (const [index, chunk] of chunks.entries()) {
        if (input.signal.aborted) {
          return {
            text,
            model: 'fixture-llm',
            usage: { input: 120, output: outputTokens, total: null, source: 'provider' },
            ttftMs: 12,
            chunks: outputTokens / 5,
            genMs: 48,
            aborted: true
          }
        }

        input.onDelta(chunk)
        text += chunk
        outputTokens += 5
        options.afterDelta?.(index)
      }

      return {
        text,
        model: 'fixture-llm',
        usage: { input: 120, output: outputTokens, total: 120 + outputTokens, source: 'provider' } satisfies TokenUsage,
        ttftMs: 12,
        chunks: chunks.length,
        genMs: 48,
        aborted: false
      }
    }
  }

  return generator
}
