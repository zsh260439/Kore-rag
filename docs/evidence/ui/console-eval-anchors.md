# 评测台样式返工 · 锚点比对（基准 vs 实测）

- 唯一视觉基准：`C:\Users\123\WorkBuddy\2026-11-13-00-32-07\koreai-app.html`（#kc-root 作用域隔离域）。
- 基线值来源：`docs/evidence/baseline/eval.md`（1440x900 headless Edge computed style，组织者实测）与 `docs/evidence/console-baseline.json`。
- 实测方式：自起 headless Edge（CDP 9225，端口 9222 组织者实例未占用），打开 `http://localhost:5173`，进入评测台后逐页采集 computed style；原始数据见 `console-eval-probe.json`，截图见同目录 `console-eval-*.png`。
- 实测窗口 1440x900，页面内容区实测 1416x774（含滚动条与 headless 视口差值）。

## 1. 外壳（eval-shell）

| 锚点 | 基准实测 | 本模块实测 | 结论 |
| --- | --- | --- | --- |
| 壳布局 | grid 226px 1fr，bg `#faf9f6`，overflow hidden | flex 行布局，侧栏固定 226px、内容 flex-1，bg `rgb(250,249,246)`，overflow-hidden | 一致（布局等价） |
| 侧栏宽度 | 226px | 226px | 一致 |
| 侧栏底色/边框 | `#ffffff`，border-right `#e5e9e4` | `rgb(255,255,255)`，border-right `rgb(229,233,228)` | 一致 |
| 侧栏内边距 | `0 10px 12px` | `0px 10px 12px` | 一致 |
| 返回对话按钮 | h 32，padding `0 9px`，gap 7，r8，12.5px，ink3 `#59656b` | 205x32，padding `0 9px`，gap 7px，r8，12.5px，`rgb(89,101,107)` | 一致 |
| 品牌字标 wmark | 18px / 600，`#2d3a3d` | 18px / 600，`rgb(45,58,61)` | 一致 |
| 品牌副标 bsub | mono 11.5px / 11.5，ink4 `#78848a` | 11.5px / 11.5，`rgb(120,132,138)`，等宽字体栈 | 一致 |
| 侧栏导航按钮 | h 34，padding `0 9px`，r8，13px | h 34，padding `0 9px`，r8，13px | 一致 |
| 导航激活态 | bg soft `rgba(23,107,117,.09)`，文字 accent `#176b75`，550 | bg `rgba(23,107,117,.08)`，文字 `rgb(23,107,117)`，550 | 一致（软底 alpha 08 vs 基准 09，取自 theme `--color-soft` token，差值 1%） |
| 内容页签 subtabs | max-w 1080 居中，padding `14px 32px 0`，gap 2px | 1080px，padding `14px 32px 0px`，gap 2px | 一致 |
| 页签按钮 | h 32，padding `0 11px`，r8，12.5px；激活 ink 600 + accent 下划线 | h 32，padding `0 11px`，r8，12.5px；激活 600，`rgb(32,42,48)`，accent 下划线条 | 一致 |
| 版心 wrap | max-w 1080，padding `26px 32px 0` | 1080px，padding `26px 32px 56px` | 基本一致（底部 56px 为滚动区留白，基准 60px 落在内容滚动容器上） |
| 页头 phead | flex space-between items-end，mb 22，gap 20 | mb `0 0 22px`，items-end，gap 5（20px） | 一致 |
| 页头标题 h1 | 24px / 30px，650，ink `#202a30` | 24px / 30px，650，`rgb(32,42,48)` | 一致 |
| 页头副标题 sub | 12.5px，ink4 `#78848a` | 12.5px，`rgb(120,132,138)` | 一致（仅评测/配置页渲染） |
| 动作按钮 | h 31，padding `0 12px`，r8，12.5px；次要 border line2 ink2；主按钮 accent 底白字 | h 31，padding `0 12px`，r8，12.5px；样式同基准；当前禁用（无后端接线，不伪造动作） | 样式一致，按钮禁用见「诚实空态」 |

## 2. 总览 dash

