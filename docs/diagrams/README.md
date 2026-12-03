# 项目可视化

这两张图是对用户可见的项目状态入口，不是业务数据源：

- `kore-rag-architecture.html`：系统全景，区分真实链路、后续能力和冻结区。
- `kore-rag-progress.html`：当前进度看板，按“能用 / 部分完成 / 后面做 / 冻结”分组。

状态同步来源：

1. `HANDOFF.md` 的“当前用户视角状态”。
2. `docs/plan/tasks.json` 的任务状态。

更新图形时只改图里的文案和节点，不把内部任务编号当成用户文案；图里的数字必须能回到真实接口或 HANDOFF 的当前状态。

生成工具：`diagram-design`（cathrynlavery/diagram-design）。改完后至少运行一次几何自检：

```powershell
uv run --python 3.12 python -X utf8 C:\Users\123\.codex\skills\diagram-design\scripts\verify_geometry.py docs\diagrams\kore-rag-architecture.html
uv run --python 3.12 python -X utf8 C:\Users\123\.codex\skills\diagram-design\scripts\verify_geometry.py docs\diagrams\kore-rag-progress.html
```
