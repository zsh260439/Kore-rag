# Design

## Theme

暖白纸面 + 深青强调色，来自 `koreai-app.html` 的最终 computed style；不使用第二套主题或外来色系。

## Color

- 背景 `#faf9f6`，面板 `#ffffff`，侧栏 `#fcfcf9`
- 线 `#e5e9e4` / `#d9dfda` / `#c6cfc9`
- 文字 `#202a30` / `#303c42` / `#59656b` / `#667278`（最浅一级按 4.5:1 对比度修正）
- 强调 `#176b75`，深强调 `#145f68`
- 语义：成功 `#2b7a6a`，警告 `#8a6c28`，错误 `#b3402a`

## Typography

- 单一系统无衬线：`system-ui / PingFang SC / Microsoft YaHei`
- 正文 14px / 1.5；数据与时间使用等宽/表格数字
- 产品界面使用固定字号层级，不用流体标题

## Layout

- 主导航展开 236px、收起 64px
- 对话版心 824px，输入区 760px，Console 页面最大 1240px
- 8px 间距节奏；页面内边距与卡片内边距保持一致

## Components

- 圆角：r1 5 / r2 8 / r3 10 / r4 12 / r5 14
- 按钮统一 `.btn` 语义：默认、hover、focus-visible、active、disabled、loading
- 弹层/对话框走 shadcn-vue 官方组件，不另造一套
- 状态徽标固定 ok / prog / err / idle 四档色调

## Motion

- 反馈 100–150ms；状态切换 180–220ms；不用弹跳/弹性曲线
- 曲线：`cubic-bezier(0.22, 1, 0.36, 1)`（ease-out-quint）
- 只动 opacity / transform / 颜色 / 阴影；不随意动宽高与布局
- 固定定位弹层避免 transform 影响包含块；只用透明度或内部元素位移
- 所有动画提供 `prefers-reduced-motion: reduce` 降级
