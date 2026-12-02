import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createKnowledgeMaintenance,
  TRASH_PURGE_INTERVAL_MS
} from '../src/modules/knowledge/knowledge.maintenance.js'

afterEach(() => {
  vi.useRealTimers()
})

describe('KNOWLEDGE-MAINTENANCE 回收站定时清理', () => {
  it('启动先清一次，之后按周期复查；stop 后不再触发且可重复启动', async () => {
    vi.useFakeTimers()
    const purge = vi.fn(async () => ({ documents: 0, files: 0 }))
    const maintenance = createKnowledgeMaintenance({ purgeExpiredTrash: purge })

    maintenance.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(purge).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(TRASH_PURGE_INTERVAL_MS)
    expect(purge).toHaveBeenCalledTimes(2)

    maintenance.stop()
    await vi.advanceTimersByTimeAsync(TRASH_PURGE_INTERVAL_MS * 2)
    expect(purge).toHaveBeenCalledTimes(2)

    maintenance.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(purge).toHaveBeenCalledTimes(3)
    maintenance.stop()
  })
})
