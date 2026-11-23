import type { TokenUsage } from '@kore/share-type'
import type { AnswerGenerator } from '../../runs/rag-run-executor.js'

/**
 * 进程内 fixture 生成器：按固定片段逐个输出，尊重 AbortSignal。
 * 不是真实 provider：model 标记为 fixture-llm，usage 为脚本值；
 * 流式回调、停止、引用与 token 统计仍走执行器同一条真实代码路径。
 * 仅供 ?source=fixture 回退路径使用，默认路径走抽取式生成器。
 */
export function createFixtureGenerator(chunks: string[] = ['按规范，冷链药品运输温度应保持在 2-8 摄氏度[1]。']): AnswerGenerator {
  return {
    async generate(input) {
      let text = ''
      let outputTokens = 0

      for (const chunk of chunks) {
        if (input.signal.aborted) {
          return {
            text,
            model: 'fixture-llm',
            usage: { input: 120, output: outputTokens, total: null, source: 'provider' } satisfies TokenUsage,
            ttftMs: 12,
            chunks: outputTokens / 5,
            genMs: 48,
            aborted: true
          }
        }
        input.onDelta(chunk)
        text += chunk
        outputTokens += 5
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
}
