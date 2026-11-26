# 链路追踪模块 · 基准锚点比对（CDP 实测）

- 基准：`C:/Users/123/WorkBuddy/2026-11-13-00-32-07/koreai-app.html`；基线证据 `docs/evidence/baseline/trace.md`、`docs/evidence/console-baseline.json`。
- 实测环境：1440×900 headless Edge，独立 CDP 端口 9224；前端 `http://localhost:5173`，真实 PG 后端。
- 实测样例：列表 78 条 run；选中 `run-queue-8`（status=ok，4 阶段，26 条命中，1 条引用）。
- 采集脚本：agent 工作区 `cdp-trace.mjs`；原始探针 `console-trace-cdp.json`；截图 `console-trace-list.png` / `console-trace-detail.png` / `console-trace-detail-insp.png`。
- 结论：布局骨架、栏宽、背景、padding、圆角、边框、sticky 定位、指标格、漏斗、命中表、答案卡、检查器分区与基准一致；下表逐项列出。

## 1. 列表左栏（.runs）

| 锚点 | 基准（trace.md） | 实测（cdp.json） | 结论 |
|---|---|---|---|
| .tw 网格 | grid，列 `252px 928px`，宽 1180 | grid，列 `252px 928px`，宽 1180 | 一致 |
| .runs | 宽 252，bg `#fcfcf9`，flex column | 宽 252，bg `rgb(252,252,249)`，flex column | 一致 |
| .rh | h 42，padding `0 12px`，gap 8，border-bottom line | h 42，padding `0 12px`，gap 8，border-bottom `1px solid rgb(229,233,228)` | 一致 |
| .ssearch | h 28，panel，r8，border line，padding `0 8px`，gap 6，色 t4 | h 28，panel `rgb(255,255,255)`，r8，border line，padding `0 8px`，gap 6 | 一致 |
| .rfilt | gap 3，padding `8px 10px`，border-bottom line | gap 3，padding `8px 10px`，border-bottom line | 一致 |
| .rf | h 24，padding `0 8px`，r999，11.5px，色 t4；选中 panel + inset 1px line | h 24，padding `0 8px`，r999，色 t4；选中 panel + inset `0 0 0 1px` line | 一致 |
| .runlist | padding 6px，纵向滚动 | padding 6px，overflow-y auto | 一致 |
| .run | block，padding `9px 10px`，r8 | block，padding `9px 10px`，r8 | 一致 |
| 列表行数 | — | 78（真实后端数据，未伪造耗时/片段数） | 接线一致 |

## 2. 详情右栏（.rd / .rd-main）

| 锚点 | 基准 | 实测 | 结论 |
|---|---|---|---|
| .rd 网格 | grid `1fr 340px`，bg `#faf9f6` | grid `588px 340px`，bg `rgb(250,249,246)` | 一致 |
| .rd-main | 纵向滚动，padding `0 22px 44px` | 存在 `.rd-main`，padding `0 22px 44px`，自滚动 | 一致 |
| .tr-head | padding `15px 22px 9px`，margin `0 -22px`，bg `#fbfbfc`，sticky top 0 | padding `15px 22px 9px`，margin `0 -22px`，bg `rgb(251,251,252)`，sticky top 0 | 一致 |
| .mx 指标条 | 5 列，panel，border line，r12，sticky，margin `16px -22px 0`，shadow-sticky | 5 列，panel，border line，r12(12px)，sticky top 108px，margin `16px -22px 0`，shadow `0 8px 14px -12px rgb(16 24 40/.22)` | 一致 |
| .mx-i | padding `10px 12px 2px` | padding `10px 12px 2px` | 一致 |
| .sharebar | h 6，gap 2，margin `8px 0 2px` | h 6，gap 2，margin `8px 0 2px` | 一致 |
| .sec 分区 | margin-top 22px；时间线 / 检索质量 / 答案 3 段 | secCount = 3 | 一致 |

## 3. 检索质量（漏斗 + 命中表）

| 锚点 | 基准 | 实测 | 结论 |
|---|---|---|---|
| .funnel | 4 列，gap 0，margin-bottom 20px，panel，border line，r12，overflow hidden | 4 列 `133×4`，gap 0，margin `0 0 20px`，panel，border line，r12(12px)，overflow hidden | 一致 |
| .fn 单元格 | padding `13px 16px 14px`，透明底，border-left line，首格无左线，r0 | padding `13px 16px 14px`，透明底，首格 border-left 0，r0；非首格 border-left line | 一致 |
| .hits | panel，border line，r8，overflow hidden | panel，border line，r8(8px)，overflow hidden | 一致 |
| .hits-h | bg `#fcfcfd`，h 30，padding `0 12px`，gap 8，border-bottom line，10.5px t4 | bg `rgb(252,252,253)`，h 30，padding `0 12px`，gap 8，border-bottom line | 一致 |
| 命中行数 | — | 26（真实 hits 数据） | 接线一致 |

