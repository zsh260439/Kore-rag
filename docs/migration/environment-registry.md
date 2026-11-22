# 环境登记（Kore-Rag）

按 `07` §8。本期未启动多 Worktree 并行，只登记主工作区；新增 lane 时必须先登记再启动，禁止与他人共用数据库、队列名或端口。

## 0. 主工作区

| 项 | 值 |
|---|---|
| 仓库路径 | `C:\Users\123\Desktop\Kore-Rag` |
| 主分支 | `main` |
| 包管理器 | pnpm 11.28.12 / Node v22.22.2 |
| 测试运行器 | Vitest（单元/合同/架构） |
| 本期数据库 | 无（G0-N2：SQL 构造与行映射以片接口验证，P5 接真实 PG） |
| 本期 Redis/BullMQ | 无（队列语义用进程内实现验证，P3 接真实 BullMQ） |

## 1. Lane 分支（已建，未开 Worktree）

| Lane | 分支 | Owner | 端口/DB/队列 prefix |
|---|---|---|---|
| contracts | `docs/contracts` | Contract Owner | 无运行时 |
| tdd-rag | `test/rag-contracts` | Test Owner | 无运行时 |
| rag-backend | `feat/rag-core` | RAG Backend Owner | 预留 `3101` / `kore_rag_rag_backend` / `kore-rag-backend` |
| demo-ui | 未创建（等 ModeSwitch 预期状态确认） | UI Owner | 预留 `5171` / `kore_rag_demo_ui` / — |

端口与库名仅为预留；实际启用时改本表并与 `.env.local` 一致。`.env.local`、provider key、数据库 dump 一律不提交。

## 2. 已使用端口

无。本期所有验证在进程内完成，未启动 HTTP 服务。
