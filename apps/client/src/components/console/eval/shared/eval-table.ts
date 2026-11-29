/** 基准 #kc-root 表格规范（docs/evidence/baseline/eval.md 实测）：
 *  容器 r12 + line 边框；表头 36px、mono 10px、sunk 底；数据行 42px；单元格左右 11px。 */
export const TABLE_WRAP = 'overflow-x-auto rounded-r4 border border-line bg-panel'

export const TABLE = 'w-full border-collapse'

export const THEAD_ROW = 'eval-mono text-[10px] uppercase tracking-[0.06em] text-ink4'

export const TH = 'h-9 border-b border-line bg-sunk px-[11px] text-left font-medium'

export const TH_RIGHT = `${TH} text-right`

export const TD = 'h-[42px] border-b border-line px-[11px] text-[13.5px] text-ink2'

export const TD_RIGHT = `${TD} text-right tabular-nums`

/** 最后一行不画分隔线（基准 .tbl tr:last-child td{border-bottom:0}）。 */
export const TD_LAST = 'last:border-b-0'

export const FOOT_ROW = 'flex items-center justify-between pt-[9px] text-[12.5px] text-ink4'
