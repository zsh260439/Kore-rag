import { describe, expect, it } from 'vitest'
import { parseNdjson } from './chat-transport'

function line(seq: number, type: string, data: Record<string, unknown>): string {
  return JSON.stringify({ v: 1, runId: 'run-1', seq, type, occurredAt: '2026-11-23T00:00:00.000Z', data })
}

describe('RUN-STREAM-001 NDJSON 解析', () => {
  it('逐行解析为事件数组，保留事件类型与数据', () => {
    const text = [line(1, 'run.accepted', {}), line(2, 'answer.delta', { text: '偏差记录' })].join('\n') + '\n'

    const events = parseNdjson(text)

    expect(events).toHaveLength(2)
    expect(events[0].type).toBe('run.accepted')
    expect(events[1].data).toEqual({ text: '偏差记录' })
  })

  it('忽略空行与纯空白行', () => {
    const text = `${line(1, 'run.accepted', {})}\n\n   \n${line(2, 'run.completed', { status: 'ok' })}\n`

    expect(parseNdjson(text)).toHaveLength(2)
  })
})
