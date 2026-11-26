# 知识库模块（kb）锚点比对记录

- 视觉基准：`C:\Users\123\WorkBuddy\2026-11-13-00-32-07\koreai-app.html`（唯一基准）
- 实测环境：headless Edge `--window-size=1440,900`，CDP 端口 9223，页面 `http://localhost:5173`
- 实测时间：2026-11-26；原始 computed style 与 DOM 状态：`docs/evidence/ui/console-kb-anchors.json`
- 截图：`console-kb-list.png`（列表页）、`console-kb-docs.png`（文档页，就绪页签选中态）
- 颜色 / 圆角 / 阴影全部取自 `apps/client/src/styles/theme.css` 既有 token，未引入新色值体系。

## 1. 交互与异常验证（CDP）

| 步骤 | 结果 |
| --- | --- |
| 进入知识库模块（侧栏「知识库」） | `entered=true` |
| 列表 → 钻取第一篇文档（点击卡片） | `drilled=true`，文档页 `kb-name` 为真实库名 |
| 文档页 tab 切换（全部 → 就绪） | `tabSwitched=true`，就绪页签 `on`，过滤后 30 行 |
| 文档页 → 返回列表 | `backed=true`，列表视图恢复，文档视图关闭 |
| `Runtime.exceptionThrown` | 0 条 |
| `console.error` | 0 条 |

真实数据接线：KB 列表 `GET /api/knowledge-bases`（1 个库）；聚合统计 `GET /api/console/stats`（30 文档 / 30 分块 / 1 索引版本）；详情 `GET /api/knowledge-bases/:id/documents`（30 行）。无伪造计数。

## 2. 列表页锚点（基准 #kbListPage）

| 锚点 | 基准实测值 | 本模块实测值 | 结论 |
| --- | --- | --- | --- |
| `.kb-page` 容器 | padding 24px 32px 56px；max-width 1240px；overflow-y auto；宽 1180px | padding `24px 32px 56px`；max-width `1240px`；overflow-y `auto`；宽 `1180px`，高 `808px` | 一致 |
| `.ph` 页头 | flex；justify space-between；align flex-end；gap 20px；margin-bottom 20px | justify `space-between`；align `flow-end`；gap `20px`；margin-bottom `20px` | 一致 |
| `.ph h1` | 24px / 650 / 30px；ink `#202a30` | `24px / 650 / 30px`；color `rgb(32,42,48)` | 一致 |
| `.ph-sub` | 12.5px；ink4 `#78848a`；margin-top 6px；gap 8px | `12.5px / 18.75px`；color `rgb(120,132,138)`；gap `8px` | 一致 |
| `.ph-r` | flex；gap 6px；padding-bottom 2px；align center | gap `6px`；padding `0 0 2px`；align `center` | 一致 |
| `.btn.primary` | 高 31px；padding 0 12px；12.5px / 500；白字；bg accent `#176b75`；r2 8px；gap 6px；border accent | 高 `31px`；padding `0 12px`；`12.5px / 500`；color `rgb(255,255,255)`；bg `rgb(23,107,117)`；radius `8px`；gap `6px`；border `rgb(23,107,117)` | 一致 |
| `.funnel` 统计条 | 白底；border line `#e5e9e4`；r4 12px；4 列；margin 18px 0 20px | bg `rgb(255,255,255)`；border `rgb(229,233,228)`；radius `12px`；4 列各 `278.5px`；margin `18px 0 20px` | 一致 |
| `.fn` | padding 13px 16px 14px；首列无左边框 | padding `13px 16px 14px`；`:first-child` 去左边框 | 一致 |
| `.fn .k` 标签 | 10.5px；ink4 | `10.5px / 15.75px`；color `rgb(120,132,138)` | 一致 |
| `.fn .v` 数值 | 21px / 600；mono；ink；margin-top 3px | `21px / 600 / 25.2px`；mono；color `rgb(32,42,48)`；margin-top `3px` | 一致 |
| `.fn .u` 单位 | 10px；mono；ink4 | 10px；mono；ink4（样式同基准） | 一致 |
| `.kbgrid` 网格 | auto-fill minmax(280px,1fr)；gap 14px；1106px 版心 3 列 | gap `14px`；3 列各 `362.7px`；minmax `280px` | 一致 |
| `.kbc` 卡片 | 白底；r4 12px；border line；shadow sh1；padding 16px 18px 13px | bg `rgb(255,255,255)`；radius `12px`；border `rgb(229,233,228)`；padding `16px 18px 13px`；shadow `--shadow-sh1` | 一致 |
| `.hd` 标题行 | flex；gap 10px；align center；padding-right 16px | gap `10px`；align `center`；padding `0 16px 0 0` | 一致 |
| `.kbic` 图标盒 | 30×30；r2 8px；bg soft；color accent | `30×30`；radius `8px`；bg `rgba(23,107,117,0.08)`；color `rgb(23,107,117)` | 一致 |
| `.hd h3` | 15px / 650 / 20.25px；ink | `15px / 650 / 20.25px`；color `rgb(32,42,48)` | 一致 |
| `.kbmix` 构成条 | 高 2px；gap 2px；margin-top 14px；r2；底 line | 高 `2px`；gap `2px`；margin-top `14px`；radius `2px`；bg `rgb(229,233,228)` | 一致（见 §4 数据缺口） |
| `.kbmeta` | 10.5px；ink4；gap 8px；margin-top 10px | `10.5px / 15.75px`；color `rgb(120,132,138)`；gap `8px`；margin-top `10px` | 一致 |
| `.acts` 操作行 | flex；gap 2px；margin-top 10px；justify flex-end | gap `2px`；margin-top `10px`；justify `flow-end`；align `center` | 一致 |
| `.subs` 索引活动区 | margin-top 36px | margin-top `36px` | 一致 |
| `.subs-h h3` | 13px / 650；ink | `13px / 650`；ink | 一致 |
| `.subs-h .note` | 10.5px；mono；ink4 | `10.5px / 10.5px`；mono；color `rgb(120,132,138)` | 一致 |

