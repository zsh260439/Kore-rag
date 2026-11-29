import { writeFileSync } from 'node:fs'

const table = (spec) => {
  const lines = []
  if (spec.caption) lines.push(`**${spec.caption}**`, '')
  lines.push(`| ${spec.head.join(' | ')} |`)
  lines.push(`| ${spec.head.map(() => '---').join(' | ')} |`)
  for (const row of spec.rows) lines.push(`| ${row.join(' | ')} |`)
  lines.push('')
  return lines.join('\n')
}

function mdApi(doc) {
  const out = []
  out.push(`# ${doc.title}`, '', `> ${doc.org} · 开放平台文档中心 · 版本 v2.4`, '')
  out.push('## 文档信息', '')
  out.push('| 项目 | 内容 |', '| --- | --- |', `| 文档编号 | ${doc.id} |`, '| 适用 API 版本 | v2 |', '| 最后更新 | 2026-11-22 |', '| 维护团队 | 开放平台架构组 |', '')
  for (const [title, body] of doc.sections) {
    out.push(title, '', body, '')
  }
  out.push('## 5 请求示例', '', '```http', 'POST /api/v2/orders/query HTTP/1.1', 'Host: api.example.com', 'Authorization: Bearer <access_token>', 'X-Timestamp: 1763884800', 'X-Sign: 9f2c...', 'Content-Type: application/json', '', '{"page":1,"size":50,"status":"PAID"}', '```', '')
  out.push('## 6 响应示例', '', '```json', '{', '  "code": "OK",', '  "data": {', '    "total": 128,', '    "items": []', '  },', '  "requestId": "req_7f3a"', '}', '```', '')
  const errorTable = doc.tables.find((t) => t.caption.includes('错误码')) || doc.tables[0]
  const signTable = doc.tables.find((t) => t.caption.includes('签名')) || doc.tables[1]
  out.push('## 7 错误码', '', table(errorTable))
  out.push('## 8 签名参数', '', table(signTable))
  out.push('## 9 变更记录', '', '| 版本 | 日期 | 变更 |', '| --- | --- | --- |', '| v2.4 | 2026-11-22 | 新增批量查询限流说明 |', '| v2.3 | 2026-09-10 | 签名算法升级为 HMAC-SHA256 |', '| v2.2 | 2026-06-01 | 增加错误码 429 |', '')
  return out.join('\n')
}

function mdRunbook(doc) {
  const out = []
  out.push(`# ${doc.title}`, '', `**Runbook ID:** ${doc.id}-RB　**Owner:** ${doc.org}　**Severity:** P1/P2`, '')
  out.push('> 本 runbook 用于值班人员按步骤处置，禁止跳步。每一步都需在值班记录中打勾。', '')
  for (const [title, body] of doc.sections) {
    out.push(`## ${title}`, '', body, '')
  }
  out.push('## 5 处置步骤', '', '1. 确认告警来源与影响范围，记录开始时间。', '2. 检查当前版本与回滚镜像是否可用。', '3. 若错误率持续 5 分钟超过 5%，执行回滚。', '4. 回滚后观察 10 分钟，确认 P95 与错误率恢复。', '5. 在事件群同步结论，并创建复盘单。', '')
  out.push('## 6 回滚命令', '', '```bash', '# 1) 确认当前 digest', 'docker inspect --format="{{index .RepoDigests 0}}" registry.local/app:current', '', '# 2) 切换上一版本', 'kubectl set image deploy/app app=registry.local/app@sha256:<previous>', '', '# 3) 观察滚动状态', 'kubectl rollout status deploy/app --timeout=180s', '```', '')
  for (const spec of doc.tables) out.push(table(spec), '')
  out.push('## 9 升级路径', '', '- 一级：值班工程师 → 二级：平台负责人（10 分钟未恢复）', '- 二级：平台负责人 → 三级：技术总监（30 分钟未恢复）', '- 涉及资损：同步通知财务与法务', '')
  return out.join('\n')
}

function mdSpec(doc) {
  const out = []
  out.push(`# ${doc.title}`, '', `**Spec:** ${doc.id}　**Status:** Approved　**Version:** 1.6　**Date:** 2026-11-24`, '')
  out.push('## 0 术语', '', '| 术语 | 定义 |', '| --- | --- |', '| 热数据 | 最近 30 天、需毫秒级查询的数据 |', '| 冷数据 | 超过保留期、仅用于审计的数据 |', '| 降采样 | 以更低频率聚合原始点 |', '')
  for (const [title, body] of doc.sections) {
    out.push(title, '', body, '')
  }
  out.push('## 5 需求条目', '', '| 编号 | 需求 | 优先级 | 验收 |', '| --- | --- | --- | --- |', '| R-01 | 原始数据保留 30 天 | P0 | 查询 31 天前数据返回空 |', '| R-02 | 降采样任务幂等 | P0 | 重复执行不产生重复点 |', '| R-03 | 清理任务可观测 | P1 | 每次清理有行数与耗时 |', '| R-04 | 冷热分层可配置 | P1 | 修改配置后新数据生效 |', '')
  out.push('## 6 配置示例', '', '```yaml', 'retention:', '  raw: 30d', '  minute: 1y', '  hour: forever', 'downsample:', '  raw_to_minute: avg', '  minute_to_hour: max', '```', '')
  for (const spec of doc.tables) out.push(table(spec), '')
  out.push('## 9 未决问题', '', '- 冷存储的查询延迟是否可接受，待压测。', '- 跨区域复制是否纳入本期，待评审。', '')
  return out.join('\n')
}

