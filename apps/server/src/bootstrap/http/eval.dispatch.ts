/** eval 域路由：只做 HTTP → EvalController 的参数转接。 */
import type { IncomingMessage } from 'node:http'
import type { HttpResponse } from '../../modules/chat/chat.controller.js'
import type { EvalController } from '../../modules/eval/eval.controller.js'
import { readBody, writeBadRequest } from './io.js'

export async function dispatchEval(
  evalController: EvalController,
  req: IncomingMessage,
  path: string,
  url: URL
): Promise<HttpResponse | undefined> {
  if (!path.startsWith('/api/eval')) return undefined
  const rest = path.slice('/api/eval'.length).replace(/^\/$/, '')
  const segments = rest.split('/').filter(Boolean)
  const method = req.method ?? 'GET'

  if (segments.length === 0) return undefined
  const [head, second, third] = segments

  if (head === 'overview' && method === 'GET' && segments.length === 1) {
    return evalController.overview()
  }
  if (head === 'activities' && method === 'GET' && segments.length === 1) {
    return evalController.activities()
  }
  if (head === 'todos' && method === 'GET' && segments.length === 1) {
    return evalController.todos()
  }
  if (head === 'report' && method === 'GET' && segments.length === 1) {
    return evalController.report(url.searchParams.get('taskId') ?? undefined)
  }
  if (head === 'cost' && method === 'GET' && segments.length === 1) {
    return evalController.cost()
  }
  if (head === 'docs' && method === 'GET' && segments.length === 1) {
    return evalController.docs()
  }

  if (head === 'metric-versions') {
    if (method === 'GET' && segments.length === 1) return evalController.metricVersions()
    if (method === 'GET' && second !== undefined) return evalController.metricVersion(second)
  }

  if (head === 'tasks') {
    if (method === 'GET' && segments.length === 1) {
      return evalController.tasks(url.searchParams.get('status') ?? undefined)
    }
    if (method === 'POST' && segments.length === 1) {
      const body = await readBody(req)
      if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
      return evalController.createTask(body as never)
    }
    if (second !== undefined && method === 'GET' && third === undefined) {
      return evalController.taskDetail(second)
    }
    if (second !== undefined && method === 'DELETE' && third === undefined) {
      return evalController.deleteTask(second)
    }
    if (second !== undefined && method === 'POST' && third === 'cancel') {
      return evalController.cancelTask(second)
    }
    if (second !== undefined && method === 'POST' && third === 'resume') {
      return evalController.resumeTask(second)
    }
  }

  if (head === 'cases') {
    if (method === 'GET' && segments.length === 1) {
      return evalController.cases(
        url.searchParams.get('pass') ?? undefined,
        url.searchParams.get('taskId') ?? undefined
      )
    }
    if (second !== undefined && method === 'GET') {
      return evalController.caseDetail(second, url.searchParams.get('taskId') ?? undefined)
    }
  }

  if (head === 'config') {
    if (method === 'GET' && segments.length === 1) return evalController.config()
    if (method === 'PUT' && second === 'draft') {
      const body = await readBody(req)
      if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
      return evalController.saveConfig(body as never)
    }
    if (method === 'POST' && second === 'rollback') {
      const body = await readBody(req)
      if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
      return evalController.rollbackConfig(body as never)
    }
  }

  if (head === 'index-versions') {
    if (method === 'GET' && segments.length === 1) return evalController.indexVersions()
    if (method === 'POST' && segments.length === 1) {
      const body = await readBody(req)
      if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
      return evalController.createIndexVersion(body as never)
    }
    if (second !== undefined && method === 'POST' && third === 'activate') {
      return evalController.activateIndexVersion(second)
    }
  }

  if (head === 'prompts') {
    if (method === 'GET' && segments.length === 1) return evalController.prompts()
    if (second !== undefined && method === 'PUT') {
      const body = await readBody(req)
      if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
      return evalController.savePrompt(second, body as never)
    }
    if (second !== undefined && method === 'POST' && third === 'rollback') {
      const body = await readBody(req)
      if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
      return evalController.rollbackPrompt(second, body as never)
    }
  }

  if (head === 'datasets') {
    if (method === 'GET' && segments.length === 1) return evalController.datasets()
    if (method === 'POST' && second === 'import') {
      const body = await readBody(req)
      if (body === undefined) return writeBadRequest('请求体不是合法 JSON')
      return evalController.importCases(body as never)
    }
  }

  if (head === 'prices') {
    if (method === 'GET' && segments.length === 1) return evalController.prices()
    if (method === 'POST' && second === 'sync') return evalController.syncPrices()
  }

  return undefined
}
