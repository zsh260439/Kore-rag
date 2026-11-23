/**
 * 对话检索/生成来源：
 * - `real`：默认路径，真实 PG（schema kore）BM25 通道 + 抽取式生成器；
 * - `fixture`：显式回退，内存 fixture 语料 + fixture 生成器（model='fixture-llm'）。
 */
export type ChatSource = 'real' | 'fixture'