function mdCode(doc) {
  const out = []
  out.push(`# ${doc.title}`, '', `> ${doc.org} · 内部技术文档 · ${doc.id}`, '')
  for (const [title, body] of doc.sections) {
    out.push(title, '', body, '')
  }
  out.push('## 5 完整实现', '', '```python', 'from dataclasses import dataclass', 'from typing import Sequence', '', '@dataclass(frozen=True)', 'class BatchConfig:', '    max_batch_size: int = 32', '    max_wait_ms: int = 10', '    pad_to_multiple: int = 8', '', 'def plan_batches(lengths: Sequence[int], cfg: BatchConfig) -> list[list[int]]:', '    batches: list[list[int]] = []', '    current: list[int] = []', '    for index, length in enumerate(lengths):', '        if len(current) >= cfg.max_batch_size:', '            batches.append(current)', '            current = []', '        current.append(index)', '    if current:', '        batches.append(current)', '    return batches', '', 'def pad_length(length: int, multiple: int) -> int:', '    return ((length + multiple - 1) // multiple) * multiple', '```', '')
  out.push('## 6 训练与推理配置', '', '```yaml', 'runtime:', '  device: cuda', '  precision: bf16', '  max_batch_size: 32', '  max_wait_ms: 10', '  pad_to_multiple: 8', 'monitoring:', '  batch_fill_rate_warn: 0.6', '  queue_wait_p95_warn_ms: 50', '```', '')
  if (doc.latex) {
    out.push('## 7 损失函数定义', '', ...doc.latex, '', '其中 $\\mathcal{L}_{ListNet}$ 为列表级交叉熵，$\\mathcal{L}_{hinge}$ 为成对合页损失。', '')
  }
  for (const spec of doc.tables) out.push(table(spec), '')
  out.push('## 9 性能记录', '', '| 并发 | 平均批大小 | P95 排队(ms) | 吞吐(样本/s) |', '| --- | --- | --- | --- |', '| 8 | 12 | 18 | 214 |', '| 32 | 27 | 34 | 486 |', '| 64 | 31 | 52 | 512 |', '')
  return out.join('\n')
}

function txtLog(doc) {
  const lines = []
  lines.push('='.repeat(64))
  lines.push(doc.title)
  lines.push(doc.org)
  lines.push('='.repeat(64))
  lines.push('')
  const stamps = ['2026-11-08 02:14:07', '2026-11-08 09:32:41', '2026-11-08 14:05:18', '2026-11-09 08:20:55']
  doc.sections.forEach(([title, body], index) => {
    lines.push(`[${stamps[index]}] ${title}`)
    lines.push(body)
    lines.push('')
  })
  lines.push('--- 附表 1 ---')
  const t1 = doc.tables[0]
  lines.push(t1.head.join('\t'))
  t1.rows.forEach((r) => lines.push(r.join('\t')))
  lines.push('')
  lines.push('--- 附表 2 ---')
  const t2 = doc.tables[1]
  lines.push(t2.head.join('\t'))
  t2.rows.forEach((r) => lines.push(r.join('\t')))
  lines.push('')
  lines.push('记录人：值班员 07　　复核：班长　　归档：2026-11-10')
  return lines.join('\n')
}

