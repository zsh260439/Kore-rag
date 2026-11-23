# ModeSwitch 预期基线（D-31 已确认）

状态：**已确认（D-31，2026-11-23 用户答复）**，T-10 视觉阻塞解除。本目录为 T-11 UI-001 截图 diff 验收的指定扩展基线；
既有区域（侧栏 / 消息流 / 过程区 / 欢迎屏 / 输入区）的基线以 Demo 实测 computed 与 `docs/evidence/demo-*-computed.json` 为准。

产物：
- `modeswitch-expected.html`：三态预期稿（S1 默认 RAG+think 开启 / S2 展开菜单·Agentic 灰置 / S3 瞬态 toast），含规格表。
- `modeswitch-expected.png`：同页截图（Edge 无头，1200×2200）。
- `../evidence/demo-modeswitch-computed.json`：Demo 1440×900 最终层叠 computed style 探针产物（`tests/e2e/probe-demo-computed.mjs` 生成）。

## 1. D-31 三问答复（基线口径，不从实现反推）

1. **位置**：ModeSwitch 位于对话框（composer）内；工具行中在 `btnThink` 之前、与 think 同组。
2. **锁定 / 不可点**：发灰禁用；**深度思考默认开启**（`think=true`）。Agentic 冻结期间该选项灰置不可点。
3. **提示**：用户选择后出现一个小提示，随后自动消失（**瞬态 toast，不常驻**）；选择反馈复用 Demo 既有 toast。

落地边界：Agentic 执行器仍按 T-16 冻结，本基线不出现 Agentic 规划 / 思考文本 / 工具调用 / 观察 / 自检轨迹；`RunPayload.agentic` 恒为 null。

## 2. 取自 Demo 最终层叠的实测值（1440×900，探针 JSON）

| 项 | 实测值 | 选择器 / 来源 |
|---|---|---|
| 工具按钮 `.toolb` | 28×28，圆角 `--r2:8px`，色 `--t4:#78848a`，透明底，`cursor:pointer`；hover `#f1f3f6`→`--t1`；on 态 `--accent:#176b75` + `--soft:rgba(23,107,117,.08)` | `.toolb` / `#btnWeb` 实测 |
| 文本型工具 `.toolb.txt` | 高 28px，`padding:0 8px`，字号 11.5px、字重 500，行高 1；图标 15px、chevron 11px | `.toolb` 基值 + Demo 基础层 `.toolb.txt`（≤1180px 媒体覆盖为 12.5px / `0 10px`，基线稿按宽屏取值） |
| composer | 760×91，圆角 16px，底 `#fff`，边框 `1px #d9dfda`，阴影 `sh1 + 0 12px 28px -24px rgba(16,24,40,.35)` | `.composer` 实测 |
| 工具行 `.cbar` | flex，758×45，`padding:7px 8px 8px`，`gap:8px` | `.cbar` 实测 |
| 瞬态 toast | 高 36px，`padding:9px 14px`，`gap:8px`，字号 12.5px，底 `--t1:#202a30`，文字 `#f3f3ef`，圆角 999px，阴影 `sh3`；无操作按钮 2200ms 自动关闭（关闭动画 180ms 移除），有操作按钮 5000ms | `#toasts .toast` 实测 + Demo `toast()` 计时 |
| 回底按钮 `.jump`（M2 既有区域） | 默认 `display:none`；显现后高 26px，`padding:0 10px`，`gap:5px`，字号 11.5px，色 `--t3:#59656b`，底 `#fff`，圆角 999px，边框 `1px #e5e9e4`，阴影 `sh2` | `.jump` 实测 |
| 发送 / 停止 | 30×30，圆形 999px，`--accent`；禁用态底 `--bg-sunk:#f3f3ef`、色 `--t4`、`cursor:not-allowed`；停止为 `--t1` | `#sendBtn` 实测 |

### 禁用态口径（D-31②，对齐 Demo `:disabled` 习惯）

不可点选项：文字 `--t4`、`opacity:.55`、透明底、`cursor:not-allowed`、`pointer-events:none`、无 hover 底色、移出 Tab 顺序；`disabled` + `aria-disabled="true"`。

## 3. T-11 验收口径（本批延期）

T-11 结构化断言 / 截图 diff harness 本批移出（环境缺图像解码库、网络受限，像素级自动 diff 记为延期项，由 Main 登记）。本批仅交付本基线稿与 Demo computed 探针产物；既有区域、ModeSwitch、M2 回底、M3 点击即发送的逐项验收留待下一批，以 Edge 截图 PNG 人工复核为准。

- Demo 既有区域：侧栏（236 / 64px 轨道态）、消息流与引用角标、过程区三态、欢迎屏与推荐问题、输入区（草稿 / 键盘守卫 / autoGrow）。
- 新增控件：ModeSwitch 位置、RAG 可点态、Agentic 灰置禁用态、think 默认开启。
- M2 回底按钮：上滚后显现、回到底部；基线值见上表 `.jump`。
- M3 推荐问题点击即发送：Demo 口径为点击推荐问题直接发送（非仅填入输入框）；与实现不符项在后续验收记录中如实标 diff，不代为修改。

## 4. 明确不做

- 不新增第二套主题、不改 236/64 侧栏、不改 `.wrap` 728px、不改工具区 gap。
- 不为控件加 Demo 没有的动效或 banner；toast 不常驻、不与过程区副标题重复常驻展示。
- 不用 Demo `mockSSE` / 静态思考文案模拟 Agentic 任一状态。
- Web/mixed 通道（D-25）冻结；fixture 环节按 `06 §1.3` 标注，不编造检索数字。
