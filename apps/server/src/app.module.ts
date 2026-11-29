import { createChatModule, type ChatModuleConfig } from './modules/chat/chat.module.js'

/**
 * 根应用模块：整合 retrieval / query / runs / chat / knowledge / llm / agent 各业务模块装配。
 * 当前对外暴露 chat 模块控制器、knowledge Console 控制器与运行句柄；
 * bootstrap 入口只做监听装配，不在这里加规则。
 */
export function createAppModule(config: ChatModuleConfig = {}) {
  const chat = createChatModule(config)
  return {
    chat,
    controller: chat.controller,
    tracker: chat.tracker,
    queue: chat.queue,
    attachments: chat.attachments,
    pool: chat.pool,
    store: chat.store,
    knowledge: chat.knowledge,
    eval: chat.eval,
    settings: chat.settings,
    init: chat.init
  }
}
