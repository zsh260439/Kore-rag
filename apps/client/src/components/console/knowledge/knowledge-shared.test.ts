import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('KNOWLEDGE-UI-SHARED 基础样式共享', () => {
  const shared = readFileSync(join(__dirname, 'knowledge-shared.css'), 'utf8')

  it('共享样式包含按钮主色、禁用态与空状态基础规则', () => {
    for (const selector of ['.btn.primary', '.btn:disabled', '.empty', '.empty b', '.empty p']) {
      expect(shared).toContain(`${selector} {`)
    }
  })

  it('列表与详情都通过 scoped src 引入共享样式，避免规则各自漂移', () => {
    for (const name of ['KbDetailPanel.vue', 'KbListPanel.vue']) {
      const source = readFileSync(join(__dirname, name), 'utf8')
      expect(source).toContain('<style scoped src="./knowledge-shared.css">')
    }
  })
})
