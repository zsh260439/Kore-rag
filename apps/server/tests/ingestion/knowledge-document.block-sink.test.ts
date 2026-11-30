import assert from 'node:assert/strict'
import { test } from 'vitest'

import {
  createBlockSink,
  joinRawContent,
  pushStructuredBlock
} from '../../src/modules/knowledge/ingestion/knowledge-document.block-sink.js'

test('U+0000 from pdf-parse superscripts is stripped before it reaches the database', () => {
  const sink = createBlockSink()
  pushStructuredBlock(sink, {
    blockType: 'page_paragraph',
    content: '洞外亮度(cd/m\u0000) 设定档位 实测功率',
    sectionPath: ['第 3 页']
  })

  assert.equal(sink.blocks[0].content, '洞外亮度(cd/m) 设定档位 实测功率')
  assert.doesNotMatch(joinRawContent(sink), /\u0000/)
})

test('offsets stay aligned with the cleaned content', () => {
  const sink = createBlockSink()
  pushStructuredBlock(sink, { blockType: 'paragraph', content: 'a\u0000b', sectionPath: [] })
  pushStructuredBlock(sink, { blockType: 'paragraph', content: 'c', sectionPath: [] })

  const raw = joinRawContent(sink)
  for (const block of sink.blocks) {
    assert.equal(raw.slice(block.startOffset, block.endOffset), block.content)
  }
})

test('content that is only control characters is dropped instead of stored as empty text', () => {
  const sink = createBlockSink()
  pushStructuredBlock(sink, { blockType: 'paragraph', content: '\u0000\u0000', sectionPath: [] })

  assert.equal(sink.blocks.length, 0)
})
