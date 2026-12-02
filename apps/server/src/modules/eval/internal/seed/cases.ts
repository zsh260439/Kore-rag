/**
 * 负责：cases 汇总——按 sortOrder 合并 fact / multi / refusal，保持原数组顺序。
 * 不负责：具体 case 数据与写入数据库。
 * 被谁调用：eval-seed 汇总导出，eval-seed-writer 消费。
 */
import type { SeedCase } from './types.js'
import { SEED_FACT_CASES } from './cases.fact.js'
import { SEED_MULTI_CASES } from './cases.multi.js'
import { SEED_REFUSAL_CASES } from './cases.refusal.js'

export const SEED_CASES: SeedCase[] = [
  ...SEED_FACT_CASES,
  ...SEED_MULTI_CASES,
  ...SEED_REFUSAL_CASES
].sort((left, right) => left.sortOrder - right.sortOrder)