function htmlPortal(doc) {
  const t1 = doc.tables[0]
  const t2 = doc.tables[1]
  const trs = (spec) => spec.rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${doc.title}</title>
<style>
:root{--brand:#0f4c5c;--line:#dbe3e3;--bg:#f6f8f7}
*{box-sizing:border-box}
body{margin:0;font-family:"Microsoft YaHei",sans-serif;background:var(--bg);color:#20302f}
header{background:var(--brand);color:#fff;padding:18px 28px}
header h1{margin:0;font-size:20px}
nav{display:flex;gap:18px;background:#fff;border-bottom:1px solid var(--line);padding:10px 28px;font-size:13px}
nav a{color:#31555a;text-decoration:none}
main{max-width:960px;margin:0 auto;padding:24px 28px}
.notice{background:#fff;border:1px solid var(--line);border-left:4px solid var(--brand);padding:14px 16px;margin-bottom:18px}
section{background:#fff;border:1px solid var(--line);padding:16px 18px;margin-bottom:16px}
h2{font-size:15px;color:var(--brand);margin:0 0 8px}
table{width:100%;border-collapse:collapse;font-size:12.5px;margin:10px 0}
th,td{border:1px solid var(--line);padding:7px 8px;text-align:left}
th{background:#eef3f2}
footer{max-width:960px;margin:0 auto;padding:0 28px 28px;font-size:12px;color:#6b7b7a}
</style>
</head>
<body>
<header><h1>${doc.title}</h1><div style="font-size:12px;opacity:.85">${doc.org} · 信息网络中心公告</div></header>
<nav><a href="#notice">公告</a><a href="#policy">限速策略</a><a href="#appeal">申诉流程</a><a href="#contact">联系方式</a></nav>
<main>
<div class="notice" id="notice">
<strong>生效时间：2026-12-01</strong>
<p>${doc.sections[1][1]}</p>
</div>
${doc.sections.map(([title, body]) => `<section><h2>${title}</h2><p>${body}</p></section>`).join('\n')}
<section id="policy"><h2>${t1.caption}</h2><table><thead><tr>${t1.head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${trs(t1)}</tbody></table></section>
<section id="appeal"><h2>${t2.caption}</h2><table><thead><tr>${t2.head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${trs(t2)}</tbody></table></section>
</main>
<footer id="contact">咨询电话：0571-8800-1234　服务台：图书馆 1 楼　本公告解释权归信息网络中心所有。</footer>
</body>
</html>`
}

function htmlArticle(doc) {
  const t1 = doc.tables[0]
  const t2 = doc.tables[1]
  const trs = (spec) => spec.rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>${doc.title}</title>
<style>
body{margin:0;background:#fbfaf7;font-family:Georgia,"Microsoft YaHei",serif;color:#2a2a28}
.masthead{border-bottom:3px double #2a2a28;padding:22px 0 10px;text-align:center}
.masthead .kicker{font-size:11px;letter-spacing:.32em;color:#8a6d3b}
.masthead h1{font-size:30px;margin:8px 0 4px}
.masthead .sub{font-size:12px;color:#6d6a63}
.wrap{max-width:760px;margin:0 auto;padding:0 24px 40px}
.byline{display:flex;justify-content:space-between;font-size:11.5px;color:#77736b;border-bottom:1px solid #ddd8cc;padding:10px 0;margin-bottom:20px}
.lede{font-size:15px;line-height:1.85;border-left:3px solid #8a6d3b;padding-left:14px;color:#3b3a36}
h2{font-size:17px;margin:26px 0 8px;color:#2f4a44}
p{font-size:13.5px;line-height:1.95;text-align:justify}
table{width:100%;border-collapse:collapse;font-size:12.5px;margin:16px 0}
th,td{border:1px solid #ddd8cc;padding:8px 9px}
th{background:#f1ede3;font-weight:600}
.note{background:#f6f1e6;border:1px solid #e4dbc8;padding:12px 14px;font-size:12.5px}
footer{border-top:1px solid #ddd8cc;margin-top:28px;padding-top:12px;font-size:11.5px;color:#7a766d}
</style>
</head>
<body>
<div class="masthead"><div class="kicker">EXHIBITION GUIDE</div><h1>${doc.title}</h1><div class="sub">${doc.org} · 观众服务特刊 · 2026 年 11 月</div></div>
<div class="wrap">
<div class="byline"><span>记者 / 展会服务组</span><span>更新于 2026-11-05</span></div>
<p class="lede">${doc.sections[0][1]}</p>
${doc.sections.slice(1).map(([title, body]) => `<h2>${title}</h2><p>${body}</p>`).join('\n')}
<h2>${t1.caption}</h2>
<table><thead><tr>${t1.head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${trs(t1)}</tbody></table>
<h2>${t2.caption}</h2>
<table><thead><tr>${t2.head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${trs(t2)}</tbody></table>
<div class="note">提示：专业观众预登记通道于 11 月 4 日 18:00 关闭；现场购票仅支持电子支付。</div>
<footer>本文信息以组委会现场公告为准。咨询邮箱：visit@im-expo.example.cn</footer>
</div>
</body>
</html>`
}

export function renderText(doc, path) {
  const map = {
    'md-api': mdApi,
    'md-runbook': mdRunbook,
    'md-spec': mdSpec,
    'md-code': mdCode,
    'txt-log': txtLog,
    'html-portal': htmlPortal,
    'html-article': htmlArticle
  }
  const render = map[doc.archetype]
  if (!render) throw new Error(`unknown text archetype ${doc.archetype} for ${doc.id}`)
  writeFileSync(path, render(doc))
}
