import { createPdfKit, save, text, heading, table, watermark, stamp, callout, footerNote, footnotes, newPage, ensure, rgb } from './pdf-kit.mjs'

const BODY = 9.6

function metaTable(state, rows) {
  table(state, {
    caption: '',
    head: ['项目', '内容', '项目', '内容'],
    rows
  }, { fontSize: 8, colWeights: [1.1, 2.4, 1.1, 2.4], headerFill: rgb(0.93, 0.94, 0.95) })
}

function cover(state, doc, subtitle, meta) {
  const top = state.pageH - 120
  state.page.drawRectangle({ x: 0, y: top - 6, width: state.pageW, height: 6, color: state.accent })
  state.page.drawText('KORE-RAG 评测语料 · 真实业务文档', { x: state.margin, y: state.pageH - 78, size: 7.5, font: state.font, color: rgb(0.45, 0.45, 0.45) })
  state.y = top - 34
  text(state, doc.title, { size: 21, color: state.accent, leading: 1.3 })
  text(state, subtitle, { size: 9, color: rgb(0.35, 0.35, 0.35) })
  text(state, doc.org, { size: 9.5, color: rgb(0.25, 0.25, 0.25) })
  state.y -= 8
  metaTable(state, meta)
}

function sections(state, doc, { rule = true, size = 11.5 } = {}) {
  for (const [title, body] of doc.sections) {
    heading(state, title, { size, rule })
    text(state, body, { size: BODY })
  }
}

function allTables(state, doc, opts = {}) {
  for (const t of doc.tables || []) table(state, t, opts)
}

const HEADERS = [
  (doc) => `${doc.org} · 内部技术文件`,
  (doc) => `${doc.id} · 技术文档 · 第 1 版`,
  (doc) => `${doc.org}　文件受控号 ${doc.id}-CTRL`
]

export async function renderReport(doc, path) {
  const state = await createPdfKit({
    header: HEADERS[doc.headerStyle](doc),
    footer: `${doc.id} · 受控版本`,
    pageNumber: true,
    accent: rgb(...doc.palette.accent),
    rule: rgb(...doc.palette.rule)
  })
  if (doc.cover) {
    cover(state, doc, '技术报告 / 监测与分析', [
      ['文档编号', doc.id, '版本', 'V2.1'],
      ['编制单位', doc.org, '密级', '内部'],
      ['编制日期', '2026-11-18', '页数', '见页脚']
    ])
    newPage(state)
  } else {
    text(state, doc.title, { size: 18, color: state.accent, leading: 1.3 })
    text(state, `${doc.org}　|　${doc.id}　|　V2.1`, { size: 8.5, color: rgb(0.4, 0.4, 0.4) })
  }
  heading(state, '摘要', { size: 12, rule: true })
  callout(state, '结论摘要', doc.sections[1]?.[1] || doc.sections[0][1])
  sections(state, doc)
  allTables(state, doc, { fontSize: 7.8, zebra: true })
  for (const [title, body] of doc.appendix || []) {
    heading(state, title, { size: 11, rule: true })
    text(state, body, { size: 8.8 })
  }
  footnotes(state, doc.footnotes)
  footerNote(state, '本文件为受控技术资料，未经许可不得外传。')
  await save(state, path)
}

export async function renderForm(doc, path) {
  const state = await createPdfKit({
    header: `${doc.org}　表单编号 ${doc.id}-F01`,
    footer: '申请人留存联 / 受理联',
    pageNumber: true,
    accent: rgb(...doc.palette.accent),
    rule: rgb(...doc.palette.rule)
  })
  text(state, doc.title, { size: 17, color: rgb(0.08, 0.22, 0.26), leading: 1.3 })
  text(state, `适用范围：${doc.org}　|　表单版本：2026-03`, { size: 8, color: rgb(0.4, 0.4, 0.4) })
  state.y -= 6
  table(state, {
    caption: '',
    head: ['字段', '填写内容', '字段', '填写内容'],
    rows: [
      ['办理事项', '□ 预约　□ 变更　□ 取消', '受理编号', '（窗口填写）'],
      ['申请人', '', '联系电话', ''],
      ['证件号码', '', '办理日期', '　　年　　月　　日'],
      ['经办人', '', '复核人', '']
    ]
  }, { fontSize: 8, colWeights: [1.1, 2.2, 1.1, 2.2] })
  sections(state, doc, { size: 10.5 })
  allTables(state, doc, { fontSize: 7.8 })
  footnotes(state, doc.footnotes)
  state.y -= 6
  text(state, '申请人签字：＿＿＿＿＿＿＿＿　　　　受理人签字：＿＿＿＿＿＿＿＿', { size: 8.5 })
  text(state, '日期：＿＿＿＿年＿＿月＿＿日　　　　　（单位盖章）', { size: 8.5 })
  footerNote(state, '本表单一次填写有效，涂改无效；复印件需加盖受理章。')
  await save(state, path)
}

