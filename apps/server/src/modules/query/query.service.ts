import { createFixedPlan, decideRoute, type PlanInput } from './fixed-plan.js'
import { rewriteOnce } from './rewrite.service.js'

/**
 * query 模块服务：固定计划与确定性口语改写的门面。
 * 不做同义词扩展、不调用模型；路由只区分寒暄 direct 与知识问题 knowledge。
 */
export class QueryService {
  plan(input: PlanInput, rewrittenQuery: string | null) {
    return createFixedPlan(input, rewrittenQuery)
  }

  rewrite(query: string): string | null {
    return rewriteOnce(query)
  }

  route(query: string) {
    return decideRoute(query)
  }
}
