import type { RunSnapshot } from '@kore/share-type'
import type { RagRunExecutor, RunExecution } from './rag-run-executor.js'

/**
 * run 模块服务：执行器对外门面。run 的受理 / 流订阅 / 取消 / 查询端点由 chat 模块
 * 控制器统一派发，本服务只承接单次执行，不持有 HTTP 协议逻辑。
 */
export class RunsService {
  constructor(private readonly executor: RagRunExecutor) {}

  execute(snapshot: RunSnapshot, signal: AbortSignal): Promise<RunExecution> {
    return this.executor.execute(snapshot, signal)
  }
}
