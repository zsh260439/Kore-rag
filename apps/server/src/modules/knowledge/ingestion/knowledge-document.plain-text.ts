/**
 * 负责：纯文本层的两个通用启发式——按空行切段、判断一段是不是标题。
 * 不负责：markdown 语法、docx 结构、任何带格式信息的判断。
 * 被谁调用：knowledge-document.text / pdf / pdf-ocr。
 */

// ===== 1. 切段 =====

/** 按空行切段：去掉首尾空白、丢弃空段。txt / pdf 页面 / OCR 文本共用。 */
export function splitParagraphs(content: string): string[] {
  return content
    .split(/\n\s*\n/)
    .map((item) => item.trim())
    .filter(Boolean)
}

// ===== 2. 标题启发式 =====

/**
 * 单行、短、并且命中「编号标题 / 中文第 X 章 / 大写英文短语」之一，才当标题。
 * 这是纯文本与 OCR 没有样式信息时唯一的结构线索。
 */
export function resolvePlainTextTitle(paragraph: string): string | null {
  const lines = paragraph
    .split('\n')
    .map((item) => item.trim())
    .filter(Boolean)

  if (lines.length !== 1) {
    return null
  }

  const line = lines[0]
  if (line.length > 40) {
    return null
  }

  if (/^[一二三四五六七八九十\d]+[、.\-:：)]/.test(line) || /^第.{1,12}[章节部分]/.test(line)) {
    return line
  }

  if (!/[。！？?!]/.test(line) && /^[A-Z][A-Za-z0-9\s\-_:]+$/.test(line)) {
    return line
  }

  return null
}