export async function renderDatasheet(doc, path) {
  const state = await createPdfKit({
    header: `${doc.title}　|　技术数据表`,
    footer: '规格参数以本表为准',
    pageNumber: true,
    accent: rgb(...doc.palette.accent),
    rule: rgb(...doc.palette.rule)
  })
  text(state, doc.title, { size: 16, color: rgb(0.05, 0.18, 0.22) })
  text(state, `Technical Datasheet · ${doc.org} · Rev.2026-11`, { size: 7.5, color: rgb(0.45, 0.45, 0.45) })
  state.y -= 4
  metaTable(state, [
    ['产品/系统', doc.title.slice(0, 12), '文件版本', 'Rev.3'],
    ['适用标准', 'GB/T 相关条款', '发布日期', '2026-11-20']
  ])
  sections(state, doc, { size: 10, rule: false })
  allTables(state, doc, { fontSize: 7.4, zebra: true, headerFill: rgb(0.88, 0.92, 0.93) })
  footnotes(state, doc.footnotes)
  footerNote(state, '注：表中数值为设计值，现场以实测为准；未标注单位均为国际单位制。')
  await save(state, path)
}

export async function renderSop(doc, path) {
  const state = await createPdfKit({
    header: `标准作业程序 SOP · ${doc.id}`,
    footer: '受控文件 · 打印后请核对版本',
    pageNumber: true,
    accent: rgb(...doc.palette.accent),
    rule: rgb(...doc.palette.rule)
  })
  text(state, doc.title, { size: 16, color: rgb(0.06, 0.22, 0.25) })
  text(state, `SOP 编号：${doc.id}-SOP　版本：A/2　生效日期：2026-12-01`, { size: 8, color: rgb(0.4, 0.4, 0.4) })
  state.y -= 6
  callout(state, '作业前确认', '确认人员资质、防护用品、作业许可与应急联络方式；任一项缺失不得开始作业。', { fill: rgb(0.93, 0.95, 0.9), accent: rgb(0.24, 0.4, 0.18) })
  doc.sections.forEach(([title, body], index) => {
    ensure(state, 60)
    const top = state.y
    state.page.drawRectangle({ x: state.margin, y: top - 18, width: 22, height: 18, color: state.accent })
    state.page.drawText(String(index + 1).padStart(2, '0'), { x: state.margin + 5, y: top - 13, size: 9, font: state.font, color: rgb(1, 1, 1) })
    state.page.drawText(title, { x: state.margin + 30, y: top - 13, size: 10.5, font: state.font, color: rgb(0.08, 0.28, 0.3) })
    state.y = top - 26
    text(state, body, { size: BODY })
    state.y -= 2
  })
  allTables(state, doc, { fontSize: 7.8 })
  footnotes(state, doc.footnotes)
  heading(state, '异常上报路径', { size: 10.5 })
  text(state, '发现异常 → 现场处置 → 班组长确认 → 值班主管 → 安全环保部（30 分钟内）。', { size: 8.8 })
  await save(state, path)
}

export async function renderAudit(doc, path) {
  const state = await createPdfKit({
    header: `${doc.org}　审核报告`,
    footer: '审核结论仅对本次抽样范围有效',
    pageNumber: true,
    accent: rgb(...doc.palette.accent),
    rule: rgb(...doc.palette.rule)
  })
  cover(state, doc, '专项审核 / 核查报告', [
    ['审核编号', `${doc.id}-AUD-07`, '审核类型', '专项'],
    ['审核范围', '现场 + 文件', '审核日期', '2026-11-21'],
    ['审核组长', '（签字）', '陪同人员', '（签字）']
  ])
  heading(state, '一、审核发现', { size: 11, rule: true })
  sections(state, doc, { size: 9.8 })
  allTables(state, doc, { fontSize: 7.6, zebra: true })
  footnotes(state, doc.footnotes)
  for (const [title, body] of doc.appendix || []) {
    heading(state, title, { size: 10.5, rule: true })
    text(state, body, { size: 8.6 })
  }
  state.y -= 8
  text(state, '审核结论：□ 通过　□ 有条件通过　□ 不通过', { size: 9 })
  text(state, '整改期限：＿＿＿＿年＿＿月＿＿日　　审核人：＿＿＿＿＿＿', { size: 9 })
  await save(state, path)
}

