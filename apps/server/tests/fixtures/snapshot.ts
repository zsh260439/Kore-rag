import type { RunSnapshot } from '@kore/share-type'
import { NARRATIVE_VERSION, processKindOf } from '@kore/share-type'

export function makeSnapshot(overrides: Partial<RunSnapshot> = {}): RunSnapshot {
  const base: RunSnapshot = {
    runId: 'run-1',
    conversationId: 'conv-1',
    clientMessageId: 'msg-1',
    mode: 'rag',
    think: false,
    web: false,
    rewrite: false,
    kbIds: ['kb-1'],
    documentIds: [],
    query: '冷链药品运输温度要求',
    attachments: [],
    configVersion: 3,
    indexVersions: ['idx-7'],
    promptVersion: 'prompt-v1',
    narrativeVersion: null
  }

  const merged = { ...base, ...overrides }
  const kind = processKindOf(merged)

  return { ...merged, narrativeVersion: kind === 'template' ? NARRATIVE_VERSION : null }
}
