import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { recordResult, renderMarkdown, selectNext } from './tasks-core.js'
import type { TaskTable } from './types.js'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const TABLE = join(ROOT, 'docs/plan/tasks.json')
const VIEW = join(ROOT, 'docs/plan/TASKS.md')
const JOURNAL = join(ROOT, 'docs/evidence/LOOP-LOG.md')

const load = (): TaskTable => JSON.parse(readFileSync(TABLE, 'utf8')) as TaskTable
const save = (table: TaskTable): void => writeFileSync(TABLE, `${JSON.stringify(table, null, 2)}\n`, 'utf8')
const flag = (name: string): string | undefined => {
  const index = process.argv.indexOf(`--${name}`)
  return index === -1 ? undefined : process.argv[index + 1]
}

function render(): void {
  writeFileSync(VIEW, renderMarkdown(load()), 'utf8')
}

function next(): void {
  const selection = selectNext(load())

  if (selection.task) {
    const task = selection.task
    console.log(`可执行：${task.id} ${task.title}`)
    console.log(`门禁：${task.gate} · 依据：${task.ruleRefs.join('、')} · 测试：${task.testIds.join(', ') || '无'}`)
    console.log(`说明：${task.note}`)
    for (const step of task.verify) console.log(`验证[${step.label}]：${step.command}`)
    console.log(`回写：node_modules/.bin/tsx tools/tasks.ts done ${task.id} --evidence <路径> --note "<结论>"`)
    console.log('交付前必答：本轮是否遵守 CODEGEN_RULES（逐条自查 + 偏离项处理）')
  } else {
    console.log(`无任务可执行：${selection.reason}`)
  }

  for (const item of selection.frontier) console.log(`阻塞：${item.id} — ${item.blockedBy}`)
  if (selection.reason !== 'ready') process.exitCode = 2
}

function finish(ok: boolean): void {
  const id = process.argv[3]
  const note = ok ? flag('note') ?? '' : flag('reason') ?? '未说明原因'
  const evidence = (flag('evidence') ?? '').split(',').map((item) => item.trim()).filter(Boolean)
  const at = new Date().toISOString()
  const table = recordResult(load(), { id, ok, evidence, note, at })

  save(table)
  render()
  appendFileSync(JOURNAL, `- ${at} ${id} ${ok ? 'done' : 'failed'} ${note}${evidence.length ? ` · ${evidence.join(', ')}` : ''}\n`, 'utf8')
  console.log(`${id} → ${ok ? 'done' : 'failed'}`)
}

const command = process.argv[2]

if (command === 'next') next()
else if (command === 'done') finish(true)
else if (command === 'fail') finish(false)
else if (command === 'render') {
  render()
  console.log('docs/plan/TASKS.md 已刷新')
} else {
  console.log('用法：tsx tools/tasks.ts next | done <id> --evidence a,b --note "…" | fail <id> --reason "…" | render')
  process.exitCode = 1
}
