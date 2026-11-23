import { describe, expect, it } from 'vitest'
import { bindRefPunctuation, tokenizeParagraph } from './answer-tokens'

describe('ANSWER-TOKENS 角标与标点绑定', () => {
  it('角标紧跟标点时绑成一组，避免句号被挤到下一行', () => {
    const inline = bindRefPunctuation(tokenizeParagraph('批次[[1]]。缺项[[2]]'))

    expect(inline).toEqual([
      { kind: 'text', text: '批次' },
      { kind: 'ref-punct', n: 1, punct: '。' },
      { kind: 'text', text: '缺项' },
      { kind: 'ref-punct', n: 2, punct: '' }
    ])
  })

  it('角标后面是文字时不吞内容', () => {
    const inline = bindRefPunctuation(tokenizeParagraph('见[[1]]第 3 节'))

    expect(inline).toEqual([
      { kind: 'text', text: '见' },
      { kind: 'ref-punct', n: 1, punct: '' },
      { kind: 'text', text: '第 3 节' }
    ])
  })
})

describe('ANSWER-TOKENS 段末角标', () => {
  it('角标正好在段末时标点不重复', () => {
    const inline = bindRefPunctuation(tokenizeParagraph('见[[1]]。'))

    expect(inline).toEqual([
      { kind: 'text', text: '见' },
      { kind: 'ref-punct', n: 1, punct: '。' }
    ])
  })
})
