# 设置模块（set）锚点比对记录

- 视觉基准：`C:\Users\123\WorkBuddy\2026-11-13-00-32-07\koreai-app.html`（唯一基准；未参考 Mustfollow-prompt 下的 Kimi demo 及其截图）
- 实测环境：headless Edge `--headless=new --window-size=1440,900`，本会话自起 CDP 端口 9226（未占用组织者 9222），页面 `http://localhost:5173`
- 实测时间：2026-11-26；原始 computed style 与 DOM 状态：`docs/evidence/ui/console-set-probe.json`
- 截图：`console-set-full.png`（整页）、`console-set-card.png`（字段卡片空态特写）
- 颜色 / 圆角 / 阴影全部取自 `apps/client/src/styles/theme.css` 既有 token，未引入新色值体系。

## 1. 交互与异常验证（CDP）

| 步骤 | 结果 |
| --- | --- |
| 进入设置模块（侧栏「设置」） | `h1=设置`，页头 `.sethead` 渲染 |
| 作用范围切换（mousedown 全局默认 → 单库覆盖） | `active=单库覆盖`；`.sub` 联动为 `单库覆盖`；右侧「生效范围」`.sa-r b` 联动为 `单库覆盖` |
| 切回全局默认后的初始态 | `.sub=全局默认`，`.sa-r b=全局默认` |
| `Runtime.exceptionThrown` | 0 条 |
| `console.error` | 0 条 |

真实数据接线现状：后端未提供配置端点（`apps/server/src` 无 settings/config 路由），设置模块不读写后端、不持久化；作用范围为模块内本地状态。字段参数、预览行、改动清单均无真实数据来源，按诚实空态呈现，不伪造参数值与计数。

## 2. 页头与版心锚点（基准 #view-set / `.setpage` `.sethead`）

| 锚点 | 基准实测值 | 本模块实测值 | 结论 |
| --- | --- | --- | --- |
| `.setpage` 容器 | block；max-width 1320px；宽 1180px | max-width `1320px`；宽 `1180px`；`min-h-0 overflow-auto` | 一致 |
| `.sethead` 页头 | flex；align flex-end；justify space-between；gap 20px；padding 22px 32px 14px；bg `#faf9f6`；border-bottom 1px line | align `flow-end`；justify `space-between`；gap `20px`；padding `22px 32px 14px`；bg `rgb(250,249,246)`；border-bottom `1px solid rgb(229,233,228)`；sticky top 0 | 一致 |
| `.sethead h1` | 24px / 650 / 28.8px；tracking -0.018em；ink `#202a30` | `24px / 650 / 28.8px`；tracking `-0.432px`（=-0.018em）；color `rgb(32,42,48)` | 一致 |
| `.sub` 副标题 | margin 5px 0 0；12.5px / 18.75px；ink4 `#78848a` | margin `5px 0 0`；`12.5px / 18.75px`；color `rgb(120,132,138)` | 一致 |
| `.sethead-r` 操作区 | flex；gap 8px；align center；justify flex-end；高 31px | gap `8px`；align `center`；justify `flow-end`；高 `31px` | 一致 |
| `.scope` 作用域包 | flex；gap 8px；align center；高 31px | gap `8px`；align `center`；高 `31px` | 一致 |
| `.seg` 分段容器 | inline-flex；gap 2px；padding 3px；r999；bg sunk `#f3f3ef`；inset 1px line | gap `2px`；padding `3px`；radius `999px`；bg `rgb(243,243,239)`；inset `0 0 0 1px rgb(229,233,228)` | 一致 |
| `.sg` 选中项 | 高 25px；padding 0 11px；12px / 500 / 18px；r999；bg panel；ink；shadow sh1 + inset 1px line | 高 `25px`；padding `0 11px`；`12px / 500 / 18px`；radius `999px`；active bg `rgb(255,255,255)`；color `rgb(32,42,48)`；shadow sh1 + inset line | 一致 |
| `.sg` 未选项 | 12px / 500；ink4 `#78848a` | color `rgb(120,132,138)`；其余同上 | 一致 |
| `.btn` 恢复默认 | 高 31px；padding 0 12px；r2 8px；border 1px line2；bg panel；12.5px / 500；ink2 `#303c42`；nowrap | 高 `31px`；padding `0 12px`；radius `8px`；border `rgb(217,223,218)`；bg `rgb(255,255,255)`；`12.5px / 500`；color `rgb(48,60,66)`；nowrap | 一致 |
| `.btn.primary` 保存 | 高 31px；bg/border accent `#176b75`；白字；r2 8px；12.5px / 500 | 类名已带 `bg-accent border-accent text-panel`；当前无写端点，按钮 `disabled`，禁用态按基准禁用样式呈 sunk/line/ink4（bg `rgb(243,243,239)`、border `rgb(229,233,228)`、color `rgb(120,132,138)`） | 一致（禁用态；启用态样式未在空态触发） |

