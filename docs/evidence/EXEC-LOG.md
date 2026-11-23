# 执行日志（EXEC-LOG）

性质：本文件**只记录文档里没有的东西**——本期实际做了什么、偏离了什么、还缺什么。规则本身以 `docs/migration/` 为准，本文不复述，也不新增规则。

规则入口：`PRD.md`、`SPEC.md`（权威顺序见 SPEC §1）、`04` §14（停机条件）、`07` §5/§12（所有权与评审）、`CODEGEN_RULES.md`（编码约束）。

## 1 本期台账（2026-11-23）

| 阶段 | 产物 | 证据 | 状态 |
|---|---|---|---|
| 仓库与开工包 | main + lane 分支（`docs/contracts`、`test/rag-contracts`、`feat/rag-core`）；`docs/migration/` 只读包 | commit `5b3109c` 前 | 完成 |
| 共享契约 | `ExecutionMode`/`ProcessKind`/`RunOptions`/`RunSnapshot`/`RunPayload`/错误码 | MODE-001~003 | 完成 |
| 检索核心 | 9 个生产文件，无 `recovery-policy` | RAG-001~007 | 完成 |
| 执行器与流 | 执行器、事件写入器、队列、payload 映射、过程投影 | RAG-008~010、PROC-001~006 | 完成 |
| 评审修正 | 16 项正确性缺陷 | `REVIEW-01.md` | 完成 |
| 纵向闭环 | dots / template / stopped 三次 run + 回放一致 | `smoke/` | 完成 |
| 新增控件预期稿 | 三状态 HTML + 截图 + 规格表 | `docs/ui-expected/` | 待用户确认 |
| 客户端界面 T-17~T-20 | 外壳 / 消息流 / 过程区 / 欢迎屏 / 输入区 | `ui/*.png`、`TDD-RED-04..08`、`TDD-GREEN-05..07` | 完成 |
| DS4.1 代码审查收敛（本轮） | `answer-tokens` 双函数合并为单遍解析器，删除补丁测试 | `TDD-RED-09.log`、`TDD-GREEN-08.log` | 完成 |
| 自检 Agent 复查与零争议修复（本轮） | dev seed 下沉入口、删死参数/重复 token、解析器内联、去前端编造检索数字、注释不再裁决文档 | `TDD-GREEN-09.log` | 完成 |
| HTTP / Nest 装配 | 未创建 | — | 未开始（G0-N1） |
| 真实 PG / pgvector | 未执行 | — | 未开始（G0-N2） |
| 评测域与 Console | 未创建 | — | 未开始 |

本轮收敛说明（不属规则，属事实）：`HEAD` 的 `bindRefPunctuation` 会把紧跟角标的中文标点（含 `，`）并入角标片段；合并重构不改变既有行为，只把两道工序合成一次遍历。上一轮合并时新写的测试把该处期望误写成"逗号留在文本"，本轮按已提交基线纠正期望值，并**重跑有效 RED**（stub 返回整段文本，4 条真实断言失败，`TDD-RED-09.log`）后才 GREEN。这是修正未通过过的新测试，不是改已绿基线。验证结果：96/96 用例通过、`vue-tsc` 0 错、client `vite build` 成功。

环境备注：pnpm 11 不再读根 `package.json` 的 `pnpm.onlyBuiltDependencies`（该字段已在 `pnpm-workspace.yaml` 中存在），每次 `pnpm exec` 会打印 `ERR_PNPM_IGNORED_BUILDS` 与 install 警告；三条验证命令的退出码均为 0，警告不影响产物。本轮不改动依赖配置。

自检 Agent 复查结论（只读；全量文档 + 客户端 32 个文件 + 服务端 4 文件抽查）：

- **本轮已修**：`?thread=demo` 的 BOM 读取从产物组件下沉到 dev 入口（CODEGEN_RULES §二.4）；`TemplateThought` 未消费的 `streaming` prop 与 `--shadow-composer` 重复行删除；`parseAnswerParagraph` 的一次性 `pushText` wrapper 内联并显式判空串；fixture 里前端编造的"12/4/3"检索数字改为无数字文本（05 §6.2）；`theme.css` 注释不再自行判定 05 文档为旧值。96 用例全绿、`vue-tsc` 0 错、`vite build` 成功。
- **需用户裁决（停机卡 #2 / #3，已列入 §3 未决）**：`theme.css` 实测 token 与 05 §3.1 明文锚点差异；direct 路由 `retrieval=null` 时把候选计数写成 0 是否需改契约（06 §1.3）。
- **待收敛（T-23）**：`err` 终态无真实呈现（SPEC §5.2、PROC-003）；客户端三态 `dots/template/hidden` 与服务端 `phase` 六态两套状态机（02 §5.1、CODEGEN_RULES §二.1）；`run-payload.ts` 对同一 `retrieval|null` 连做 8 次 `?.`+`??`（§一.7）；服务端 `resolvePhase` 未显式排除 `reasoning`（SPEC §5.4）。
- **未采纳**：Composer / WelcomeView 的 arbitrary value 收进 `@theme` token —— 1:1 复刻语境下先确认再动（05 §3.1、§9.6），不擅自改已测量值。
- **确认合规**：无 `Array.isArray` / 运行时 `typeof` / `try-catch` / `!!` / `=== true` / 对常量与已初始化 ref 判空；无第二套组件库；ModeSwitch 未实施；停止/错误态不残留永久三点；客户端 `reasoning` 恒 hidden；RAG 路径无 Agent / recovery / 二次检索 / 动态工具；纯逻辑文件均 < 400 行。

