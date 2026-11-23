/**
 * T-11 基线探针：在真实浏览器里量 Demo 最终层叠 computed style，输出 JSON。
 * 口径：PRD §7.1 / 05 §3.1 —— 以 Demo 最终 CSS 层叠后的 computed style 为准，不读第一组规则。
 * 用法：node tests/e2e/probe-demo-computed.mjs <demo.html> <out.json>
 *
 * 只读取 Demo，不改动任何 Demo 文件；输出落到本分区自己的证据目录。
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [source, out] = process.argv.slice(2)
if (!source || !out) {
  console.error('用法：node tests/e2e/probe-demo-computed.mjs <demo.html> <out.json>')
  process.exit(1)
}

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'

const SELECTORS = [
  '.composer',
  '.cbar',
  '.cl',
  '.toolb',
  '#btnThink',
  '#btnWeb',
  '#btnRewrite',
  '#sendBtn',
  '#toasts .toast',
  '.jump'
]

const PROPS = [
  'display',
  'position',
  'width',
  'height',
  'padding',
  'margin',
  'gap',
  'fontSize',
  'fontWeight',
  'lineHeight',
  'color',
  'backgroundColor',
  'borderRadius',
  'border',
  'boxShadow',
  'opacity',
  'cursor',
  'pointerEvents'
]

const VAR_NAMES = [
  'bg', 'panel', 'side', 'line', 'line2', 'line3',
  't1', 't2', 't3', 't4', 'accent', 'accent-2', 'soft', 'soft2',
  'r1', 'r2', 'r3', 'r4', 'sh1', 'sh2', 'sh3', 'bg-sunk', 'ink'
]

const probe = `<script>
setTimeout(() => {
  if (typeof toast === 'function') toast('基线探针提示')
  const rows = ${JSON.stringify(SELECTORS)}.map((sel) => {
    const el = document.querySelector(sel)
    if (!el) return { sel, missing: true }
    const cs = getComputedStyle(el)
    const rect = el.getBoundingClientRect()
    const props = {}
    for (const name of ${JSON.stringify(PROPS)}) props[name] = cs[name]
    return { sel, rect: { w: Math.round(rect.width * 100) / 100, h: Math.round(rect.height * 100) / 100 }, props }
  })
  const root = getComputedStyle(document.documentElement)
  const vars = {}
  for (const name of ${JSON.stringify(VAR_NAMES)}) vars[name] = root.getPropertyValue('--' + name).trim() || null
  const preVars = document.createElement('pre')
  preVars.id = 'probe-vars'
  preVars.textContent = JSON.stringify(vars, null, 1)
  document.body.appendChild(preVars)
  const pre = document.createElement('pre')
  pre.id = 'probe-out'
  pre.textContent = JSON.stringify(rows, null, 1)
  document.body.appendChild(pre)
}, 9000)
</script>`

const html = readFileSync(source, 'utf8').replace('</body>', `${probe}\n</body>`)
const temp = join(tmpdir(), 'kore-modeswitch-probe.html')
writeFileSync(temp, html, 'utf8')

const dumped = execFileSync(
  EDGE,
  ['--headless=new', '--disable-gpu', '--window-size=1440,900', '--virtual-time-budget=14000', '--dump-dom', `file:///${temp.replace(/\\/g, '/')}`],
  { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
)

const match = dumped.match(/<pre id="probe-out">([\s\S]*?)<\/pre>/)
if (!match) {
  console.error('没有拿到探针输出')
  process.exit(1)
}
const varsMatch = dumped.match(/<pre id="probe-vars">([\s\S]*?)<\/pre>/)
const vars = varsMatch ? JSON.parse(varsMatch[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')) : {}
const rows = JSON.parse(match[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'))

writeFileSync(out, `${JSON.stringify({ vars, rows }, null, 2)}\n`, 'utf8')
console.log('vars', Object.entries(vars).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join(' '))
console.log(rows.map((row) => `${row.sel} ${row.missing ? 'MISSING' : `${row.rect.w}x${row.rect.h}`}`).join('\n'))
