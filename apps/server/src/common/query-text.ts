/**
 * 查询文本处理（迁移自原项目 knowledge pipeline 的查询归一化口径）：
 * NFKC 折叠 + 标点归位 + 空白压缩；中文分词交给 pg_search chinese_compatible，
 * 本模块只做停用词剥离、词元抽取与 BM25 查询表达式组装。
 */

/** 中文标点 / 弯引号归位：检索前换成空格或半角等价物（参照原 common/text/normalize.ts）。 */
const PUNCTUATION_REPLACEMENTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/[“”"]/g, '"'],
  [/[‘’]/g, "'"],
  [/[，、；：,;:]/g, ' '],
  [/[。！？]/g, ' ']
]

/** 单行规范化：NFKC + 标点归位 + 压空白；供 SQL 查询、Run JSON 与改写回退共用。 */
export function normalizeQueryText(value: string): string {
  let result = value.normalize('NFKC')
  for (const [pattern, replacement] of PUNCTUATION_REPLACEMENTS) {
    result = result.replace(pattern, replacement)
  }
  return result.replace(/\s+/g, ' ').trim()
}

/** 有改写用改写，否则原文；rewritten 为 null 表示未产生改写。 */
export function effectiveQuery(query: string, rewritten: string | null): string {
  return rewritten ?? query
}

/**
 * 最小疑问/停用虚词清单：只剥离句式虚词，不做同义词扩展、不做语义改写。
 * 短语优先于单字匹配，避免把词内字误删。
 */
const QUERY_STOPWORDS = [
  '有哪些', '是什么', '为什么', '有没有', '是不是', '怎么样', '多少', '什么', '怎么', '如何',
  '哪些', '哪个', '哪里', '一下', '请', '是', '吗', '呢', '嘛', '啊', '呀', '吧', '的', '了'
]

const ALNUM_TOKEN = /[A-Za-z0-9]+(?:[.#-][A-Za-z0-9]+)*/g
const CJK_RUN = /[一-鿿]+/g

function stripStopwords(value: string): string {
  let text = normalizeQueryText(value)
  for (const stopword of QUERY_STOPWORDS) {
    text = text.split(stopword).join(' ')
  }
  return text
}

/** CJK 滑动二元组：单字保留原样；与 chinese_compatible 的二元分词口径对齐。 */
function splitCjkRun(run: string): string[] {
  if (run.length <= 1) return [run]
  const out: string[] = []
  for (let i = 0; i < run.length - 1; i += 1) out.push(run.slice(i, i + 2))
  return out
}

/** 按出现顺序去重。 */
function dedupe(terms: string[]): string[] {
  return [...new Set(terms)]
}

/**
 * 查询塑形词元：抽取字母/数字 token 与整段 CJK 词组，剥离停用虚词。
 * 供向量侧与展示使用；不做同义词扩展、不做语义改写。
 */
export function extractQueryTerms(value: string): string[] {
  const text = stripStopwords(value)
  return dedupe([...(text.match(ALNUM_TOKEN) ?? []), ...(text.match(CJK_RUN) ?? [])])
}

/**
 * BM25 词元：字母/数字 token 保留原词，CJK 切段展开为二元组，
 * 避免长自然问句整段进入合取查询后缺词空匹配。
 */
export function extractBm25Terms(value: string): string[] {
  const text = stripStopwords(value)
  const alnum = text.match(ALNUM_TOKEN) ?? []
  const cjk = (text.match(CJK_RUN) ?? []).flatMap(splitCjkRun)
  return dedupe([...alnum, ...cjk])
}

/**
 * 查询塑形：整段词元以空格连接，剥离停用虚词后再进检索。
 * 无有效词时返回空串，由既有空召回口径处理；不追加第二轮检索、不扩展同义词。
 */
export function shapeQueryText(value: string): string {
  return extractQueryTerms(value).join(' ').trim()
}

/**
 * BM25 查询词组装：词元以 OR 连接，长问句缺任一词不再整句空匹配。
 * 仅组装查询表达式，仍是单轮单通道检索；无 recovery、无二次检索、无同义词扩展。
 * 无有效词时返回空串，由既有空召回口径处理。
 */
export function buildBm25QueryText(value: string): string {
  return extractBm25Terms(value).join(' OR ').trim()
}