export async function renderAcademic(doc, path) {
  const state = await createPdfKit({
    header: `${doc.title}`,
    footer: '南岭大学学报（安全科学版）· 2026 年第 4 期',
    pageNumber: true,
    accent: rgb(...doc.palette.accent),
    rule: rgb(...doc.palette.rule)
  })
  text(state, doc.title, { size: 15, color: rgb(0.05, 0.05, 0.05), leading: 1.3 })
  text(state, `${doc.org}`, { size: 9, color: rgb(0.25, 0.25, 0.25) })
  text(state, '摘要：本文围绕实验室危险化学品领用与存量控制展开，基于现场核查与台账抽样，提出审批、存量与应急三类控制要点。', { size: 8.5 })
  text(state, '关键词：危险化学品；实验室安全；领用审批；存量控制', { size: 8.5, color: rgb(0.3, 0.3, 0.3) })
  state.page.drawLine({ start: { x: state.margin, y: state.y + 4 }, end: { x: state.pageW - state.margin, y: state.y + 4 }, thickness: 0.6, color: rgb(0.6, 0.6, 0.6) })
  state.y -= 6

  const gap = 18
  const colW = (state.pageW - state.margin * 2 - gap) / 2
  const left = state.margin
  const right = state.margin + colW + gap
  const colTop = state.y
  const colBottom = state.margin + 14
  const usableHeight = colTop - colBottom

  const blocks = []
  doc.sections.forEach(([title, body], index) => {
    blocks.push({ lines: require_lines(title, colW, 9.8), size: 9.8, color: rgb(0.08, 0.08, 0.08), after: 3 })
    blocks.push({ lines: require_lines(body, colW, 8.7), size: 8.7, color: rgb(0.16, 0.16, 0.16), after: 7 })
    if (index === 1) {
      blocks.push({ lines: require_lines('表 1 危化品分类存量（续表见后页）', colW, 7.8), size: 7.8, color: rgb(0.3, 0.3, 0.3), after: 3 })
      blocks.push({ lines: require_lines('剧毒：双签，按周用量；甲类：单签，5 升；乙类：单签，20 升。', colW, 7.8), size: 7.8, color: rgb(0.2, 0.2, 0.2), after: 8 })
    }
  })

  const heights = blocks.map((b) => b.lines.length * b.size * 1.6 + b.after)
  const total = heights.reduce((a, b) => a + b, 0)
  const half = total / 2
  let accumulated = 0
  let splitIndex = blocks.length
  for (let i = 0; i < heights.length; i++) {
    if (accumulated >= half) {
      splitIndex = i
      break
    }
    accumulated += heights[i]
  }

  const paint = (list, x, startY) => {
    let y = startY
    for (const block of list) {
      for (const line of block.lines) {
        state.page.drawText(line, { x, y, size: block.size, font: state.font, color: block.color })
        y -= block.size * 1.6
      }
      y -= block.after
    }
    return y
  }
  paint(blocks.slice(0, splitIndex), left, colTop)
  paint(blocks.slice(splitIndex), right, colTop)
  newPage(state)
  allTables(state, doc, { fontSize: 7.6, zebra: true })
  text(state, '参考文献：[1] 实验室安全管理规范（2025）；[2] 危险化学品目录（2024 版）。', { size: 7.5, color: rgb(0.35, 0.35, 0.35) })
  footnotes(state, doc.footnotes)
  await save(state, path)
}

function require_lines(value, width, size) {
  const maxChars = Math.max(1, Math.floor(width / (size * 1.02)))
  const lines = []
  let line = ''
  for (const ch of String(value).replace(/\s+/g, ' ').trim()) {
    if (line.length >= maxChars) {
      lines.push(line)
      line = ''
    }
    line += ch
  }
  if (line) lines.push(line)
  return lines
}

export async function renderNative(doc, path) {
  const map = {
    report: renderReport,
    form: renderForm,
    datasheet: renderDatasheet,
    sop: renderSop,
    audit: renderAudit,
    academic: renderAcademic
  }
  const render = map[doc.archetype]
  if (!render) throw new Error(`unknown archetype ${doc.archetype} for ${doc.id}`)
  await render(doc, path)
}
