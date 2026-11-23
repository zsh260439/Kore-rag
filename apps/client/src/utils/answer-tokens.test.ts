import { describe, expect, it } from 'vitest'
import { tokenizeParagraph } from './answer-tokens'

describe('ANSWER-TOKENS 段落解析', () => {
  it('把 **加粗** 与 [[n]] 角标拆成独立片段，其余文字保持原样', () => {
    const segments = tokenizeParagraph('必填 **发生时间** 与批次[[1]]，缺项不允许提交[[2]]。')

    expect(segments).toEqual([
      { kind: 'text', text: '必填 ' },
      { kind: 'strong', text: '发生时间' },
      { kind: 'text', text: ' 与批次' },
      { kind: 'ref', n: 1 },
      { kind: 'text', text: '，缺项不允许提交' },
      { kind: 'ref', n: 2 },
      { kind: 'text', text: '。' }
    ])
  })

  it('没有标记时返回单个文本片段，不产生空片段', () => {
    expect(tokenizeParagraph('纯文本结论。')).toEqual([{ kind: 'text', text: '纯文本结论。' }])
  })

  it('未闭合的 ** 与非法角标按普通文本保留，不吞内容', () => {
    expect(tokenizeParagraph('这里有 **未闭合 和 [x] 与 [[abc]]')).toEqual([
      { kind: 'text', text: '这里有 **未闭合 和 [x] 与 [[abc]]' }
    ])
  })
})
