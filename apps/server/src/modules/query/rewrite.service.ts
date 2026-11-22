const PREFIXES = [/^请问/, /^请帮我/, /^帮我/, /^我想问一下/, /^想请问/]
const SUFFIXES = [/(是什么|是多少|有哪些|怎么办|怎么样|如何)$/]
const TRAILING_PUNCT = /[?？。！!，,；;：:\s]+$/g

/**
 * 单次改写：只做确定性规范化（去口语前缀/填充词/疑问后缀）。
 * 不做同义词扩展、不调用模型、不产生检索轮次；无实质变化时返回 null，不伪造改写。
 */
export function rewriteOnce(query: string): string | null {
  const original = query.trim()
  let text = original

  for (const prefix of PREFIXES) {
    text = text.replace(prefix, '')
  }

  text = text.replace(/的/g, '')
  text = text.replace(TRAILING_PUNCT, '')

  for (const suffix of SUFFIXES) {
    text = text.replace(suffix, '')
  }

  const rewritten = text.trim()

  return rewritten === '' || rewritten === original ? null : rewritten
}
