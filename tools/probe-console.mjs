/**
 * 实测 koreai-app.html 四个控制台视图（kb / trace / set / eval）的结构与 computed style。
 * 用法：node tools/probe-console.mjs <demo.html> <out.json>
 * 输出：{ vars, captures: [{ name, outline, rows: [{ sig, sel, rect, props }] }] }
 * 每个 capture 内按 tag+class 签名去重，只保留首个实例；svg 内部不展开。
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [source, out] = process.argv.slice(2)
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'

const probe = `<script>
(() => {
  const PROPS = ['display','position','gridTemplateColumns','gridTemplateRows','flexDirection','alignItems','justifyContent','flexWrap','gap','width','height','minHeight','maxWidth','padding','margin','fontSize','fontWeight','fontFamily','lineHeight','letterSpacing','color','backgroundColor','borderRadius','border','borderTop','borderBottom','borderRight','boxShadow','overflowY','whiteSpace','textTransform','opacity'];
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const sig = el => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).join('.') : '');
  function outline(el, depth, maxDepth) {
    if (depth > maxDepth) return null;
    const kids = Array.from(el.children).filter(c => c.tagName !== 'SVG' && c.tagName !== 'svg' && !c.hidden);
    return { s: sig(el), kids: kids.slice(0, 12).map(c => outline(c, depth + 1, maxDepth)).filter(Boolean) };
  }
  function capture(name, rootSel) {
    const root = document.querySelector(rootSel);
    if (!root) return { name, missing: true };
    const seen = new Set(); const rows = [];
    const walk = el => {
      if (rows.length >= 300) return;
      const key = el.tagName.toLowerCase() + '|' + (typeof el.className === 'string' ? el.className : '');
      if (!seen.has(key) && el.getClientRects().length) {
        seen.add(key);
        const cs = getComputedStyle(el); const rect = el.getBoundingClientRect();
        const props = {}; for (const p of PROPS) props[p] = cs[p];
        rows.push({ sig: sig(el), rect: { w: Math.round(rect.width), h: Math.round(rect.height) }, props });
      }
      for (const c of el.children) if (c.tagName.toLowerCase() !== 'svg') walk(c);
    };
    walk(root);
    return { name, outline: outline(root, 0, 5), rows };
  }
  const click = sel => { const el = document.querySelector(sel); if (el) el.click(); return !!el };
  async function main() {
    const captures = [];
    await sleep(1500);
    click('.rbtn[data-go="kb"]'); await sleep(500);
    captures.push(capture('kb-list', '#view-kb #kbListPage'));
    click('#kbGrid > *'); await sleep(500);
    captures.push(capture('kb-docs', '#view-kb #kbDocsPage'));
    click('#btnKbBack'); await sleep(300);
    click('.rbtn[data-go="trace"]'); await sleep(500);
    captures.push(capture('trace', '#view-trace'));
    click('#runList > *'); await sleep(400);
    captures.push(capture('trace-detail', '#view-trace .rd'));
    click('#btnSet'); await sleep(500);
    captures.push(capture('settings', '#view-set'));
    click('.rbtn[data-go="eval"]'); await sleep(700);
    captures.push(capture('eval-shell', '#kc-root .app'));
    captures.push(capture('eval-dash', '#kc-root #content'));
    for (const page of ['tasks','config','dataset']) {
      click('#kc-root [data-page="' + page + '"]'); await sleep(500);
      captures.push(capture('eval-' + page, '#kc-root #content'));
    }
    const extra = document.querySelector('#kc-root [data-page="settings"]');
    if (extra) { extra.click(); await sleep(400); captures.push(capture('eval-settings', '#kc-root #content')); }
    const root = getComputedStyle(document.documentElement);
    const varNames = ['bg','panel','side','raise','line','line2','line3','t1','t2','t3','t4','bg-hover','accent','accent-2','soft','soft2','ok','warn','err','r1','r2','r3','r4','sh1','sh2','sh3','sans','mono','bg-sunk','ink','paper','ok-bg','warn-bg','err-bg','accent-soft','ease-out'];
    const vars = {}; for (const n of varNames) vars[n] = root.getPropertyValue('--' + n).trim() || null;
    const pre = document.createElement('pre'); pre.id = 'probe-out';
    pre.textContent = JSON.stringify({ vars, captures });
    document.body.appendChild(pre);
  }
  main();
})();
</script>`

const html = readFileSync(source, 'utf8').replace('</body>', `${probe}\n</body>`)
const temp = join(tmpdir(), 'kore-console-probe.html')
writeFileSync(temp, html, 'utf8')

const dumped = execFileSync(
  EDGE,
  ['--headless=new', '--disable-gpu', '--window-size=1440,900', '--virtual-time-budget=30000', '--dump-dom', `file:///${temp.replace(/\\/g, '/')}`],
  { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 }
)
const match = dumped.match(/<pre id="probe-out">([\s\S]*?)<\/pre>/)
if (!match) { console.error('没有拿到探针输出'); process.exit(1) }
const data = JSON.parse(match[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'))
writeFileSync(out, `${JSON.stringify(data, null, 1)}\n`, 'utf8')
console.log(data.captures.map(c => `${c.name} ${c.missing ? 'MISSING' : c.rows.length + ' rows'}`).join('\n'))