import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const sourceRoot = fileURLToPath(new URL('.', import.meta.url))
const blockRank = { template: 0, script: 1, style: 2 } as const

type BlockName = keyof typeof blockRank

function vueFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return vueFiles(path)
    return entry.name.endsWith('.vue') ? [path] : []
  })
}

function blockOrder(path: string): BlockName[] {
  const source = readFileSync(path, 'utf8')
  return [...source.matchAll(/^<(template|script|style)\b[^>]*>/gm)].map(
    (match) => match[1] as BlockName
  )
}

describe('Vue SFC 项目结构约束', () => {
  it('所有组件按 template → script → style 排列', () => {
    const violations = vueFiles(sourceRoot)
      .map((path) => ({ path, order: blockOrder(path) }))
      .filter(({ order }) => {
        const expected = [...order].sort((a, b) => blockRank[a] - blockRank[b])
        return order[0] !== 'template' || order.some((block, index) => block !== expected[index])
      })
      .map(({ path, order }) => `${relative(sourceRoot, path)}: ${order.join(' → ')}`)

    expect(violations).toEqual([])
  })
})
