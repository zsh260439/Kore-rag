/**
 * 转义的唯一实现（逐字移植自基准 common/text/escape.ts）。
 * 负责：把用户输入塞进正则或 SQL LIKE 之前必须转义。
 */

/** 正则元字符转义：让用户输入当字面量匹配。 */
export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** SQL LIKE 通配符转义：`%` `_` `\` 一律转义，配合 `ESCAPE '\'` 使用。 */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&')
}
