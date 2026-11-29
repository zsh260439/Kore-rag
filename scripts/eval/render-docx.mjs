import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'

const require = createRequire(import.meta.url)
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell,
  WidthType, ShadingType, InsertedTextRun, DeletedTextRun, AlignmentType,
  Footer, Header, PageNumber, NumberFormat, BorderStyle, ImageRun, PageBreak
} = require('../../.tmp-eval-docs/node_modules/docx')

const FONT = 'SimHei'
const HEAD = '1F4A50'

function run(text, opts = {}) {
  return new TextRun({ text, bold: opts.bold, size: opts.size ?? 19, font: FONT, color: opts.color })
}

function para(text, opts = {}) {
  return new Paragraph({
    children: [run(text, opts)],
    spacing: { before: opts.before ?? 40, after: opts.after ?? 40, line: opts.line ?? 300 },
    alignment: opts.align,
    indent: opts.indent,
    heading: opts.heading
  })
}

function cell(text, opts = {}) {
  return new TableCell({
    children: opts.children || [para(text, { size: opts.size ?? 16, bold: opts.bold, align: opts.align })],
    columnSpan: opts.columnSpan,
    rowSpan: opts.rowSpan,
    shading: opts.fill ? { type: ShadingType.CLEAR, fill: opts.fill } : undefined,
    width: opts.width ? { size: opts.width, type: WidthType.PERCENTAGE } : undefined,
    margins: { top: 60, bottom: 60, left: 80, right: 80 }
  })
}

function table(spec, opts = {}) {
  const rows = []
  if (spec.headGroups) {
    const groups = []
    spec.headGroups.forEach((g, i) => {
      const last = groups[groups.length - 1]
      if (last && last.label === g) last.span += 1
      else groups.push({ label: g, span: 1 })
    })
    rows.push(new TableRow({ tableHeader: true, children: groups.map((g) => cell(g.label, { bold: true, fill: 'DCE7E7', columnSpan: g.span, align: AlignmentType.CENTER })) }))
  }
  rows.push(new TableRow({
    tableHeader: true,
    children: spec.head.map((h) => cell(h, { bold: true, fill: 'DCE7E7', align: AlignmentType.CENTER }))
  }))
  spec.rows.forEach((row, index) => {
    rows.push(new TableRow({ children: row.map((c) => cell(c, { fill: opts.zebra && index % 2 === 1 ? 'F5F8F7' : undefined })) }))
  })
  return [
    para(spec.caption, { size: 16, color: '444444', before: 160, after: 60 }),
    new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } })
  ]
}

function nestedTable() {
  const inner = new Table({
    rows: [
      new TableRow({ children: [cell('质量 40%', { size: 14 }), cell('交付 30%', { size: 14 })] }),
      new TableRow({ children: [cell('成本 20%', { size: 14 }), cell('服务 10%', { size: 14 })] })
    ],
    width: { size: 100, type: WidthType.PERCENTAGE }
  })
  return [
    para('附表 A 权重嵌套明细', { size: 16, color: '444444', before: 160, after: 60 }),
    new Table({
      rows: [
        new TableRow({
          tableHeader: true,
          children: [cell('维度', { bold: true, fill: 'DCE7E7' }), cell('明细', { bold: true, fill: 'DCE7E7', columnSpan: 2 })]
        }),
        new TableRow({
          children: [
            cell('评分权重', { rowSpan: 2 }),
            cell('一级', { bold: true }),
            cell('', { children: [inner] })
          ]
        }),
        new TableRow({ children: [cell('二级'), cell('按供应商等级浮动 ±5%')] })
      ],
      width: { size: 100, type: WidthType.PERCENTAGE }
    })
  ]
}

function revisionParagraphs(doc) {
  if (!doc.revisions?.length) return []
  const [deleted, inserted] = doc.revisions[0]
  return [
    para('修订说明（Word 修订痕迹保留）', { size: 16, color: '8A3B12', before: 160, after: 60 }),
    new Paragraph({
      children: [
        new DeletedTextRun({ text: deleted, id: 1, author: '法务部', date: new Date('2026-10-08T09:00:00Z') }),
        new InsertedTextRun({ text: inserted, id: 2, author: '投委会', date: new Date('2026-10-09T14:30:00Z') })
      ],
      spacing: { before: 40, after: 40 }
    })
  ]
}

export async function renderDocx(doc, path) {
  const children = [
    new Paragraph({
      children: [run(doc.title, { bold: true, size: 34, color: HEAD })],
      spacing: { after: 120 }
    }),
    para(`${doc.org}　|　文件编号 ${doc.id}　|　版本 V1.3`, { size: 15, color: '666666' }),
    para('', { size: 8 })
  ]

  if (doc.archetype === 'docx-standard') {
    children.push(para('1 目的与适用范围', { bold: true, size: 22, color: HEAD, heading: HeadingLevel.HEADING_2 }))
    children.push(para(doc.sections[0][1]))
    for (const [title, body] of doc.sections.slice(1)) {
      children.push(para(title, { bold: true, size: 20, color: HEAD, heading: HeadingLevel.HEADING_3, before: 120 }))
      children.push(para(body))
    }
  } else {
    for (const [title, body] of doc.sections) {
      children.push(para(title, { bold: true, size: 20, color: HEAD, heading: HeadingLevel.HEADING_3, before: 120 }))
      children.push(para(body))
    }
  }

  if (doc.archetype === 'docx-revision') children.push(...revisionParagraphs(doc))

  if ((doc.tables || []).length) children.push(new Paragraph({ children: [new PageBreak()] }))
  children.push(para('附表：关键指标与执行记录', { bold: true, size: 22, color: HEAD, before: 0 }))
  for (const spec of doc.tables || []) children.push(...table(spec, { zebra: true }))

  if (doc.archetype === 'docx-nested') {
    children.push(new Paragraph({ children: [new PageBreak()] }))
    children.push(...nestedTable())
  }

  if (doc.archetype === 'docx-embedded') {
    children.push(para('附件：联调里程碑示意图', { size: 16, color: '444444', before: 160, after: 60 }))
    children.push(para('（本节嵌入 OLE 对象“联调计划.mpp”，正文仅保留对象占位与说明；解析器应识别为内嵌对象而非普通段落。）', { size: 15, color: '555555' }))
  }

  if ((doc.appendix || []).length) children.push(new Paragraph({ children: [new PageBreak()] }))
  for (const [title, body] of doc.appendix || []) {
    children.push(para(title, { bold: true, size: 20, color: HEAD, before: 160 }))
    children.push(para(body))
  }

  children.push(para('', { size: 8 }))
  children.push(para('编制：技术部　　审核：质量部　　批准：管理者代表', { size: 15, color: '555555' }))
  children.push(para('本文件为受控文件，未经批准不得复制或外传。', { size: 14, color: '888888' }))

  const document = new Document({
    creator: doc.org,
    title: doc.title,
    description: `${doc.id} frozen eval corpus`,
    styles: {
      default: {
        document: { run: { font: FONT, size: 19 } }
      }
    },
    sections: [{
      headers: {
        default: new Header({ children: [para(`${doc.title}　|　${doc.id}`, { size: 13, color: '888888' })] })
      },
      footers: {
        default: new Footer({ children: [new Paragraph({ children: [new TextRun({ children: ['第 ', PageNumber.CURRENT, ' 页 / 共 ', PageNumber.TOTAL_PAGES, ' 页'], size: 13, font: FONT, color: '888888' })], alignment: AlignmentType.RIGHT })] })
      },
      children
    }]
  })
  writeFileSync(path, await Packer.toBuffer(document))
}
