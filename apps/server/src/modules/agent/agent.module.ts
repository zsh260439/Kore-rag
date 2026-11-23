import { AgentService } from './agent.service.js'

/** agent 模块装配根：本期只装配冻结占位服务，不挂任何工具 / 路由。 */
export function createAgentModule() {
  const service = new AgentService()
  return { service }
}
