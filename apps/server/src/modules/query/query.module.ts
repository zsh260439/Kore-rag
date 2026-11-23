import { QueryService } from './query.service.js'

/** query 模块装配根：暴露计划 / 改写服务，供 run 执行器注入。 */
export function createQueryModule() {
  const service = new QueryService()
  return { service }
}
