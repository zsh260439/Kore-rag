/**
 * 在真实浏览器里量 Demo 的 computed style，输出 JSON。用于把 Tailwind 取值对齐 Demo，而不是靠肉眼。
 * 用法：node tools/probe-demo.mjs <demo.html> <out.json>
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [source, out] = process.argv.slice(2)
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const SELECTORS = [
  'body',
  '.app',
  '.side',
  '.sbrand',
  '.wmark',
  '.snav',
  '.rbtn',
  '.side-sec',
  '.side-h',
  '.ssearch',
  '.conv-list',
  '.cv',
  '.sfoot',
  '.sbtn',
  '.main',
  '.pagehead',
  '#crumbLeaf',
  '#crumbRoot',
  '.sdiv',
  '.side-h > span',
  '.wmark .wm-a',
  '.sbtn span',
  '.crumb',
  '.cb',
  '.iconbtn',
  '.view',
  '.thread',
  '.msg.u',
  '.msg.u .wrap',
  '.msg.u .turn',
  '.msg.u .bubble',
  '.msg.a',
  '.msg.a .body',
  '.msg.a .who',
  '.msg.a .acts',
  '.proc',
  '.proc-sum',
  '.step',
  '.st-h',
  '.st-in',
  '.wrap.welcome',
  '.welcome h1',
  '.lede',
  '.wstats',
  '.wstats .k',
  '.wstats .v',
  '.sugg',
  '.sugcat',
  '.sugg button',
  '.sugg .k',
  '.sugg .q',
  '.sugg .hint',
  '.cw',
  '.composer',
  '.cbar',
  '.toolb',
  '.grp',
  '.jump'
]
const PROPS = [
  'display',
  'gridTemplateColumns',
  'gridTemplateRows',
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
  'borderRight',
  'borderBottom',
  'boxShadow',
  'overflowY',
  'position'
]

const probe = `<script>
const sugg = ${process.env.SEED === '1'} ? document.querySelector('.sugg button') : null;
if (sugg) sugg.click();
setTimeout(() => {
  const rows = ${JSON.stringify(SELECTORS)}.map((sel) => {
    const el = document.querySelector(sel);
    if (!el) return { sel, missing: true };
    const cs = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    const props = {};
    for (const name of ${JSON.stringify(PROPS)}) props[name] = cs[name];
    return { sel, rect: { w: Math.round(rect.width * 100) / 100, h: Math.round(rect.height * 100) / 100 }, props };
  });
  const root = getComputedStyle(document.documentElement);
  const varNames = ['bg','panel','side','raise','line','line2','line3','t1','t2','t3','t4','bg-hover','accent','accent-2','soft','soft2','ok','warn','err','r1','r2','r3','r4','sh1','sh2','sh3','sans','mono','bg-sunk','ink','paper'];
  const vars = {};
  for (const name of varNames) vars[name] = root.getPropertyValue('--' + name).trim() || null;
  const preVars = document.createElement('pre');
  preVars.id = 'probe-vars';
  preVars.textContent = JSON.stringify(vars, null, 1);
  document.body.appendChild(preVars);
  const pre = document.createElement('pre');
  pre.id = 'probe-out';
  pre.textContent = JSON.stringify(rows, null, 1);
  document.body.appendChild(pre);
}, 9000);
</script>`

const html = readFileSync(source, 'utf8').replace('</body>', `${probe}\n</body>`)
const temp = join(tmpdir(), 'kore-demo-probe.html')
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
