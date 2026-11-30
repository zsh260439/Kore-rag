import assert from 'node:assert/strict'
import { test } from 'vitest'

import { buildChunksFromBlocks } from '../../src/modules/knowledge/ingestion/knowledge-chunk-builder.js'

const config = { targetChars: 600, maxChars: 800, minChars: 300, overlapChars: 50 }

test('single OCR block respects chunk limits and overlap', () => {
  const chunks = buildChunksFromBlocks(
    [{ blockType: 'ocr_page', content: '字'.repeat(838), sectionPath: ['第 1 页'], startOffset: 0 }],
    config
  )

  assert.equal(chunks.length, 2)
  assert.ok(chunks.every((chunk) => chunk.content.length <= config.maxChars))
  assert.equal(chunks[1].blocks[0].content.length, config.overlapChars)
})

test('overlap does not mix PDF pages', () => {
  const chunks = buildChunksFromBlocks(
    [1, 2, 3].map((pageNumber) => ({
      blockType: 'ocr_page',
      content: String(pageNumber).repeat(600),
      pageNumber,
      sectionPath: [`第 ${pageNumber} 页`]
    })),
    config
  )

  assert.deepEqual(chunks.map((chunk) => chunk.blocks.map((block) => block.pageNumber)), [[1], [2], [3]])
})

test('orphan heading does not become a standalone chunk', () => {
  const chunks = buildChunksFromBlocks(
    [
      { blockType: 'heading', content: '执行摘要', title: '执行摘要', level: 2, pageNumber: 1, sectionPath: ['执行摘要'] },
      { blockType: 'paragraph', content: '正文'.repeat(80), pageNumber: 1, sectionPath: ['执行摘要'] },
      { blockType: 'heading', content: '控制指标明细', title: '控制指标明细', level: 2, pageNumber: 1, sectionPath: ['控制指标明细'] },
      { blockType: 'heading', content: '下一页', title: '下一页', level: 2, pageNumber: 2, sectionPath: ['下一页'] },
      { blockType: 'paragraph', content: '内容'.repeat(80), pageNumber: 2, sectionPath: ['下一页'] }
    ],
    config
  )

  assert.equal(chunks.some((chunk) => chunk.content === '控制指标明细'), false)
  assert.equal(chunks[0].blocks.at(-1)?.content, '控制指标明细')
})

test('orphan heading is preserved when no same-page content exists', () => {
  const chunks = buildChunksFromBlocks(
    [{ blockType: 'heading', content: '独立标题', title: '独立标题', level: 2, pageNumber: 1, sectionPath: ['独立标题'] }],
    config
  )

  assert.equal(chunks[0].content, '独立标题')
})

test('small same-page sections are packed near target size', () => {
  const smallConfig = { targetChars: 353, maxChars: 400, minChars: 300, overlapChars: 0 }
  const blocks = [147, 221, 210, 88, 33, 46].flatMap((length, index) => [
    {
      blockType: 'heading',
      content: `章节${index}`,
      title: `章节${index}`,
      level: 2,
      pageNumber: 1,
      sectionPath: [`章节${index}`]
    },
    {
      blockType: 'paragraph',
      content: '文'.repeat(length - 3),
      pageNumber: 1,
      sectionPath: [`章节${index}`]
    }
  ])
  const chunks = buildChunksFromBlocks(blocks, smallConfig)

  assert.equal(chunks.length, 2)
  assert.ok(chunks.every((chunk) => chunk.content.length <= smallConfig.maxChars))
})

test('page-less markdown sections are packed instead of degenerating into fragments', () => {
  /* md/txt 没有 pageNumber。若坚持「必须同页」才打包，每个 ## 小节都会独立成 40~60 字的碎片，
     embedding 语义几乎为空。这里锁住「无页码时按长度打包」这条契约。 */
  const config = { targetChars: 400, maxChars: 500, minChars: 200, overlapChars: 0 }
  /* 每节必须带自己的 heading，才能真的切出多个 section 并走到跨 section 打包分支；
     只用 paragraph 会被 splitBlocksBySection 当成单一 section，测不到这条契约。 */
  const blocks = Array.from({ length: 6 }, (_, index) => [
    {
      blockType: 'heading' as const,
      content: `第${index}节`,
      title: `第${index}节`,
      level: 2,
      sectionPath: [`第${index}节`]
    },
    {
      blockType: 'paragraph' as const,
      content: `第${index}节正文`.concat('内容'.repeat(50)),
      sectionPath: [`第${index}节`]
    }
  ]).flat()
  const chunks = buildChunksFromBlocks(blocks, config)

  assert.ok(chunks.length < 6, '无页码时不应一节一块')
  assert.ok(chunks.every((chunk) => chunk.content.length <= config.maxChars))
  const joined = chunks.map((chunk) => chunk.content).join('')
  for (let index = 0; index < 6; index += 1) {
    assert.ok(joined.includes(`第${index}节正文`), `第${index}节内容不得丢失`)
  }
})