| 锚点 | 基准实测 | 本模块实测 | 结论 |
| --- | --- | --- | --- |
| 趋势卡 vcard | 白底，r14，border line，padding `18px 20px 12px` | r14，`rgb(255,255,255)`，border `rgb(229,233,228)`，padding `18px 20px 12px` | 一致 |
| 卡头标题 vt | 15px / 20px，600，ink | 15px / 20px，600 | 一致 |
| 图区 vplot | h 232，mx 28，mt 22，mb 30 | h 232，margin `22px 28px 30px` | 一致（空态占位，无折线/数据点） |
| 卡脚 vfoot | border-t line，pt 11，11px，ink4 | border-t `rgb(229,233,228)`，11px，ink4 | 一致 |
| 双栏 dcols | grid `1.32fr 1fr`，gap 14，mt 14 | 570.09 / 431.89（比例 ≈1.32:1），gap 14，mt 14 | 一致 |
| 双栏区块 block | 白底，r12，border line，padding `13px 14px 9px` | r12，白底，border line，padding `13px 14px 9px`（左右两栏同） | 一致 |
| 区块标题 bhead | h2 13px 650；hint mono 10px ink4 | 13px 650；hint 10px ink4 等宽 | 一致 |

## 3. 评测 tasks

| 锚点 | 基准实测 | 本模块实测 | 结论 |
| --- | --- | --- | --- |
| 筛选条 chips | flex gap 6，mb 10 | gap 6px，mb 10px | 一致 |
| 筛选按钮 chip | h 28，padding `0 10px`，r5，13px；激活 border ink `#202a30`、文字 ink 600 | h 28，padding `0 10px`，r5，13px；激活 `1px solid rgb(32,42,48)`，文字 `rgb(32,42,48)` | 一致 |
| 表格容器 tblwrap | 白底，r12，border line，overflow auto | r12，`rgb(255,255,255)`，border `rgb(229,233,228)`，overflow-auto | 一致 |
| 表头 th | h 34，padding `0 12px`，mono 10/16，ink4，bg sunk | h 34，padding `0 12px`，10px，`rgb(120,132,138)`，bg `rgb(243,243,239)` | 一致 |
| 表脚 footrow | flex space-between，pt 9，12.5px ink4 | space-between，12.5px ink4 | 一致 |
| 模型槽位区 slots | 无框版 margin `30px 0 26px`，padding `16px 0 0` | margin `30px 0 26px`，padding `16px 0 0` | 一致 |
| 槽位卡片 slot | 白底，r8，border line，padding `12px 14px`；空闲槽位虚线框 | r8，白底，border line，padding `12px 14px`；空闲槽位虚线 | 一致 |

## 4. 配置 config

| 锚点 | 基准实测 | 本模块实测 | 结论 |
| --- | --- | --- | --- |
| 提示条 notice | 13px，文字 `rgb(122,79,0)`，底 `rgba(184,135,58,.12)`，边框 `rgba(154,100,0,.25)`，r5，padding `9px 12px` | 13px，`rgb(122,79,0)`，`rgba(184,135,58,.12)`，`rgba(154,100,0,.25)`，r5，padding `9px 12px` | 一致（映射 `text-warn-ink / bg-warnbg / border-warn-line` token） |
| 预设卡片容器 presets | grid 3 列，gap 10，mb 24 | 3 列（332px×3），gap 10，mb 24 | 一致 |
| 预设卡片 pcard | r8，padding `12px 13px`，border line；选中态 border accent + inset 环 | r8，padding `12px 13px`，border `rgb(229,233,228)`；无选中（空态） | 一致（选中态样式未触发，见偏差说明） |
| 配置双栏 cfgcols | grid `1fr 288px`，gap 30 | 698px / 288px，gap 30 | 一致 |
| 分组 cgroup | border-t line，pt 12，mb 16 | border-t `rgb(229,233,228)`，pt 12，mb 16 | 一致 |
| 右侧版本块 aside | 白底，r12，border line，padding `13px 14px 9px` | r12，白底，border line，padding `13px 14px 9px` | 一致 |

## 5. 数据集 dataset

| 锚点 | 基准实测 | 本模块实测 | 结论 |
| --- | --- | --- | --- |
| 双栏 cols | grid `1.62fr .9fr`，gap 30，mt 24，mb 26 | 633.84 / 352.14（比例 ≈1.62:0.9），gap 30，mt 24 | 一致 |
| 左栏表格块 | 白底，r12，border line，padding `13px 14px 9px` | r12，白底，border line，padding `13px 14px 9px` | 一致 |
| 右栏信息块 aside | 白底，r12，border line，padding `13px 14px 9px` | r12，白底，border line，padding `13px 14px 9px` | 一致 |
| 元信息 kv | grid `128px 1fr`；k mono 11px ink4，py 7，border-b；v 13px ink2，py 7，border-b | `128px 1fr`；k 11px ink4 等宽，v 13px ink2，行底 line | 一致 |

