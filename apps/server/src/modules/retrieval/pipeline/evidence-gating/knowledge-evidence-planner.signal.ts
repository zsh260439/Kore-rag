/**
 * 负责：唯一的「字段标签附近是否真的跟着具体值」判定原语——把别名定位、取邻近片段、跑值正则收成一处。
 * 不负责：别名从哪来（词表在 .terms）、哪个槽位该用哪个值正则。
 * 被谁调用：.matching（字段槽位 / 值型术语命中）。
 */

import { lowerSingleLine } from '../internal/text.js'

// ===== 1. 判定窗口 =====

/** 值只在标签后面这么长的窗口内算数，避免把下一段的数字当成本字段的值。 */
const VALUE_SIGNAL_WINDOW = 160

// ===== 2. 值信号判定 =====

/**
 * 别名命中且其后 VALUE_SIGNAL_WINDOW 字符内出现 valuePattern，才算拿到证据。
 * 返回 true 不代表别名本身重要，只代表「标签 + 值」这一对成立。
 *
 * 必须扫描别名的每一次出现：同一份文档里「预警等级」常在概述段先出现一次（后面跟的是
 * 一句描述），真正的取值在后面某一节。只看首次出现会让这类文档永久判成缺值。
 */
export function hasValuePatternNearAlias(
  text: string,
  aliases: readonly string[],
  valuePattern: RegExp
): boolean {
  for (const alias of aliases) {
    const normalizedAlias = lowerSingleLine(alias)
    let index = text.indexOf(normalizedAlias)

    while (index >= 0) {
      const nearbyText = text.slice(index + normalizedAlias.length, index + VALUE_SIGNAL_WINDOW)
      if (valuePattern.test(nearbyText)) {
        return true
      }
      index = text.indexOf(normalizedAlias, index + normalizedAlias.length)
    }
  }

  return false
}