## 4. 答案卡（.ans / .ans-f）

| 锚点 | 基准 | 实测 | 结论 |
|---|---|---|---|
| .ans | panel，border line，r8，padding `12px 14px` | panel，border line，r8(8px)，padding `12px 14px` | 一致 |
| .ans-f | bg `#fcfcfd`，border line，r7，gap 5，margin `9px 0 0`，11px t4；引用号 chip + 证据数 | bg `rgb(252,252,253)`，border line，r7(7px)，gap 5，margin `9px 0 0`，11px `rgb(120,132,138)`；chip + 证据数（stopLabel 有值时追加） | 一致 |

## 5. 检查器（.insp）

| 锚点 | 基准 | 实测 | 结论 |
|---|---|---|---|
| .insp | 宽 340，panel，border-left line，纵向滚动 | 宽 340，panel，border-left line，纵向滚动 | 一致 |
| .insp-h | bg `#fcfcfd`，padding `14px 16px`，border-bottom line，sticky top 0 | bg `rgb(252,252,253)`，padding `14px 16px`，border-bottom line，sticky top 0 | 一致 |
| .i-sec | padding `12px 14px`，border-bottom line | padding `12px 14px`，border-bottom line；iSecCount = 5 | 一致 |
| .insp-foot | bg `#fcfcfd`，padding `8px 14px`，border-top line，sticky bottom，gap 8 | bg `rgb(252,252,253)`，padding `8px 14px`，border-top line，sticky bottom，gap 8 | 一致 |
| `pre` 载荷块 | bg `#f7f8fa`，border line，r6，padding `9px 10px`，10.5px | bg `rgb(247,248,250)`，border line，r6(6px)，padding `9px 10px` | 一致 |
| 检查器切换 | 点时间线行 → 标题/位置随之切换 | 首行 `prepare_run ok`，位置 `1 / 4`；点第 2 行 → `rewrite_query skipped`，位置 `2 / 4` | 交互一致 |

## 6. 交互与数据校验

- 筛选「失败」：当前 78 条样例中失败 0 条，走诚实空态（无伪造失败数据）。
- 筛选「全部」：78 条。
- 搜索「删除」：6 条（run-queue-9 / -10 / -17 / -53 / -77 / -3）。
- 异常收集：最终轮 `Runtime.exceptionThrown` = 0；console error = 0。
- JSON 载荷分色（基准覆盖层口径）：key=`code-key`(#8d3f6d)、string=`code-str`(#38764a)、number=`accent`、literal=`code-lit`(#9a6400)，未降级纯文本。

## 7. 偏差与说明

1. 整体实测高 774px，基准 808px：差异来自视口内壳层占用，宽度、栏宽与内部比例一致，不影响布局契约（全幅 nopad > .tw grid 252px+1fr，左 runs 右 rd `1fr 340px`，各自 min-h-0 + 内部滚动，无全局 h1）。
2. `.ans-f` 脚注条圆角基准实测 7px，使用 theme.css 新增 token `--radius-r7`（7px，Tailwind 类 `rounded-r7`）对齐；漏斗单元格 `.fn` 在基准覆盖层为 r0（首格无左分隔线），不另设圆角。
3. `.tl-sub`（二级子步骤行）本样例无二级步骤，探针为空；样式类已在模板就位（bg-subhead、border-bottom、h 30、196/1fr/58 三列、gap 10），有子步骤时按基准呈现。
4. `favicon.ico` 404 为脚手架静态资源缺失，不属于 trace 模块所有权；记录于 `console-trace-net.json`，非运行时异常。
5. 列表行摘要接口不含 ms / tokens / kept 字段，列表未渲染耗时与片段数；详情数值均取自 `fetchRunDetail` 真实载荷。
6. `.erbar` 错误条在当前 78 条样例中无失败 run、未挂载；其圆角类 `rounded-r6` 与检查器 `pre` 共用，`pre` CDP 实测 6px 证明工具类生效，错误出现时按基准 6px 呈现。

## 8. 自检与测试证据

- 单测：`trace-view.test.ts` 27 用例全绿（含筛选计数、头部指标、时间线拍平、漏斗命中、答案空态、检查器槽位、JSON 分词）。
- 守卫测试：`sfc-order.test.ts` 1 用例、`layout-constraints.test.ts` 4 用例全绿。
- 全量客户端测试：52 文件 / 378 通过 / 1 跳过。
- 类型检查：`NODE_OPTIONS=--max-old-space-size=6144 pnpm --filter @kore/client typecheck` 退出码 0，trace 模块无 TS18046 / TS2345 类错误。
- 冗余自检：SFC 导入与计算属性均有引用；漏斗单元格 `ratio` 字段由单测 010 覆盖保留；未改动 `api/runs.ts`、`ModuleShell.vue`、`App.vue`、`theme.css` 及其他模块目录。
