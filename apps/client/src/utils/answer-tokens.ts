/** 只认 Demo 支持的两种标记：**加粗** 与 [[n]] 角标；未闭合的按普通文本保留。 */
export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'strong'; text: string }
  | { kind: 'ref'; n: number; punct: string }

const MARKUP = /\*\*([^*]+)\*\*|\[\[(\d+)\]\]/g
const PUNCT = '。，、；：！？）】」』’”%,.!?;:'

/**
 * 一次遍历完成拆分与角标标点绑定（Demo 的 `.rw` 行为），不另设第二道工序。
 * 角标后的标点并入同一片段，渲染时用 nowrap 保证不被挤到下一行。
 */
export function parseAnswerParagraph(text: string): Inline[] {
  const out: Inline[] = []
  let last = 0

  for (const match of text.matchAll(MARKUP)) {
    const before = text.slice(last, match.index)
    if (before) out.push({ kind: 'text', text: before })

    if (match[2] === undefined) {
      out.push({ kind: 'strong', text: match[1] })
      last = match.index + match[0].length
      continue
    }

    const after = text.slice(match.index + match[0].length)
    const punct = after && PUNCT.includes(after[0]) ? after[0] : ''
    out.push({ kind: 'ref', n: Number(match[2]), punct })
    last = match.index + match[0].length + punct.length
  }

  const tail = text.slice(last)
  if (tail) out.push({ kind: 'text', text: tail })

  return out
}