TDD 证据链：

| 项 | 值 |
|---|---|
| RED | commit `5b3109c`，33 条真实断言失败（非 import/语法失败），日志 `TDD-RED-01.log` |
| GREEN | commit `19010ba`、`897bc3f`，63 条通过 + typecheck 零错误，日志 `TDD-GREEN-02.log` |
| 规模 | 5 个测试文件 / 63 条用例；覆盖率未作本轮门槛（门槛见 SPEC §13 的 G-RAG-CORE） |

## 2 本期偏离（详见 `G0-决策记录.md` §3）

| 编号 | 偏离 | 回滚成本 |
|---|---|---|
| G0-N1 | 服务端只建领域层，暂不装 Nest HTTP/DI | 零；装配阶段加 controller/module，不改算法 |
| G0-N2 | 检索 SQL 以构造器 + 端口 fixture 验证，未连真实 PG | 零；P5 用同条件跑集成，构造器不重写 |
| G0-N3 | 客户端未创建（**已解除**：用户 2026-11-23 指令按模块搭前端骨架，T-17~T-20 已落地） | 零；原判断时无 UI 代码 |

## 3 未决（需用户决定，Agent 不取默认值）

1. ModeSwitch 形态三问：位置与形态（图标+文案+下拉 / 分段控件）、Agentic 锁定态视觉强度、长耗时提示放两处还是只放过程区。
2. D-25：RAG 固定 Web/mixed 是否批准；未批准前只做 KB-only，`web=true` 仅记录许可。
3. 证据需求（requirements）由谁产出；查询分析接入前 gate 只能判“有无证据”。
4. 是否把 HTTP/Nest 装配提前到本期（当前按 G0-N1 延后）。
5. `theme.css` 的 1440×900 实测 token（bg `#faf9f6`、side `#fcfcf9`、line `#e5e9e4`、accent2 `#145f68`、r2 `8px`）与 05 §3.1 明文锚点（`#fbfbfc` / `#f6f7f9` / `#e9eaee` / 蓝 `#1f56d0` / `6px`）不一致，基线以哪份为准；裁决前不改动取值，需补 diff 与确认记录（停机卡 #2）。
6. direct 路由 `retrieval=null` 时候选/召回/保留计数写 `0` 是否改为 `null` / `—`（06 §1.3「不能用 0 补齐」）；若 02 §5.5 类型强制 number，须先出契约变更说明（停机卡 #3）。

## 4 停机卡

出现下列任一情况，停止当前动作并请求确认；细节规则见对应章节，本文不重述。

| # | 触发条件 | 详见 |
|---|---|---|
| 1 | 要改双控件或三种过程状态语义 | `PRD` §4、`SPEC` §3.1 |
| 2 | 要改 Demo 既有布局/样式/交互 | `05` §1、§10.2 |
| 3 | 要改共享事件、DB schema、十一项指标、上传上限 | `02` §8/§10、`06` §6、`G0-决策记录` |
| 4 | RAG 路径出现第二次检索、动态工具或 Agent 依赖 | `SPEC` §2、§10（MODE-004） |
| 5 | 测试只能靠硬编码、假工具或改基线变绿 | `SPEC` §9.1、`07` §7.2 |
| 6 | 原源码事实与审计文档不一致 | `04` §14 |
| 7 | 跨工作区所有权冲突或共享契约漂移 | `07` §5、§9 |
| 8 | 需访问密钥、未授权目录或他人未提交改动 | `07` §12 |

## 5 本文件的维护

- 每完成一个阶段追加一行台账；偏离与未决项变化时同步更新，不新建第二份记录。
- 规则变更写进 `docs/migration/` 对应文件，本文件只跟着改“台账/偏离/未决”，不复制规则正文。
