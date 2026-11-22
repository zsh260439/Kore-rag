import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const modulesDir = fileURLToPath(new URL('../src/modules', import.meta.url))

function readModule(relativePath: string): string {
  return readFileSync(join(modulesDir, relativePath), 'utf8')
}

function importSpecifiers(source: string): string[] {
  return [...source.matchAll(/from\s+'([^']+)'/g)].map((match) => match[1])
}

describe('MODE-004 RAG 架构边界', () => {
  it('RagRunExecutor 不 import Agent / recovery / 动态工具', () => {
    const specifiers = importSpecifiers(readModule('runs/rag-run-executor.ts'))
    const forbidden = specifiers.filter((specifier) => /agent|recovery|tool-selector/i.test(specifier))

    expect(forbidden).toEqual([])
  })

  it('RagRunExecutor 不出现 AgentService / AgentPlanner / recovery-policy 符号', () => {
    const source = readModule('runs/rag-run-executor.ts')

    expect(source).not.toMatch(/AgentService/)
    expect(source).not.toMatch(/AgentPlanner/)
    expect(source).not.toMatch(/recovery-policy/)
    expect(source).not.toMatch(/candidate_filter/)
  })

  it('retrieval 模块不依赖 runs/agent，避免 RAG 反向耦合', () => {
    const files = readdirSync(join(modulesDir, 'retrieval')).filter((name) => name.endsWith('.ts'))

    for (const file of files) {
      const specifiers = importSpecifiers(readModule(`retrieval/${file}`))
      const forbidden = specifiers.filter((specifier) => /runs\/|agent|recovery/i.test(specifier))
      expect(forbidden).toEqual([])
    }
  })

  it('process-narrative 不调用模型或 provider（模板只能由事实生成）', () => {
    const source = readModule('runs/process-narrative.ts')

    expect(importSpecifiers(source).filter((specifier) => /provider|generator|llm/i.test(specifier))).toEqual([])
    expect(source).not.toMatch(/Math\.random/)
  })

  it('RAG 路径不出现 recovery-policy 生产文件', () => {
    const files = readdirSync(join(modulesDir, 'retrieval'))

    expect(files.includes('recovery-policy.ts')).toBe(false)
  })
})