test('orphan heading merges into the previous same-page chunk even when it is already at target size', () => {
  /* 只有 mergeOrphanHeadingSections 才会把「同页、前面已满 targetChars」的孤立标题并进上一块；
     若只依赖 packAdjacentSmallChunks，这一块会被长度判断先 flush，标题会独立成块。 */
  const chunks = buildChunksFromBlocks(
    [
      { blockType: 'paragraph', content: '正'.repeat(600), pageNumber: 1, sectionPath: ['正文'] },
      { blockType: 'heading', content: '孤立标题', title: '孤立标题', level: 2, pageNumber: 1, sectionPath: ['孤立标题'] }
    ],
    config
  )

  assert.equal(chunks.length, 1)
  assert.equal(chunks[0].blocks.at(-1)?.content, '孤立标题')
})

test('orphan heading merges forward when no previous same-page section exists', () => {
  /* 文档首个 section 就是孤立标题时，previous 不存在，只能向后并进同页的下一节。
     这里用 vlm_page 让打包分支无法兜底，确保断言咬住 mergeOrphanHeadingSections 的 next 分支。 */
  const chunks = buildChunksFromBlocks(
    [
      { blockType: 'heading', content: '孤立标题', title: '孤立标题', level: 2, pageNumber: 1, sectionPath: ['孤立标题'] },
      { blockType: 'heading', content: '正文标题', title: '正文标题', level: 2, pageNumber: 1, sectionPath: ['正文标题'] },
      { blockType: 'vlm_page', content: 'VISUAL DOCUMENT', pageNumber: 1, sectionPath: ['第 1 页', 'VLM'] }
    ],
    config
  )

  assert.equal(chunks.length, 1)
  assert.equal(chunks[0].blocks[0].content, '孤立标题')
})

test('a later heading keeps its original position', () => {
  const chunks = buildChunksFromBlocks(
    [
      { blockType: 'table', content: '实验报告', pageNumber: 1, sectionPath: [] },
      { blockType: 'heading', content: '实验目的', title: '实验目的', level: 2, pageNumber: 1, sectionPath: ['实验目的'] },
      { blockType: 'paragraph', content: '正文', pageNumber: 1, sectionPath: ['实验目的'] }
    ],
    config
  )

  assert.equal(chunks[0].content, '实验报告\n\n实验目的\n\n正文')
})

test('non-indexable image placeholders stay only in chunk metadata', () => {
  const chunks = buildChunksFromBlocks(
    [
      {
        blockType: 'image',
        content: '图 12 QQ_1782493338801',
        pageNumber: 12,
        sectionPath: ['实验截图'],
        metadata: { indexable: false }
      },
      {
        blockType: 'paragraph',
        content: '路由器根据目的网络选择下一跳。',
        pageNumber: 13,
        sectionPath: ['实验截图']
      }
    ],
    config
  )

  assert.equal(chunks.length, 1)
  assert.equal(chunks[0].content, '实验截图\n\n路由器根据目的网络选择下一跳。')
  assert.equal(chunks[0].blocks.length, 2)
})

test('VLM page evidence stays as an independent chunk', () => {
  const chunks = buildChunksFromBlocks(
    [
      {
        blockType: 'paragraph',
        content: '前置正文'.repeat(80),
        pageNumber: 7,
        sectionPath: ['版本与归档']
      },
      {
        blockType: 'vlm_page',
        content: [
          'VISUAL CONTROL DASHBOARD',
          'ALERT THRESHOLD',
          '83%',
          'ACTION CODE',
          'ACT-PSEC-23'
        ].join('\n'),
        pageNumber: 7,
        sectionPath: ['第 7 页', 'VLM 结构增强']
      },
      {
        blockType: 'paragraph',
        content: '后续正文'.repeat(80),
        pageNumber: 7,
        sectionPath: ['趋势说明']
      }
    ],
    config
  )

  assert.equal(chunks.length, 3)
  assert.equal(chunks[1].blocks.length, 1)
  assert.equal(chunks[1].blocks[0].blockType, 'vlm_page')
})