## 3. 主体网格与字段卡片锚点（`.setwrap` `.setbody` `.scard`）

| 锚点 | 基准实测值 | 本模块实测值 | 结论 |
| --- | --- | --- | --- |
| `.setwrap` 网格 | grid 804px 280px；gap 32px；padding 18px 32px 64px；max-width 1320px；宽 1180px | 列 `804px 280px`；gap `32px`；padding `18px 32px 64px`；max-width `1320px`；宽 `1180px`；align start | 一致 |
| `.setbody` 左栏 | block；宽 804px | 宽 `804px`；`min-w-0` | 一致 |
| `.stabs` 分组标签行 | flex；gap 2px；padding 6px 0 10px；border-bottom 1px line；宽 804px | gap `2px`；padding `6px 0 10px`；border-bottom `rgb(229,233,228)`；宽 `804px`；窄屏 `flex-nowrap + overflow-x-auto` | 一致（容器；无分组数据，未渲染 stab 按钮） |
| `.scard` 字段卡片 | margin 14px 0 16px；padding 18px 20px 6px；r4 12px；border 1px line；bg panel；shadow `rgba(16,24,40,0.035) 0 1px 2px` | margin `14px 0 16px`；padding `18px 20px 6px`；radius `12px`；border `rgb(229,233,228)`；bg `rgb(255,255,255)`；shadow `--shadow-card`（`rgb(16 24 40 / 0.035) 0 1px 2px`） | 一致 |
| `.sfoot` 说明行 | padding 8px 0 2px；11px / 16.5px；ink4 | padding `8px 0 2px`；`11px / 16.5px`；color `rgb(120,132,138)` | 一致 |

## 4. 右侧联动预览锚点（`.setaside` `.sa`）

| 锚点 | 基准实测值 | 本模块实测值 | 结论 |
| --- | --- | --- | --- |
| `.setaside` 侧栏 | flex column；gap 12px；宽 280px；sticky top 96px | flex column；gap `12px`；宽 `280px`；sticky `top 96px` | 一致 |
| `.sa` 卡片 | padding 14px 15px；r4 12px；border 1px line；bg panel | padding `14px 15px`；radius `12px`；border `rgb(229,233,228)`；bg `rgb(255,255,255)` | 一致 |
| `.sa-h` 卡片标题 | flex；gap 6px；margin 0 0 8px；12.5px / 600 / 18.75px；ink；baseline 对齐 | gap `6px`；margin `0 0 8px`；`12.5px / 600 / 18.75px`；color `rgb(32,42,48)`；align baseline | 一致 |
| `.sa-h .r` 等宽小字 | 10px / 10px；mono；ink4；右置 | `10px / 10px`；mono；color `rgb(120,132,138)`；`ml-auto` 右置 | 一致 |
| `.sa-r` 数据行 | flex；gap 10px；padding 5px 0；11.5px / 17.25px；ink4；border-bottom 1px dotted line；space-between；baseline | gap `10px`；padding `5px 0`；`11.5px / 17.25px`；color `rgb(120,132,138)`；border-bottom `1px dotted rgb(229,233,228)`；justify `space-between`；align baseline | 一致 |
| `.sa-r b` 数值 | 11.5px / 500；mono；ink；nowrap | `11.5px / 500 / 17.25px`；mono；color `rgb(32,42,48)`；nowrap | 一致 |
| `.sa-empty` 空态行 | padding 2px 0；11px / 16.5px；ink4 | padding `2px 0`；`11px / 16.5px`；color `rgb(120,132,138)` | 一致 |

## 5. 数据缺口、差异与申报项

### 5.1 无后端字段，诚实空态（不伪造内容）