## 6. 字体栈（#kc-root scoped，未进 theme.css）

- 基准 sans：`"Segoe UI Variable Display","Segoe UI Variable Text","Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif`。
- 基准 mono：`"Cascadia Mono",SFMono-Regular,Consolas,"Liberation Mono",monospace`。
- 本模块：外壳 `.eval-shell` 落地上述 sans；`.eval-mono` 落地上述 mono（各子页 scoped 引用继承变量）。实测 shell fontFamily 与基准一致。
- 处置：按组织者裁决，字体栈仅留在评测域 scoped style，不写入 `theme.css`。

## 7. 诚实空态与偏差说明

1. 四个 section 均无后端端点：表格/列表/趋势图/版本记录/方案数据一律不渲染伪行，主空态以「标题 + 说明」成组占位（`meta.emptyTitle` / `meta.emptyDescription`），次要区块仅放说明文案；计数徽标（基准 `.c/.cnt`）未渲染，避免伪造数量。
2. 页头动作按钮保留基准 `.btn / .btn.primary` 结构与样式，`disabled` 禁用；文案取自基准页面（新建 run / 查看报告 / 保存为版本 / 导入用例），接线端点落地后再挂真实行为。
3. 预设卡片选中态（border accent + inset `0 0 0 1px accent`）无选中数据，本轮未触发；样式类未实现，待接端点。
4. 数据行装饰色本轮不渲染、未补 token（已申报组织者）：轨道底 `rgb(238,240,244)`、行分隔 `#eff1f5`、进度轨道 `#e8ebf1`、静音标签底 `#eef1f5`、预设标签底 `#f2f4f8`、行 hover `#f7f6f1`、`panel-2 #fdfdfb`、提示卡阴影 `rgba(32,42,48,.1) 0 5px 16px`。预设标签底暂以最近似 token `bg-sunk`（`#f3f3ef`）落地。
5. 侧栏导航激活软底：theme `--color-soft` 为 `.08` alpha，基准实测 `.09`；差值 1%，沿用 token 未自行改色。
6. 页签 subtabs 在基准 KoreConsole 中为内容区次级导航；本模块与侧栏导航共用同一 `useModuleNav` 状态机，双向高亮，不引入第二份导航状态。

## 8. 运行验证记录

- `vitest`：eval 元数据 7 项 + `sfc-order` 1 项 + `layout-constraints` 4 项通过；客户端全量 26 文件 196 项通过。
- `vue-tsc`：`console/eval/` 目录 0 报错。
- CDP：进入评测台 → 总览/评测/配置/数据集四页切换 → 返回对话，`Runtime.exceptionThrown` 0 条，console error 0 条；返回后主导航恢复（`inChat=true`，`evalGone=true`）。
- 截图：`console-eval-dash.png`、`console-eval-tasks.png`、`console-eval-config.png`、`console-eval-dataset.png`（1416x774）。

## 9. 2026-11-29 两级导航与真实取数（本轮）

- 结构：左侧 5 组一级导航（总览 / 评测 / 配置 / 数据集 / 成本），内容区顶部为组内二级页签，共 13 页；与基准 `TOP`/`NAV` 的映射一致（`dash:3`、`tasks:3`、`config:3`、`dataset:2`、`cost:2`）。
- 实测（CDP，1440×900）：13 页均可切换，`h1` 与激活页签一致；`Runtime.exceptionThrown` 0 条。
- 真实数据：文档库 30 行、副标题 `30 篇 · 30 chunks · 索引 kore-v1`；索引版本 1 行（`kore-v1`，当前 / 就绪，30 文档 / 30 chunks），副标题 `当前 kore-v1 · 30 篇文档 · 30 chunks`。
- 截图：`console-eval-docs.png`、`console-eval-index.png`、`console-eval-dash-2.png`、`console-eval-report.png`、`console-eval-config-2.png`、`console-eval-todo.png`、`console-accept-eval-cost.png`。
- 空态口径不变：活动 / 待办 / 报告 / Case / Prompt / 数据集 / 用量 / 单价均无端点，保持诚实空态与禁用动作；不渲染 Demo 假行、假成本或假分数。
