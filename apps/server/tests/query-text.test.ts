import { describe, expect, it } from 'vitest'
import { shapeQueryText } from '../src/common/query-text.js'

describe('D-32 查询塑形（query-text.shapeQueryText）', () => {
  it('剥离疑问虚词，自然问句塑形为可命中的关键词组', () => {
    expect(shapeQueryText('上传上限是多少')).toBe('上传上限')
  })

  it('保留字母/数字 token 与 CJK 词组，不做同义词扩展', () => {
    expect(shapeQueryText('50MB 上传上限')).toBe('50MB 上传上限')
  })

  it('剥离「哪些/请/一下」等停用词', () => {
    expect(shapeQueryText('冷链药品运输温度要求有哪些')).toBe('冷链药品运输温度要求')
    expect(shapeQueryText('请介绍一下规范')).toBe('介绍 规范')
  })

  it('「怎么/如何」类疑问词剥离后保留实义词', () => {
    expect(shapeQueryText('怎么处理附件')).toBe('处理附件')
    expect(shapeQueryText('如何查看历史记录')).toBe('查看历史记录')
  })

  it('纯虚词或空串塑形为空，交由既有空召回口径处理', () => {
    expect(shapeQueryText('')).toBe('')
    expect(shapeQueryText('吗呢')).toBe('')
  })
})
