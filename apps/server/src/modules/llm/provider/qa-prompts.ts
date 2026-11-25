import type { GenerateInput } from '../../runs/rag-run-executor.js'
import type { EvidenceItem } from '../../retrieval/retrieval.types.js'
import type { ChatCompletionMessage } from './chat-completion.js'

/**
 * RAG 问答提示词组装（迁移自原项目 knowledge-qa.prompts.ts 的接地问答口径）。
 * 只负责消息拼装；调模型、解析输出在 chat-completion / real-generator。
 */

/** 单条证据摘录字符上限（对齐原实现 EVIDENCE_EXCERPT_LIMIT=600）。 */
const MAX_EXCERPT_CHARS = 600

export function buildQaMessages(input: GenerateInput): ChatCompletionMessage[] {
  return [
    { role: 'system', content: buildSystemPrompt(input.grounded, input.evidence.length > 0) },
    { role: 'user', content: buildUserPrompt(input.question, input.evidence) }
  ]
}

function buildSystemPrompt(grounded: boolean, hasEvidence: boolean): string {
  if (!grounded || !hasEvidence) {
    return [
      '你是专业问答助手。',
      '本轮没有可依据的知识库摘录。',
      '请用常识回答，并明确说明答案并非基于知识库证据。',
      '回答语言要和用户问题一致。'
    ].join('\n')
  }

  return [
    '你是专业问答助手。',
    '只能把本轮提供的知识库摘录当作事实来源，不要用常识补足缺失的知识库事实。',
    '缺少必需事实时明确说证据不足；数字、标识符、角色、阈值、规则和结论必须能在摘录中直接找到。',
    '摘录中已出现的 OCR、图片、附件或表格文字可作为证据；请求中的标识符、数字、角色和值逐字照抄。',
    '不要从相似文档猜数字、日期、角色、阈值或标识符。',
    '回答语言要和用户问题一致。'
  ].join('\n')
}

function buildUserPrompt(question: string, evidence: EvidenceItem[]): string {
  const context = evidence.map(renderEvidenceBlock).join('\n\n') || '(未找到知识摘录)'

  return [
    `用户问题：\n${question}`,
    `用于校验的知识摘录：\n${context}`,
    '回答规则：',
    '- 事实性陈述只使用上面的知识库摘录；摘录没有覆盖的内容不要猜测。',
    '- 引用对应摘录编号时，在事实后标注单方括号编号，如 [1]；编号与摘录序号一致。',
    '- 只返回最终答案，不要包含额外标题、包裹标记或分析过程。'
  ].join('\n\n')
}

function renderEvidenceBlock(item: EvidenceItem): string {
  const candidate = item.candidate
  const docName = candidate.documentName || '(未命名文档)'
  const section = candidate.section ?? ''
  const content = truncate(candidate.content, MAX_EXCERPT_CHARS)

  return [
    `[${item.citationIndex}]`,
    `文档名: ${docName}`,
    `章节: ${section}`,
    `内容: ${content}`
  ].join('\n')
}

function truncate(content: string, maxChars: number): string {
  return content.length > maxChars ? `${content.slice(0, maxChars)}…` : content
}
