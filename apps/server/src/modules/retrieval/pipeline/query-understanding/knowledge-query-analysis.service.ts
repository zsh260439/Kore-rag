/**
 * 负责：把一次 query 交给模型做意图与字段分析——构造提示、调用注入的分析器、收敛响应。
 * 不负责：模型输出的解析与字段规范化（在 knowledge-query-analysis.parse）。
 * 被谁调用：knowledge-query-engine.service.resolveAnalysis。
 *
 * 适配说明：基准里这里直接 new ChatOpenAI + 读 Nest 配置服务。当前项目没有该 LLM 客户端，
 * 按用户要求把模型调用抽象成注入的 `analyze(prompt): Promise<string>`；提示词与解析规则逐字不变。
 */

import {
  buildKnowledgeQueryAnalysisSystemPrompt,
  buildKnowledgeQueryAnalysisUserPrompt
} from './knowledge-query-analysis.prompts.js'
import {
  parseAnalysisResult,
  sanitizeRequestedFields
} from './knowledge-query-analysis.parse.js'
import type { KnowledgeQueryAnalysis, KnowledgeQueryAnalysisInput } from './knowledge-query-plan.types.js'

/** 模型分析器：入参是拼好的完整提示词，返回模型正文。 */
export type KnowledgeQueryAnalyzer = (prompt: string) => Promise<string>

export class KnowledgeQueryAnalysisService {
  constructor(private readonly analyzer: KnowledgeQueryAnalyzer) {}

  async analyze(
    input: KnowledgeQueryAnalysisInput
  ): Promise<KnowledgeQueryAnalysis | null> {
    let content: string
    try {
      content = await this.analyzer(buildAnalysisPrompt(input))
    } catch (error) {
      // 基准：分析失败只降级到规则信号，不让整轮规划失败。
      const message = error instanceof Error ? error.message : 'Unknown error'
      console.warn(`Query analysis skipped: ${message}`)
      return null
    }

    if (!content) {
      return null
    }

    return sanitizeRequestedFields(parseAnalysisResult(content), input.normalizedQuery)
  }
}

/** 系统提示与用户提示按基准顺序拼接成单条提示词，交给注入的分析器。 */
function buildAnalysisPrompt(input: KnowledgeQueryAnalysisInput): string {
  return [
    buildKnowledgeQueryAnalysisSystemPrompt(),
    buildKnowledgeQueryAnalysisUserPrompt(input)
  ].join('\n\n')
}
