/** 复制前去除 [[n]] 引用角标，保留正文；不误删单个方括号或普通数字。 */
export function stripCitationMarkers(text: string): string {
  return text.replace(/\[\[\d+\]\]/g, '')
}

/** 真实剪贴板写入：优先异步 API，降级到隐藏 textarea + execCommand。 */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // 降级到 execCommand
    }
  }

  const area = document.createElement('textarea')
  area.value = text
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  let ok = false
  try {
    ok = document.execCommand('copy')
  } catch {
    ok = false
  }
  area.remove()
  return ok
}