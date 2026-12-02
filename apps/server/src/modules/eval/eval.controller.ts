import { API_ERROR } from '@kore/share-type'
import type {
  CreateEvalIndexBody,
  CreateEvalTaskBody,
  EvalConfigParams,
  ImportEvalCasesBody,
  SaveEvalPromptBody
} from '@kore/share-type'
import type { HttpResponse } from '../chat/chat.controller.js'
import { EvalService, EvalTaskNotFoundError, EvalVersionNotFoundError } from './eval.service.js'

const RUN_STATUSES = new Set(['running', 'ok', 'err', 'stop'])
const CASE_KINDS = new Set(['fact', 'multi', 'refusal'])

/**
 * 评测台 HTTP 控制器：只在入口边界校验一次请求体，内部交给 EvalService。
 * 错误映射：404 版本/任务不存在，400 非法输入，其余交给上层 500。
 */
export class EvalController {
  constructor(private readonly service: EvalService) {}

  async overview(): Promise<HttpResponse> {
    return ok(await this.service.overview())
  }

  async metricVersions(): Promise<HttpResponse> {
    return ok({ versions: await this.service.metricVersions() })
  }

  async metricVersion(id: string): Promise<HttpResponse> {
    return this.guard(async () => ok(await this.service.metricVersion(id)))
  }

  async activities(): Promise<HttpResponse> {
    return ok({ activities: await this.service.activities() })
  }

  async todos(): Promise<HttpResponse> {
    return ok({ todos: await this.service.todos() })
  }

  async tasks(status?: string): Promise<HttpResponse> {
    if (status !== undefined && !RUN_STATUSES.has(status)) {
      return invalid('status 只能是 running / ok / err / stop')
    }
    return ok({ tasks: await this.service.listTasks(status) })
  }

  async createTask(body: CreateEvalTaskBody): Promise<HttpResponse> {
    const labels = [body.configLabel, body.indexLabel, body.datasetLabel]
    if (labels.some((label) => typeof label !== 'string' || label.length === 0)) {
      return invalid('configLabel / indexLabel / datasetLabel 不能为空')
    }
    return ok(await this.service.createTask(body), 201)
  }

  async taskDetail(id: string): Promise<HttpResponse> {
    return this.guard(async () => ok(await this.service.taskDetail(id)))
  }

  async cancelTask(id: string): Promise<HttpResponse> {
    return this.guard(async () => ok(await this.service.cancelTask(id)))
  }

  async resumeTask(id: string): Promise<HttpResponse> {
    return this.guard(async () => ok(await this.service.resumeTask(id)))
  }

  async deleteTask(id: string): Promise<HttpResponse> {
    return this.guard(async () => {
      await this.service.deleteTask(id)
      return ok({ id, deleted: true })
    })
  }

  async report(taskId?: string): Promise<HttpResponse> {
    const id = taskId ?? (await this.service.latestFinishedTaskId())
    if (id === undefined) return invalid('尚无评测任务，无法生成报告')
    return this.guard(async () => ok(await this.service.report(id)))
  }

  async cases(passed?: string, taskId?: string): Promise<HttpResponse> {
    if (passed !== undefined && passed !== 'true' && passed !== 'false') {
      return invalid('pass 只能是 true / false')
    }
    return ok({
      cases: await this.service.cases(
        passed === undefined ? undefined : passed === 'true',
        taskId
      )
    })
  }

  async caseDetail(id: string, taskId?: string): Promise<HttpResponse> {
    return this.guard(async () => ok(await this.service.caseDetail(id, taskId)))
  }

  async config(): Promise<HttpResponse> {
    return ok(await this.service.configState())
  }

  async saveConfig(body: { params: EvalConfigParams }): Promise<HttpResponse> {
    if (typeof body.params !== 'object' || body.params === null) {
      return invalid('params 必须是对象')
    }
    return ok(await this.service.saveConfig(body.params), 201)
  }

