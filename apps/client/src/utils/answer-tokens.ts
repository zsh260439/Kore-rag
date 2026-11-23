export type Segment =
  | { kind: 'text'; text: string }
  | { kind: 'strong'; text: string }
  | { kind: 'ref'; n: number }

const MARKUP = /\*\*([^*]+)\*\*|\[\[(\d+)\]\]/g

/** 只认 Demo 支持的两种标记：**加粗** 与 [[n]] 角标；未闭合的按普通文本保留。 */
export function tokenizeParagraph(text: string): Segment[] {
  const segments: Segment[] = []
  let last = 0

  for (const match of text.matchAll(MARKUP)) {
    const at = match.index
    if (at > last) segments.push({ kind: 'text', text: text.slice(last, at) })
    segments.push(match[2] ? { kind: 'ref', n: Number(match[2]) } : { kind: 'strong', text: match[1] })
    last = at + match[0].length
  }

  if (last < text.length) segments.push({ kind: 'text', text: text.slice(last) })

  return segments
}

/** 绑定后不再有裸 ref：每个角标都带上了它的标点（可能为空串）。 */
export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'strong'; text: string }
  | { kind: 'ref-punct'; n: number; punct: string }

const PUNCT = '。，、；：！？）】」』’”%,.!?;:'

/** 角标与紧跟的标点绑成一个整体，避免句号被挤到下一行。 */
export function bindRefPunctuation(segments: Segment[]): Inline[] {
  const inline: Inline[] = []

  segments.forEach((segment, index) => {
    if (segment.kind !== 'ref') {
      inline.push(segment)
      return
    }

    const next = segments[index + 1]
    const nextText = next?.kind === 'text' ? next.text : ''
    const punct = PUNCT.includes(nextText.charAt(0)) ? nextText.charAt(0) : ''
    inline.push({ kind: 'ref-punct', n: segment.n, punct })

    if (punct) {
      segments[index + 1] = { kind: 'text', text: nextText.slice(1) }
    }
  })

  return inline.filter((segment) => segment.kind !== 'text' || segment.text !== '')
}
