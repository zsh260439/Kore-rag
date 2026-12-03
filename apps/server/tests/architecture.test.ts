import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const modulesDir = fileURLToPath(new URL('../src/modules', import.meta.url))

function readModule(relativePath: string): string {
  return readFileSync(join(modulesDir, relativePath), 'utf8')
}

function collectTsFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const full = join(directory, name)
    if (statSync(full).isDirectory()) return collectTsFiles(full)

    return name.endsWith('.ts') ? [full] : []
  })
}

function importSpecifiers(source: string): string[] {
  return [...source.matchAll(/from\s+'([^']+)'/g)].map((match) => match[1])
}

describe('MODE-004 RAG 架构边界', () => {
  it('modules 目录不引入 recovery / 动态工具；agent 边界仅由 agent 模块内部引用', () => {
    const agentDir = join(modulesDir, 'agent')
    const offenders = collectTsFiles(modulesDir).flatMap((file) =>
      importSpecifiers(readFileSync(file, 'utf8'))
        .filter((specifier) => {
          if (/recovery|tool-selector|candidate-filter/i.test(specifier)) return true
          if (/agent/i.test(specifier)) return !file.startsWith(agentDir)
          return false
        })
        .map((specifier) => `${file} → ${specifier}`)
    )

    expect(offenders).toEqual([])
  })

  it('RagRunExecutor 不出现 AgentService / AgentPlanner / recovery-policy 符号', () => {
    const source = readModule('runs/rag-run-executor.ts')

    expect(source).not.toMatch(/AgentService/)
    expect(source).not.toMatch(/AgentPlanner/)
    expect(source).not.toMatch(/recovery-policy/)
    expect(source).not.toMatch(/candidate_filter/)
  })

  it('普通 RAG 检索入口不接入 Agent 补证阶段', () => {
    for (const file of [
      'retrieval/retrieval.service.ts',
      'retrieval/full-execution.ts'
    ]) {
      const source = readModule(file)

      expect(source).not.toMatch(/RetrievalExpansionStage/)
      expect(source).not.toMatch(/agentDriver/)
      expect(source).not.toMatch(/applyAgentSupplement/)
    }
  })

  it('retrieval 模块不依赖 runs，避免 RAG 反向耦合', () => {
    const files = collectTsFiles(join(modulesDir, 'retrieval'))

    for (const file of files) {
      const specifiers = importSpecifiers(readFileSync(file, 'utf8'))
      const forbidden = specifiers.filter((specifier) => /runs\//.test(specifier))
      expect(forbidden).toEqual([])
    }
  })

  it('process-narrative 不调用模型或 provider（模板只能由事实生成）', () => {
    const source = readModule('runs/internal/process-narrative.ts')

    expect(importSpecifiers(source).filter((specifier) => /provider|generator|llm/i.test(specifier))).toEqual([])
    expect(source).not.toMatch(/Math\.random/)
  })

  it('RAG 路径不出现 recovery-policy 生产文件', () => {
    const files = readdirSync(join(modulesDir, 'retrieval'))

    expect(files.includes('recovery-policy.ts')).toBe(false)
  })
})
