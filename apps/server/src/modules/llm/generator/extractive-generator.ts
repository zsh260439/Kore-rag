import type { TokenUsage } from '@kore/share-type'
import type { AnswerGenerator, GenerateInput, GenerateResult } from '../../runs/rag-run-executor.js'

type Evidence = GenerateInput['evidence']
type EvidenceItem = Evidence[number]

const MODEL_ID = 'extractive-evidence'
const DEFAULT_MAX_CHUNK_CHARS = 300
const GROUNDING_NOTE = '以下回答基于检索片段抽取生成，未调用大模型。'
const NO_EVIDENCE_TEXT = '未检索到与问题相关的内容，无法给出有依据的回答。'

/** 证据引用元数据：字段全部来自检索命中候选，供追溯与测试核对，不经过答案文本编造。 */
export interface ExtractiveEvidenceRef {
  n: number
  chunkId: string
  documentName: string | null
  section: string | null
  page: number | null
}

export interface ExtractiveGeneratorOptions {
  maxChunkChars?: number
}

/**
 * 抽取式生成器：答案只由检索命中的真实片段组织，不调用外部 LLM。
 * 引用编号 n 取证据项的 citationIndex，与执行器命中表 kept 序号一一对应；
 * 文档名/章节/chunkId 均来自候选真实字段，无证据时不产生任何引用标记。
 * 本期没有 tokenizer：usage 置 null（source=unknown），耗时/分片数取真实测量值。
 */
export class ExtractiveGenerator implements AnswerGenerator {
  private readonly maxChunkChars: number

  constructor(options: ExtractiveGeneratorOptions = {}) {
    this.maxChunkChars = options.maxChunkChars ?? DEFAULT_MAX_CHUNK_CHARS
  }

  async generate(input: GenerateInput): Promise<GenerateResult> {
    const startedAt = Date.now()
    const evidence = dedupeByChunk(input.evidence)
    let text = ''
    let chunks = 0
    let ttftMs: number | null = null

    const emit = (delta: string): void => {
      if (ttftMs === null) ttftMs = Date.now() - startedAt
      input.onDelta(delta)
      text += delta
      chunks += 1
    }

    if (evidence.length === 0) {
      emit(NO_EVIDENCE_TEXT)
      return this.buildResult(text, chunks, ttftMs, Date.now() - startedAt, false)
    }

    emit(GROUNDING_NOTE)
    for (const item of evidence) {
      if (input.signal.aborted) {
        return this.buildResult(text, chunks, ttftMs, Date.now() - startedAt, true)
      }
      emit(this.renderLine(item))
    }

    return this.buildResult(text, chunks, ttftMs, Date.now() - startedAt, false)
  }

  private renderLine(item: EvidenceItem): string {
    const candidate = item.candidate
    const docName = normalizeDocName(candidate.documentName)
    const docPart = docName ? `《${docName}》` : ''
    const sectionPart = candidate.section ? `（${candidate.section}）` : ''
    const prefix = docPart || sectionPart ? `${docPart}${sectionPart}：` : ''
    const content = truncate(candidate.content, this.maxChunkChars)
    return `${prefix}${content}[[${item.citationIndex}]]`
  }

  private buildResult(text: string, chunks: number, ttftMs: number | null, genMs: number, aborted: boolean): GenerateResult {
    return {
      text,
      model: MODEL_ID,
      usage: { input: null, output: null, total: null, source: 'unknown' } satisfies TokenUsage,
      ttftMs,
      chunks,
      genMs,
      aborted
    }
  }
}

/** 文档名缺省（null 或空串）归一为 null，答案与引用都不补造标题。 */
function normalizeDocName(name: string | null): string | null {
  return name === '' ? null : name
}

/** 按 chunkId 去重，重复片段只保留首次出现的证据项。 */
function dedupeByChunk(items: EvidenceItem[]): EvidenceItem[] {
  const seen = new Set<string>()
  const unique: EvidenceItem[] = []

  for (const item of items) {
    if (seen.has(item.candidate.chunkId)) continue
    seen.add(item.candidate.chunkId)
    unique.push(item)
  }

  return unique
}

function truncate(content: string, maxChars: number): string {
  return content.length > maxChars ? `${content.slice(0, maxChars)}…` : content
}

/** 导出证据引用元数据快照，字段原样取自检索命中候选，供追溯与测试核对。 */
export function describeEvidenceRefs(items: EvidenceItem[]): ExtractiveEvidenceRef[] {
  return items.map((item) => ({
    n: item.citationIndex,
    chunkId: item.candidate.chunkId,
    documentName: normalizeDocName(item.candidate.documentName),
    section: item.candidate.section,
    page: item.candidate.page
  }))
}
