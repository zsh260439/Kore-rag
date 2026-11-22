import type { ChannelResult, FusionConfig, FusionResult } from './retrieval.types.js'

// RED STUB：未融合，返回空结果。
export function fuseChannels(_channels: ChannelResult[], _config: FusionConfig): FusionResult {
  return { candidates: [], candidateCount: 0, recalled: 0, duplicate: 0 }
}
