import { describe, expect, it } from 'vitest'
import type { MessageCitation } from '../types/thread'
import {
  citationByNumber,
  citationMeta,
  citationTitle,
  danglingMarkerNumbers,
  markerCitationNumbers,
  orderedCitations
} from './citations'

function citation(partial: Partial<MessageCitation>): MessageCitation {
  return {
    n: 1,
    documentName: null,
    chunkId: null,
    documentId: null,
    revisionId: null,
    indexVersionId: null,
    page: null,
    section: null,
    text: null,
    score: null,
    ...partial
  }
}

describe('CITATIONS 编号提取', () => {
  it('按出现顺序提取 [[n]] 编号并去重', () => {
    expect(markerCitationNumbers('先留痕[[1]]，再隔离[[2]]，重复引用[[1]]。')).toEqual([1, 2])
  })

  it('无角标时返回空数组，非法角标不参与提取', () => {
    expect(markerCitationNumbers('普通文本 [x] 与 [[abc]]')).toEqual([])
  })
})

describe('CITATIONS 列表整理与查表', () => {
  it('orderedCitations 按编号升序并剔除非法条目', () => {
    const rows = orderedCitations([
      citation({ n: 3, section: '第三节' }),
      citation({ n: 1, section: '第一节' }),
      citation({ n: 2, section: '第二节' })
    ])

    expect(rows.map((row) => row.n)).toEqual([1, 2, 3])
  })

  it('citationByNumber 命中返回对应引用，未命中返回 undefined', () => {
    const rows = [citation({ n: 1, chunkId: 'c1' })]

    expect(citationByNumber(rows, 1)?.chunkId).toBe('c1')
    expect(citationByNumber(rows, 2)).toBeUndefined()
  })

  it('danglingMarkerNumbers 只返回正文有角标但列表缺失的编号', () => {
    const rows = [citation({ n: 1 }), citation({ n: 2 })]

    expect(danglingMarkerNumbers('留痕[[1]]，隔离[[2]]，待补证[[3]]。', rows)).toEqual([3])
  })
})

describe('CITATIONS 展示文案', () => {
  it('标题优先真实文档名，依次回退章节、documentId，都缺时落 —，不臆造', () => {
    expect(citationTitle(citation({ documentName: '冷链SOP.pdf', section: '2.1 温度要求' }))).toBe('冷链SOP.pdf')
    expect(citationTitle(citation({ section: '2.1 温度要求' }))).toBe('2.1 温度要求')
    expect(citationTitle(citation({ documentId: 'd1' }))).toBe('d1')
    expect(citationTitle(citation({}))).toBe('—')
  })

  it('副信息章节在前，只拼接真实存在的字段，缺项不占位', () => {
    expect(
      citationMeta(
        citation({ section: '2.1 温度要求', page: 3, revisionId: 'r1', indexVersionId: 'idx-7', chunkId: 'c1' })
      )
    ).toBe('2.1 温度要求 · 第 3 页 · 修订 r1 · 索引 idx-7 · c1')
    expect(citationMeta(citation({}))).toBe('')
  })
})
