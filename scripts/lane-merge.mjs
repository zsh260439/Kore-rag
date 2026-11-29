#!/usr/bin/env node
// 总集成入口：把已完成的功能 lane 依次合并进 integration-lane，并跑全量验证。
// 用法：
//   node scripts/lane-merge.mjs            预演 + 实际合并（失败自动回滚）
//   node scripts/lane-merge.mjs --dry-run  只看会发生什么，不改任何分支
//   node scripts/lane-merge.mjs --promote  合并全部通过后，把 integration-lane 快进到 main
//
// 设计约束：只动 integration-lane 与 main，不动任何功能 lane 的工作区。

import { spawnSync } from 'node:child_process'
import path from 'node:path'

const LANES = [
  { name: 'knowledge', branch: 'feat/knowledge-console' },
  { name: 'settings', branch: 'feat/settings-console' },
  { name: 'trace', branch: 'feat/trace-console' },
  { name: 'eval', branch: 'feat/eval-console' },
]
const TARGET = 'integration-lane'
const MAIN = 'main'

const argv = process.argv.slice(2)
const DRY = argv.includes('--dry-run')
const PROMOTE = argv.includes('--promote')

function git(args, cwd) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' })
  return {
    code: r.status ?? 1,
    out: (r.stdout ?? '').trim(),
    err: (r.stderr ?? '').trim(),
  }
}

function ok(msg) {
  console.log(`  \u2713 ${msg}`)
}

function bad(msg) {
  console.log(`  \u2717 ${msg}`)
}

function info(msg) {
  console.log(`  \u00b7 ${msg}`)
}

function worktreeMap(root) {
  const { out } = git(['worktree', 'list', '--porcelain'], root)
  const map = new Map()
  let current = null
  for (const line of out.split(/\r?\n/)) {
    if (line.startsWith('worktree ')) current = line.slice('worktree '.length)
    else if (line.startsWith('branch ')) {
      map.set(line.slice('branch '.length).replace('refs/heads/', ''), current)
    }
  }
  return map
}

function verify(cwd) {
  const r = spawnSync('pnpm', ['verify'], { cwd, encoding: 'utf8', shell: true })
  const output = `${r.stdout ?? ''}${r.stderr ?? ''}`
  return { code: r.status ?? 1, output }
}

function tail(text, lines) {
  return text.trimEnd().split(/\r?\n/).slice(-lines).join('\n')
}

const root = git(['rev-parse', '--show-toplevel'], process.cwd()).out
if (!root) {
  console.error('不在 git 仓库内')
  process.exit(1)
}

const trees = worktreeMap(root)
const targetDir = trees.get(TARGET)
if (!targetDir) {
  console.error(`找不到 ${TARGET} 的 worktree，先执行 git worktree add`)
  process.exit(1)
}

console.log(DRY ? '模式：预演（不改任何分支）' : '模式：实际合并')
console.log(`集成目录：${targetDir}\n`)

const targetBranch = git(['rev-parse', '--abbrev-ref', 'HEAD'], targetDir).out
if (targetBranch !== TARGET) {
  console.error(`${targetDir} 当前在 ${targetBranch}，不是 ${TARGET}`)
  process.exit(1)
}

const targetDirty = git(['status', '--porcelain'], targetDir).out
if (targetDirty) {
  console.error('集成目录有未提交改动，先处理干净再跑：')
  console.error(targetDirty)
  process.exit(1)
}

const pending = []
for (const lane of LANES) {
  const laneDir = trees.get(lane.branch)
  if (!laneDir) {
    bad(`${lane.name}: 找不到分支 ${lane.branch} 的 worktree`)
    continue
  }
  const dirty = git(['status', '--porcelain'], laneDir).out
  const commits = git(['log', '--oneline', `${TARGET}..${lane.branch}`], laneDir).out
  const count = commits ? commits.split(/\r?\n/).length : 0
  if (dirty) {
    bad(`${lane.name}: 有未提交改动，跳过（等它自己提交）`)
    continue
  }
  if (count === 0) {
    info(`${lane.name}: 无新提交`)
    continue
  }
  ok(`${lane.name}: ${count} 个新提交待合并`)
  pending.push({ ...lane, count })
}