| 基准区块 | 后端契约现状 | 本模块处理 |
| --- | --- | --- |
| `.stab` 分组按钮（检索与问答 / 索引与解析 / 模型与供应商 / Agent 与预算） | 无配置 schema 端点，分组无来源 | 仅保留 `.stabs` 行容器与基线间距/边线，不渲染分组按钮，不复制基准分组名 |
| `.sc-h` 卡片头（h2 + code 徽标 + 说明） | 无字段分组元数据 | 不渲染卡片头；卡片内为官方 Empty 诚实空态「暂无可配置项 / 接入真实配置端点后，可在此管理检索、索引与模型参数。」 |
| `.flds` 字段网格（输入框 / 步进器 / 开关 / 下拉 / 说明行） | 无配置读写端点 | 不渲染任何字段控件，不填占位参数值 |
| 预览卡 `.sa-r` 候选数 / 上下文字数 / 片段候选 / 索引状态 | 依赖待配置参数重算，无参数来源 | 空态行「暂无参数可预览」 |
| 改动卡 `.sa-r` 改动清单（diff 行） | 无改动记录后端 | 空态行「还没有改动」，标题右置 `0 项` |
| 生效范围卡 `.sa-r` 作用域 / 参数总数 / 索引类别 | 仅作用域可由本地状态诚实给出；参数总数、索引类别无来源 | 仅渲染「作用域」一行，值随本地作用域联动；其余行不渲染 |
| `.scope-sel` 单库覆盖知识库下拉 | 无覆盖配置后端；真实 KB 列表不可作为覆盖落点 | 单库覆盖为本地分段态，未挂知识库下拉 |
| 写操作：恢复默认 / 保存 | 无配置持久化端点 | 按钮禁用，不挂载变更逻辑，不产生伪造交互 |

### 5.2 阴影 token 对齐

- `.scard` 卡片阴影使用既有 token `--shadow-card`（`0 1px 2px rgb(16 24 40 / 0.035)`），与基准 `.scard` 实测一致。
- `.sg.on` 选中阴影：sh1 + inset line（`--shadow-sh1` + inset 1px line），与基准组合一致。

### 5.3 基准中存在、空态未触发的控件实测值（接入字段时备用，本模块未使用）

以下值来自基准 `settings.md` / `console-baseline.json`，当前空态未渲染对应控件，未在本模块落样式；列出供后续接入配置端点时对齐：

- 输入框 `.fld-c input`：高 33px；padding 0 10px；13.5px / 20.25px；r7px；border 1px line2；bg panel。
- 步进器 `.stp button`：22×15；r4px；border 1px line2；bg panel；ink4。
- 开关 `.sw`：38×22；r11px；选中 bg accent；关态底 `#d9dce2`。
- 说明行 `.fld-d`：11.5px / 17.825px；ink4；区间 / 默认值弱字 `#b6bbc4`（对应既有 token `--color-ink5`）。
- `.sc-h` 卡片头底 `#fcfcfd`（对应既有 token `--color-subhead`）。
- `.btn` hover：bg `#f6f7f9` / panel-2 `#fafbfc`，border line3；`.btn.primary` 阴影 `0 1px 2px rgba(23,107,117,0.28)`。
- 未在 theme.css 中见到完全同名 token 的圆角：输入框 7px（r1=5 / r2=8 之间）；开关 11px。

## 6. 测试与类型检查

- 本模块测试：`settings-model.test.ts` 4 通过 / 0 失败（作用域选项、文案、侧栏卡片元数据纯函数）。
- 守卫测试：`sfc-order.test.ts` 通过；`layout-constraints.test.ts` 4 项通过。
- 全量 `vitest run`：52 文件 / 378 通过 / 1 跳过（0 失败）。
- `pnpm --filter @kore/client typecheck`：退出码 0，本模块 0 个 TS 错误。

## 7. 变更边界自检

- 仅修改 `apps/client/src/components/console/settings/` 目录（`SettingsConsole.vue`、`settings-model.ts`、`settings-model.test.ts`）与本证据目录 `docs/evidence/ui/console-set-*`。
- 未改：ModuleShell.vue、App.vue、theme.css、api/、ui/、modules/module-nav.ts、守卫测试、HANDOFF.md、其他模块目录、tools/、scripts/。
- 未执行 git add / commit / checkout / stash；未重启 5173 / 3101 / 9222 进程与 Docker 容器。
- 组件内无冗余导入 / 无用代码；`SettingsScope` 类型、Empty 子组件、Tabs 子组件均被引用。
