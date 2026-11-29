import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const srcDir = fileURLToPath(new URL('../src', import.meta.url))
const modulesDir = join(srcDir, 'modules')

/** D-32 自治业务模块：三件套齐全。llm 由 S2 自建，单独校验 module/service 外壳。 */
const OWNED_MODULES = ['runs', 'retrieval', 'chat', 'query', 'agent', 'knowledge']
const LLM_MODULE = 'llm'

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

describe('D-32 模块自治布局守卫', () => {
  it('每个业务模块含 *.controller.ts / *.service.ts / *.module.ts 三件套', () => {
    for (const moduleName of OWNED_MODULES) {
      const controller = join(modulesDir, moduleName, `${moduleName}.controller.ts`)
      const service = join(modulesDir, moduleName, `${moduleName}.service.ts`)
      const module = join(modulesDir, moduleName, `${moduleName}.module.ts`)

      expect([controller, service, module].map(existsSync), `${moduleName} 三件套`).toEqual([true, true, true])
    }
  })

  it('llm 模块保留 S2 自建的 module/service 外壳（controller 由 S2 边界决定）', () => {
    expect(existsSync(join(modulesDir, LLM_MODULE, 'llm.module.ts'))).toBe(true)
    expect(existsSync(join(modulesDir, LLM_MODULE, 'llm.service.ts'))).toBe(true)
  })

  it('各模块 internal 私有依赖不外泄到所属模块之外', () => {
    // 规则本意：internal 只属于自己模块。此前只硬编码 runs，新增模块会误报。
    const offenders = collectTsFiles(modulesDir).flatMap((file) => {
      const owner = file.slice(modulesDir.length + 1).split(/[\\/]/)[0]
      const ownerDir = join(modulesDir, owner)
      return importSpecifiers(readFileSync(file, 'utf8'))
        .filter((specifier) => /internal\//.test(specifier) && !file.startsWith(ownerDir))
        .map((specifier) => `${file} → ${specifier}`)
    })

    expect(offenders).toEqual([])
  })

  it('retrieval/pg 的连接私有实现只在 retrieval 模块内被引用', () => {
    const retrievalDir = join(modulesDir, 'retrieval')
    const offenders = collectTsFiles(modulesDir).flatMap((file) =>
      importSpecifiers(readFileSync(file, 'utf8'))
        .filter((specifier) => /pg-connection/.test(specifier) && !file.startsWith(retrievalDir))
        .map((specifier) => `${file} → ${specifier}`)
    )

    expect(offenders).toEqual([])
  })

  it('旧顶层 src/http 与 src/pg 目录已全部下沉，不再残留', () => {
    expect(existsSync(join(srcDir, 'http'))).toBe(false)
    expect(existsSync(join(srcDir, 'pg'))).toBe(false)
  })
})
