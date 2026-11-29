import { describe, expect, it, vi } from 'vitest'

const deps = vi.hoisted(() => ({
  chat: { kind: 'chat' },
  knowledge: { kind: 'knowledge' },
  tracker: { kind: 'tracker' },
  evalController: { kind: 'eval' },
  settingsController: { kind: 'settings' },
  init: vi.fn(),
  listen: vi.fn()
}))

vi.mock('../src/app.module.js', () => ({
  createAppModule: () => ({
    controller: deps.chat,
    knowledge: { controller: deps.knowledge },
    tracker: deps.tracker,
    eval: { controller: deps.evalController },
    settings: { controller: deps.settingsController },
    init: deps.init
  })
}))

vi.mock('../src/bootstrap/http.adapter.js', () => ({
  createHttpServer: vi.fn(() => ({ listen: deps.listen }))
}))

import { createHttpServer } from '../src/bootstrap/http.adapter.js'
import { startServer } from '../src/bootstrap/bootstrap.js'

describe('SETTINGS-BOOTSTRAP-001 真实入口装配', () => {
  it('把 eval 与 settings 控制器一起传入 HTTP 适配器，并监听指定端口', async () => {
    await startServer(3112)

    expect(deps.init).toHaveBeenCalledTimes(1)
    expect(createHttpServer).toHaveBeenCalledWith(
      deps.chat,
      deps.knowledge,
      deps.tracker,
      deps.evalController,
      deps.settingsController
    )
    expect(deps.listen).toHaveBeenCalledWith(3112)
  })
})
