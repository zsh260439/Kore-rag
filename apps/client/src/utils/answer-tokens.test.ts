import { describe, expect, it } from 'vitest'
import { parseAnswerParagraph } from './answer-tokens'

describe('ANSWER 段落解析', () => {
  it('把 **加粗** 与 [[n]] 角标拆成独立片段，其余文字保持原样', () => {
    const segments = parseAnswerParagraph('必填 **发生时间** 与批次[[1]]，缺项不允许提交[[2]]。')

    expect(segments).toEqual([
      { kind: 'text', text: '必填 ' },
      { kind: 'strong', text: '发生时间' },
      { kind: 'text', text: ' 与批次' },
      { kind: 'ref', n: 1, punct: '，' },
      { kind: 'text', text: '缺项不允许提交' },
      { kind: 'ref', n: 2, punct: '。' }
    ])
  })

  it('没有标记时返回单个文本片段，不产生空片段', () => {
    expect(parseAnswerParagraph('纯文本结论。')).toEqual([{ kind: 'text', text: '纯文本结论。' }])
  })

  it('未闭合的 ** 与非法角标按普通文本保留，不吞内容', () => {
    expect(parseAnswerParagraph('这里有 **未闭合 和 [x] 与 [[abc]]')).toEqual([
      { kind: 'text', text: '这里有 **未闭合 和 [x] 与 [[abc]]' }
    ])
  })

  it('角标紧跟标点时绑成一组，避免句号被挤到下一行', () => {
    const inline = parseAnswerParagraph('批次[[1]]。缺项[[2]]')

    expect(inline).toEqual([
      { kind: 'text', text: '批次' },
      { kind: 'ref', n: 1, punct: '。' },
      { kind: 'text', text: '缺项' },
      { kind: 'ref', n: 2, punct: '' }
    ])
  })

  it('角标正好在段末时标点不重复', () => {
    expect(parseAnswerParagraph('见[[1]]。')).toEqual([
      { kind: 'text', text: '见' },
      { kind: 'ref', n: 1, punct: '。' }
    ])
  })

  it('角标后面是文字时不吞内容', () => {
    expect(parseAnswerParagraph('见[[1]]第 3 节')).toEqual([
      { kind: 'text', text: '见' },
      { kind: 'ref', n: 1, punct: '' },
      { kind: 'text', text: '第 3 节' }
    ])
  })
})
