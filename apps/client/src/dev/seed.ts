import type { ThreadMessage } from '../types/thread'
import { sampleThread } from './sample-thread'

/** 版式样例开关只在 dev 入口读取 BOM，产物组件不碰 window。 */
export function readDemoSeed(search: string): ThreadMessage[] {
  return new URLSearchParams(search).get('thread') === 'demo' ? sampleThread : []
}