## 3. 文档页锚点（基准 #kbDocsPage）

| 锚点 | 基准实测值 | 本模块实测值 | 结论 |
| --- | --- | --- | --- |
| `.ph` 页头 | flex space-between；align flex-end；margin-bottom 20px | justify `space-between`；align `flow-end`；margin-bottom `20px` | 一致 |
| `.back` 返回钮 | 26×26；r1 5px；ink4；margin-right 6px | `26×26`；radius `5px`；color `rgb(120,132,138)`；margin-right `6px` | 一致 |
| `.kb-name` | 24px / 650 / 30px；ink | `24px / 650 / 30px`；color `rgb(32,42,48)` | 一致 |
| `.ph-sub` | 12.5px；ink4；margin-top 6px；gap 8px | `12.5px / 18.75px`；color `rgb(120,132,138)`；gap `8px` | 一致 |
| `.ssearch.lg` | 220×31；flex gap 6px；padding 0 12px；ink4；白底；r999；border line | `220×31`；gap `6px`；padding `0 12px`；color `rgb(120,132,138)`；bg `rgb(255,255,255)`；radius `999px`；border `rgb(229,233,228)` | 一致 |
| `.btn` 次按钮 | 高 31px；padding 0 12px；12.5px / 500；ink2；白底；r2 8px；border line2 | 高 `31px`；padding `0 12px`；`12.5px / 500`；color `rgb(48,60,66)`；bg `rgb(255,255,255)`；radius `8px`；border `rgb(217,223,218)` | 一致 |
| `.btn.primary` 添加文档 | 同列表主按钮规格 | 高 `31px`；accent 底白字；radius `8px` | 一致 |
| `.cnt` 计数角标 | 16×16；padding 0 4px；10px / 500；ink4；bg sunk；r999；mono；margin-left 5px | `16×16`；padding `0 4px`；`10px / 500 / 16px`；color `rgb(120,132,138)`；bg `rgb(243,243,239)`；radius `999px`；mono | 一致 |
| `.tabs` 状态筛选 | flex；gap 2px；border-bottom line；高 35px；align center | gap `2px`；border-bottom `rgb(229,233,228)`；高 `35px`；align `center` | 一致 |
| `.tab` | 高 34px；padding 0 11px；12.5px / 500；ink4；r1 5px 5px 0 0；gap 6px | 高 `34px`；padding `0 11px`；`12.5px / 500`；radius `5px 5px 0 0`；gap `6px`；未选 ink4 | 一致 |
| `.tab.on` 选中 | color ink；`::after` 1.5px accent 下划线 | color `rgb(32,42,48)`；`::after` bg `rgb(23,107,117)` | 一致 |
| `.tab span` 计数 | 10.5px；mono；ink4 | 10.5px；mono；ink4（样式同基准） | 一致 |
| `th` 表头 | 11px / 500；mono；ink4；bg sunk；border-bottom line；高 38px；uppercase | `11px / 500 / 11px`；mono；color `rgb(120,132,138)`；bg `rgb(243,243,239)`；高 `38px`；uppercase | 一致 |
| `th.num` 数字表头 | 12px；mono；ink3 | `12px / 500 / 12px`；mono；color `rgb(89,101,107)` | 一致 |
| `td` 单元格 | 13px / 19.5px；ink2；高 48px；border-bottom line | `13px / 19.5px`；color `rgb(48,60,66)`；高 `48px` | 一致 |
| `td.num` 数字格 | 12px；mono；ink3；右对齐 | `12px / 12px`；mono；color `rgb(89,101,107)`；右对齐 | 一致 |
| `.docn` 文档名行 | flex；gap 9px；align center | gap `9px`；align `center` | 一致 |
| `.ext` 扩展名 | 22×22；9.5px / 600；mono；r4；md 软底 accent | `22×22`；`9.5px / 600 / 9.5px`；mono；radius `4px`；md 为 `rgba(23,107,117,0.08)` 底 + accent 字 | 一致 |
| `.nm` 文档名 | 13px / 500；ink；省略号 | `13px / 500 / 19.5px`；color `rgb(32,42,48)`；overflow ellipsis | 一致 |
| `.badge.ok` 就绪徽标 | 高 20px；gap 5px；padding 0 8px；11px；ok 字；bg ok/10；r999；`.b` 4px 圆点 | 高 `20px`；gap `5px`；padding `0 8px`；`11px / 16.5px`；color `rgb(43,122,106)`；bg `rgba(43,122,106,0.1)`；radius `999px` | 一致 |
| `.dgrid` 底部面板 | grid 1.55fr / 1fr；gap 16px；margin-top 16px | 列 `662.5px / 427.5px`（≈1.55:1）；gap `16px`；margin-top `16px` | 一致 |
| `.dcard` 面板 | 白底；r2 8px；border line；padding 13px 15px 15px | bg `rgb(255,255,255)`；radius `8px`；border `rgb(229,233,228)`；padding `13px 15px 15px` | 一致 |
| `.dc-h h4` 面板标题 | 11.5px / 600 / 17.25px；ink | `11.5px / 600`；ink；margin-bottom `11px`；gap `8px` | 一致 |
| `.wli` 列表行 | 12.5px；ink2；min-height 34px；padding 7px 0；border-bottom line | `12.5px / 18.75px`；color `rgb(48,60,66)`；min-height `34px`；padding `7px 0`；border-bottom `rgb(229,233,228)` | 一致 |