if (pending.length === 0) {
  console.log('\n没有需要合并的 lane。')
  if (!PROMOTE) process.exit(0)
}

console.log('')
const merged = []
for (const lane of pending) {
  console.log(`合并 ${lane.branch}（${lane.count} 个提交）`)

  const probe = spawnSync(
    'git',
    ['merge-tree', '--write-tree', '--name-only', 'HEAD', lane.branch],
    { cwd: targetDir, encoding: 'utf8' },
  )
  if (probe.status !== 0) {
    bad('有冲突，未合并。冲突文件：')
    console.log(tail(probe.stdout ?? '', 20))
    continue
  }
  ok('冲突预检通过')

  if (DRY) {
    info('预演模式，跳过实际合并')
    continue
  }

  const before = git(['rev-parse', 'HEAD'], targetDir).out
  const merge = spawnSync(
    'git',
    ['merge', '--no-ff', '--no-edit', lane.branch],
    { cwd: targetDir, encoding: 'utf8' },
  )
  if (merge.status !== 0) {
    bad('合并失败，已回滚')
    console.log(tail(`${merge.stdout ?? ''}${merge.stderr ?? ''}`, 15))
    git(['reset', '--hard', before], targetDir)
    continue
  }

  console.log('  跑 pnpm verify（typecheck + 全量测试）…')
  const result = verify(targetDir)
  if (result.code !== 0) {
    bad('验证未通过，已回滚到合并前')
    console.log(tail(result.output, 30))
    git(['reset', '--hard', before], targetDir)
    continue
  }

  ok('合并后验证通过')
  merged.push(lane.name)
}

console.log('')
if (DRY) {
  console.log(`预演结束：${pending.length} 个 lane 可以合并，未改动任何分支。`)
  process.exit(0)
}

if (merged.length === 0 && pending.length > 0) {
  console.log('本轮没有任何 lane 合并成功。')
  process.exit(1)
}

if (merged.length > 0) {
  console.log(`已合并：${merged.join('、')}`)
  console.log(`integration-lane 现在在 ${git(['rev-parse', '--short', 'HEAD'], targetDir).out}`)
}

if (PROMOTE) {
  const mainDir = trees.get(MAIN)
  if (!mainDir) {
    bad(`找不到 ${MAIN} 的 worktree`)
    process.exit(1)
  }
  const dirtyFiles = git(['status', '--porcelain'], mainDir)
    .out.split(/\r?\n/)
    .filter(Boolean)
    .map((line) => line.slice(3).trim().replace(/^"|"$/g, ''))
  const toApply = git(['diff', '--name-only', `${MAIN}..${TARGET}`], mainDir)
    .out.split(/\r?\n/)
    .filter(Boolean)
  const blocked = dirtyFiles.filter((file) => toApply.includes(file))
  if (blocked.length > 0) {
    bad('主工作区有与本次提升重叠的未提交改动，未提升到 main：')
    console.log(blocked.map((file) => `    ${file}`).join('\n'))
    process.exit(1)
  }
  if (dirtyFiles.length > 0) info(`主工作区有 ${dirtyFiles.length} 个无关未提交改动，保持原样`)
  console.log('')
  console.log(`把 ${TARGET} 快进到 ${MAIN}`)
  const ff = spawnSync('git', ['merge', '--ff-only', TARGET], { cwd: mainDir, encoding: 'utf8' })
  if (ff.status !== 0) {
    bad('快进失败')
    console.log(tail(`${ff.stdout ?? ''}${ff.stderr ?? ''}`, 15))
    process.exit(1)
  }
  ok(`main 现在在 ${git(['rev-parse', '--short', 'HEAD'], mainDir).out}`)
}

console.log('')
console.log('下一步：到各 lane 继续开发，或运行 --promote 把集成结果落到 main。')
