/** 单行规范化：供 SQL 查询、Run JSON 与改写回退共用，避免三份实现漂移。 */
export function normalizeQueryText(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

/** 有改写用改写，否则原文；rewritten 为 null 表示未产生改写。 */
export function effectiveQuery(query: string, rewritten: string | null): string {
  return rewritten ?? query
}
