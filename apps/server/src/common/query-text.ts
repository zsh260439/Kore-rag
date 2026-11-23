/** 单行规范化：供 SQL 查询、Run JSON 与改写回退共用，避免三份实现漂移。 */
export function normalizeQueryText(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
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

/**
 * 查询塑形：抽取 CJK 词组与字母/数字 token，剥离常见疑问/停用虚词后再进 BM25。
 * 只做最小词法清理；无有效 token 时返回空串，由既有空召回口径处理。
 * 不追加第二轮检索、不改写 SQL 构造器、不扩展同义词。
 */
export function shapeQueryText(value: string): string {
  let text = normalizeQueryText(value)
  for (const stopword of QUERY_STOPWORDS) {
    text = text.split(stopword).join(' ')
  }
  const alnum = text.match(ALNUM_TOKEN) ?? []
  const cjk = text.match(CJK_RUN) ?? []
  return [...alnum, ...cjk].join(' ').trim()
}