  async rollbackConfig(body: { label: string }): Promise<HttpResponse> {
    if (typeof body.label !== 'string' || body.label.length === 0) {
      return invalid('label 不能为空')
    }
    return this.guard(async () => ok(await this.service.rollbackConfig(body.label)))
  }

  async indexVersions(): Promise<HttpResponse> {
    return ok({ versions: await this.service.indexVersions() })
  }

  async createIndexVersion(body: CreateEvalIndexBody): Promise<HttpResponse> {
    if (
      typeof body.embedding !== 'string' ||
      body.embedding.length === 0 ||
      typeof body.splitter !== 'string' ||
      body.splitter.length === 0 ||
      !Number.isInteger(body.dimensions) ||
      body.dimensions <= 0 ||
      !Number.isInteger(body.chunkSize) ||
      body.chunkSize <= 0 ||
      !Number.isInteger(body.overlap) ||
      body.overlap < 0 ||
      body.overlap >= body.chunkSize
    ) {
      return invalid('embedding / dimensions / chunkSize / overlap 不合法')
    }
    return ok(await this.service.createIndexVersion(body), 201)
  }

  async activateIndexVersion(id: string): Promise<HttpResponse> {
    return this.guard(async () => ok(await this.service.activateIndexVersion(id)))
  }

  async prompts(): Promise<HttpResponse> {
    return ok({ prompts: await this.service.prompts() })
  }

  async savePrompt(key: string, body: SaveEvalPromptBody): Promise<HttpResponse> {
    if (typeof body.body !== 'string' || body.body.length === 0 || !Array.isArray(body.variables)) {
      return invalid('body 不能为空，variables 必须是数组')
    }
    return this.guard(async () => ok(await this.service.savePrompt(key, body), 201))
  }

  async rollbackPrompt(key: string, body: { label: string }): Promise<HttpResponse> {
    if (typeof body.label !== 'string' || body.label.length === 0) {
      return invalid('label 不能为空')
    }
    return this.guard(async () => ok(await this.service.rollbackPrompt(key, body.label)))
  }

  async datasets(): Promise<HttpResponse> {
    return ok({ datasets: await this.service.datasets() })
  }

  async importCases(body: ImportEvalCasesBody): Promise<HttpResponse> {
    if (
      typeof body.name !== 'string' ||
      body.name.length === 0 ||
      !Array.isArray(body.cases) ||
      body.cases.length === 0
    ) {
      return invalid('name 不能为空，cases 不能为空')
    }
    const invalidCase = body.cases.find(
      (item) =>
        typeof item.key !== 'string' ||
        item.key.length === 0 ||
        typeof item.question !== 'string' ||
        !CASE_KINDS.has(item.kind)
    )
    if (invalidCase !== undefined) return invalid('case 需要 key / question / kind(fact|multi|refusal)')
    return ok(await this.service.importCases(body), 201)
  }

  async docs(): Promise<HttpResponse> {
    return ok(await this.service.docs())
  }

  async cost(): Promise<HttpResponse> {
    return ok(await this.service.costSummary())
  }

  async prices(): Promise<HttpResponse> {
    return ok({ prices: await this.service.prices() })
  }

  async syncPrices(): Promise<HttpResponse> {
    return ok({ prices: await this.service.syncPrices() })
  }

  private async guard(handler: () => Promise<HttpResponse>): Promise<HttpResponse> {
    try {
      return await handler()
    } catch (error) {
      if (error instanceof EvalTaskNotFoundError || error instanceof EvalVersionNotFoundError) {
        return { status: 404, body: { ok: false, status: 404, code: API_ERROR.notFound, message: error.message }, contentType: 'application/json' }
      }
      throw error
    }
  }
}

function ok(payload: object, status = 200): HttpResponse {
  return { status, body: { ok: true, ...payload }, contentType: 'application/json' }
}

function invalid(message: string): HttpResponse {
  return {
    status: 400,
    body: { ok: false, status: 400, code: API_ERROR.invalidInput, message },
    contentType: 'application/json'
  }
}
