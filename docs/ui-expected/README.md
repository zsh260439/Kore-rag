# 新增控件预期状态（待用户确认，未实现）

状态：**待确认**。按 `05-前端重构与验收.md` §10.2，Demo 中不存在独立 ModeSwitch 与 Agentic 强制思考状态，
因此这两处必须先建立“指定扩展预期基线”并经用户 review，UI Owner 无权自行生成基线。

产物：
- `modeswitch-expected.html`：三状态预期稿（S1 dots / S2 template / S3 reasoning），含需要确认的规格表。
- `modeswitch-expected.png`：同页截图（Edge 158 无头模式，1200×2100）。

## 1. 三个必须确认的问题

1. ModeSwitch 放工具区最左、Think 之前，形态为「图标 + 文案 + chevron」，是否接受？是否要求 segmented？
2. Agentic 下 Think 位置改为不可交互 `span[role=note]`「深度思考 · 始终开启」+ 圆点，是否接受？是否需要更弱视觉？
3. 长耗时提示 = toast + 过程区副标题两处，还是只在过程区提示？

未确认前：不写 Vue 组件、不改 Demo 其他区域、不登记视觉基线。

## 2. 取自 Demo 最终层叠的实际值

| 项 | 值 | 来源 |
|---|---|---|
| 工具按钮 | 30×30，圆角 `--r1:5px`，图标 15px，hover `#f1f3f6`，active `#e9ecf1` | `.toolb` 最终覆盖 |
| 文本型工具 | `padding:0 8px`，字号 11.5px，字重 500 | `.toolb.txt` |
| 开启态 | `color:var(--accent)` + `background:var(--soft)` | `.toolb.on` |
| accent / soft | `#176b75` / `rgba(23,107,117,.08)` | `:root` |
| 正文色 | `--t3:#59656b`、`--t4:#78848a` | `:root` 最终覆盖 |
| composer | `border-radius:16px`，聚焦环 `0 0 0 3px rgba(23,107,117,.09)` | `.composer` 最终覆盖 |
| toast | 高 36px，#22252b，圆角 8px，字号 12.5px | `.toast` |
| 发送/停止 | 30×30，圆形，`--accent`；停止为 `--t1` | `.send` / `.send.stop` |

## 3. 明确不做

- 不新增第二套主题、不改 236/64 侧栏、不改 `.wrap` 728px、不改工具区 gap。
- 不为控件加 Demo 没有的动效或 banner。
- 不用 Demo `mockSSE` / 静态思考文案模拟任一状态。