## 4. 数据缺口与诚实空态（无后端字段，不伪造内容）

| 基准区块 | 后端契约现状 | 本模块处理 |
| --- | --- | --- |
| 列表卡 `.desc` 描述 | `KnowledgeBaseSummary` 无 description 字段 | 不渲染描述段，不填占位文案 |
| 列表卡 `.stats`（文档数 / 分块数 / 平均块数） | 列表汇总接口未提供单库文档数、分块数 | 不渲染该统计段；不编造计数 |
| 列表卡 `.kbmix` 状态构成分段色 | 单库状态分桶未随列表返回 | 仅渲染 idle 轨道（line2 底），不画分段色 |
| 列表卡 `.kblegend` 图例 | 同上，无分桶数据 | 不渲染 |
| 文档表「字数」「来源」「近 7 天命中」列 | `KnowledgeDocumentSummary` 无 wordCount / source / hitCount 字段 | 列头与列宽保留对齐基准，单元格诚实显示 `—` |
| 文档页左卡「分块大小分布」柱状图 | 无分块大小分布解析端口 | 面板外壳与标题（真实 `块数`、`平均块/文档`）保留，正文为诚实空态「暂无分布数据」 |
| 文档页右卡「近 7 天命中最多」关键词榜 | 无命中统计后端 | 面板外壳保留，正文空态「还没有就绪的文档」 |
| 文档页右卡「检索参数」kvmini | 参数由设置模块统一管理，本模块不持有 | 面板外壳保留，正文空态「检索参数由设置模块统一管理」 |
| `.subs` 索引活动流 | 无活动记录后端 | 标题行 + 诚实空态「暂无索引活动」 |

未接线的写操作按钮（客户端 `api/knowledge.ts` 仅暴露 GET）：新建知识库、添加文档、回收站、检索参数、命中测试、全部重建、卡片编辑/删除、文档重建索引/删除。按钮按基准样式静态呈现，未挂载变更逻辑，不产生伪造交互。

## 5. 测试与类型检查

- `vitest run`（本模块 `apps/client/src/components/console/knowledge/`）：22 通过 / 0 失败（`kb-mappers.test.ts`）。
- 守卫测试：`sfc-order.test.ts` 通过；`layout-constraints.test.ts` 4 项通过。
- `pnpm --filter @kore/client typecheck`：本模块（knowledge/ 目录）0 个 TS 错误。
- 既有遗留（非本模块、不在变更边界内）：`trace/trace-view.ts` 与 `trace-view.test.ts` 存在 14–20 个既有类型错误，本次未触碰 trace 目录。

## 6. 变更边界自检

- 仅修改 `apps/client/src/components/console/knowledge/` 目录与本证据目录 `docs/evidence/ui/console-kb-*`。
- 未改：ModuleShell.vue、App.vue、theme.css、api/、ui/、modules/module-nav.ts、守卫测试、HANDOFF.md、其他模块目录、tools/、scripts/。
- 未执行 git add / commit / checkout / stash；未重启 5173 / 3101 / 9222 进程与 Docker 容器。
- 无新增色值；软底使用既有 token `--color-okbg / --color-errbg / --color-soft`。
