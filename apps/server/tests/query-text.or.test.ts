import { describe, expect, it } from 'vitest'
import { buildBm25QueryText, extractBm25Terms, extractQueryTerms, shapeQueryText } from '../src/common/query-text.js'

describe('A 分区 BM25 长查询分词与 OR 兜底', () => {
  it('主问题塑形为整段词元；BM25 侧展开 bigram OR，不整句合取空匹配', () => {
    expect(extractQueryTerms('上传上限是多少')).toEqual(['上传上限'])
    expect(shapeQueryText('上传上限是多少')).toBe('上传上限')
    expect(buildBm25QueryText('上传上限是多少')).toBe('上传 OR 传上 OR 上限')
  })

  it('长自然问句抽取多个实义词并以 OR 连接，去重重复词', () => {
    const terms = extractBm25Terms('请问系统对于用户单次上传的文件大小有没有限制最大允许上传多少 MB')
    expect(terms).toContain('上传')
    expect(terms).toContain('MB')
    expect(terms.filter((t) => t === '上传')).toHaveLength(1)

    const bm25 = buildBm25QueryText('请问系统对于用户单次上传的文件大小有没有限制最大允许上传多少 MB')
    expect(bm25).toBe(terms.join(' OR '))
    expect(bm25.split(' OR ')).toHaveLength(terms.length)
  })

  it('纯虚词 / 空串塑形为空，交由既有空召回口径处理', () => {
    expect(extractQueryTerms('')).toEqual([])
    expect(buildBm25QueryText('')).toBe('')
    expect(buildBm25QueryText('吗呢请')).toBe('')
  })

  it('字母数字 token 与 CJK 词组同时保留，不做同义词扩展', () => {
    expect(extractQueryTerms('50MB 上传上限 50MB')).toEqual(['50MB', '上传上限'])
  })
})
