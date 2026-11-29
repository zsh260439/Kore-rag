# 执行日志（EXEC-LOG）

性质：本文件**只记录文档里没有的东西**—— 本期实际做了什么、偏离了什么、还缺什么。规则本身以 `docs/migration/` 为准，本文不复述，也不新增规则。

规则入口：`PRD.md`、`SPEC.md`（权威顺序见 SPEC §1）、`04` §14（停机条件）、`07` §5/§12（所有权与评审）、`CODEGEN_RULES.md`（编码约束）。

## 1 本期台账（2026-11-23）



| 阶段                    | 产物                                                                                                            | 证据                                                                            | 状态         |
| --------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ---------- |
| 仓库与开工包                | main + lane 分支（`docs/contracts`、`test/rag-contracts`、`feat/rag-core`）；`docs/migration/` 只读包                   | commit `5b3109c` 前                                                            | 完成         |
| 共享契约                  | `ExecutionMode`/`ProcessKind`/`RunOptions`/`RunSnapshot`/`RunPayload`/ 错误码                                    | MODE-001\~003                                                                 | 完成         |
| 检索核心                  | 9 个生产文件，无 `recovery-policy`                                                                                   | RAG-001\~007                                                                  | 完成         |
| 执行器与流                 | 执行器、事件写入器、队列、payload 映射、过程投影                                                                                  | RAG-008\~010、PROC-001\~006                                                    | 完成         |
| 评审修正                  | 16 项正确性缺陷                                                                                                     | `REVIEW-01.md`                                                                | 完成         |
| 纵向闭环                  | dots /template/stopped 三次 run + 回放一致                                                                          | `smoke/`                                                                      | 完成         |
| 新增控件预期稿               | 三状态 HTML + 截图 + 规格表                                                                                           | `docs/ui-expected/`                                                           | 待用户确认      |
| 客户端界面 T-17\~T-20      | 外壳 / 消息流 / 过程区 / 欢迎屏 / 输入区                                                                                    | `ui/*.png`、`TDD-RED-04..08`、`TDD-GREEN-05..07`                                | 完成         |
| DS4.1 代码审查收敛（本轮）      | `answer-tokens` 双函数合并为单遍解析器，删除补丁测试                                                                            | `TDD-RED-09.log`、`TDD-GREEN-08.log`                                           | 完成         |
| 自检 Agent 复查与零争议修复（本轮） | dev seed 下沉入口、删死参数 / 重复 token、解析器内联、去前端编造检索数字、注释不再裁决文档                                                        | `TDD-GREEN-09.log`                                                            | 完成         |
| SFC 结构约束 T-24（接管后）    | 18 个 Vue SFC 机械重排为 template→script→style；新增持续防回退测试                                                            | `TDD-RED-10.log`、`TDD-GREEN-10.log`、D-26                                      | 完成         |
| 契约与验证入口 T-25（接管后）     | direct 未检索质量计数改 null；真实空召回保留 0；空 template/reasoning phase=hidden；RunTrace 复用 RetrievalTrace；根 typecheck 覆盖三个包 | `TDD-RED-11.log`、`TDD-GREEN-11..14.log`                                       | 完成         |
| 侧栏视图与会话 T-21（本轮）      | 真实本地会话替代静态样例；搜索 / 新建 / 切换 / 删除 / 首问重命名；知识库 / 链路 / 评测空态骨架；评测台独立控制台壳                                            | `TDD-RED-12.log`、`TDD-GREEN-15..19.log`                                       | 完成         |
| T-23 预期稿与评估（本轮）       | err 终态预期稿（失败标签 + erbar，含无答案 / 有部分答案 /stopped 对照）；过程投影三态内核重复评估与 resolveProcessSlot 提案                          | `docs/ui-expected/err-terminal-expected.html`、`docs/evidence/T23-过程投影职责评估.md` | 已确认        |
| T-23 实施（本轮）           | share-type resolveProcessSlot 唯一内核；客户端 / 服务端接入；err 失败标签 + ErrorBar 真实 code/message/stage；PublicError 增 stage  | `TDD-RED-13.log`、`TDD-GREEN-20..23.log`                                       | 完成         |
| T-26 侧栏收起与设置（本轮） | 64px 轨道态收起 / 展开；设置 set 视图空态骨架；useSidebar 增 collapsed/toggleCollapsed                                              | `TDD-RED-14.log`、`TDD-GREEN-24..26.log`                                       | 完成         |
| 对话输入与消息交互 T-27\~T-29（本轮） | 会话级草稿持久化；Enter 组字/Shift/Alt 守卫与 autoGrow 180px；消息真实复制去角标 + toast 约 2.2s 自动关闭                                              | `TDD-RED-15.log`、`TDD-GREEN-27..28.log`                                       | 完成         |
| 前端交互+后端装配+真实PG T-30\~T-33/T-13/T-15（本轮） | 会话分组相对时间；消息流滚动锚定；推荐问题联动；useThread 接真实 run 流；HTTP 分层路由端口 3101；PgRetrievalPort 真实库集成                                              | `TDD-RED-16..20.log`、`TDD-GREEN-29..33.log`、`TDD-RED-B1..B3.log`、`TDD-GREEN-B1..B3.log`、`BACKEND-INTEGRATION.md`                                       | 完成         |
| HTTP / Nest 装配        | 已装配（T-13，D-29）：分层路由跑 node:http，端口 3101                                                                                                           | `BACKEND-INTEGRATION.md`                                                                             | 完成         |
| 真实 PG /pgvector       | 已集成（T-15，D-30）：PgRetrievalPort 真实库 4 用例通过；默认 HTTP 仍 fixture 并诚实标注                                                                                                           | `TDD-GREEN-B3.log`                                                                             | 完成         |
| 评测台两级导航与真实文档库（本轮） | 5 组一级 + 13 页二级页签按 `#kc-root` 还原；文档库 / 索引版本接真实 KB 端点（30 篇 / 30 chunks / kore-v1）；其余 11 页诚实空态；删除旧 `sections.ts` 第二事实源 | `TDD-RED-41.log`、`TDD-GREEN-41/42.log`、`docs/evidence/ui/console-eval-*.png`、`browser-acceptance.json` | 完成 |
| 真实 embedding 与语料（本轮） | 原项目 provider 迁移为 `llm/embedding`，1024 维真向量；原库 30 文档迁入 `kore`，`public` 61 行只读未改；CJK bigram 修复主问题 0 命中 | `REAL-EMBEDDING.md`、`REAL-CORPUS.md`、commit `97e3bff` | 完成 |
| 真实 LLM 生成（本轮） | `llm/provider` 流式 chat-completion，model/usage/耗时取 provider 真值；无 reasoning 不显示思考正文 | `REAL-LLM.md`、commit `97e3bff` | 完成 |
| 运行时持久化与 Console（本轮） | run/事件/附件落 PG（`chat/persistence`），修复首事件外键竞态；`knowledge` 模块与 `/api/console/stats` 真实聚合 | `REAL-PERSISTENCE.md`、`REAL-CONSOLE.md`、commit `97e3bff` | 完成 |
| 长连接流式与思考链（本轮） | NDJSON 长连接逐条推送 + 前端逐 delta；过程摘要/分段条/步骤列表按 Demo；KB 看板真实统计 | `REAL-STREAM.md`、`ui/browser-acceptance.json`、commit `97e3bff` | 完成 |
| 思考链正名与动画补齐（本轮） | 模板叙述改「检索小结」，仅真实 reasoning 称「深度思考」（D-33）；副标题中文化；无 ms 步骤按事件时间戳差计时；补呼吸/扫光/grid-rows 过渡 | 44 文件 304 用例、`ui/process-expanded.png`、commit `97e3bff` | 完成 |
| 评测域与 Console          | 未创建                                                                                                           | —                                                                             | 未开始        |

本轮收敛说明（不属规则，属事实）：`HEAD` 的 `bindRefPunctuation` 会把紧跟角标的中文标点（含 `，`）并入角标片段；合并重构不改变既有行为，只把两道工序合成一次遍历。上一轮合并时新写的测试把该处期望误写成 "逗号留在文本"，本轮按已提交基线纠正期望值，并**重跑有效 RED**（stub 返回整段文本，4 条真实断言失败，`TDD-RED-09.log`）后才 GREEN。这是修正未通过过的新测试，不是改已绿基线。验证结果：96/96 用例通过、`vue-tsc` 0 错、client `vite build` 成功。

环境备注：pnpm 11 不再读根 `package.json` 的 `pnpm.onlyBuiltDependencies`（该字段已在 `pnpm-workspace.yaml` 中存在），每次 `pnpm exec` 会打印 `ERR_PNPM_IGNORED_BUILDS` 与 install 警告；三条验证命令的退出码均为 0，警告不影响产物。本轮不改动依赖配置。

接管后验证补充：T-24 首次 RED 为 18 个真实 SFC 顺序断言失败；T-25 的 RED-11 为 3 个真实行为断言失败（direct 的 0 填充、reasoning 空态 dots、template 无叙述 dots）。随后新增 “真实空召回仍为 0” 回归保护；一次测试编辑漏闭合括号导致 transform/typecheck 失败，补齐后重跑，未将该语法失败计作有效 RED。最终 11 个测试文件 / 100 条用例通过，根 `pnpm typecheck` 退出 0，client build 成功，RAG dots/template/stopped smoke 与历史回放一致。smoke 自动重写的时间戳和 payload 噪声已撤回，外部 `TDD-GREEN-14.log` 保留本轮结果。

T-25 是既定 null 语义与文档类型的一致性修复，不是新指标：`retrievalAttempts=0`、`attempts=[]`、真实空召回的 0 均保留；只有 direct 下不适用的 `candidateLimit/candidateCount/recalled/kept/drops` 改为 null。`02` §5.2/§5.5 与 `apps/share-type/src/trace.ts` 已同步。

T-21 验证补充：RED-12 为 6 个真实侧栏行为断言失败；GREEN 后 12 个测试文件 / 107 条用例通过，根 `pnpm typecheck`、client build、RAG smoke 与历史回放一致。会话列表不再预置静态样例；知识库 / 链路追踪 / 评测台为空态骨架，不搬 Demo 假数据。`05` 新增 §8.5 侧栏验收口径。

T-23 验证补充：RED-13 为 5 个真实断言失败（三态内核 dots/template、err/stopped 通知）。实施后 14 个测试文件 / 114 条用例通过，根 typecheck、client build、RAG smoke 与回放一致。`resolveProcessSlot` 成为客户端 / 服务端共用三态内核；`PublicError.stage` 为真实阶段名，未知 null。err 终态按已确认预期稿呈现失败标签与 ErrorBar，stopped 行为保持。

T-27\~T-29 验证补充：RED-15 为 5 个真实断言失败（Enter 发送判定、角标清理、toast 生命周期、会话草稿）。实施后 17 个测试文件 / 126 条用例通过，根 typecheck、client build、RAG smoke 与回放一致。草稿挂在会话对象上，切换不丢；Composer 用 `shouldSendOnEnter` 排除输入法组字与 Shift/Alt，autoGrow 上限 180px 对齐 Demo；复制走真实剪贴板并去除 `[[n]]` 角标，toast 约 2.2s 自动关闭。重新生成 / 查看链路 / 反馈按钮仍待后端事件，不伪造语义。

T-30\~T-33 / T-13 / T-15 验证补充：整批由子 Agent 串行推进、Main 统一登记。最终 25 个测试文件 / 175 条用例通过，根 typecheck、client build、RAG smoke 与回放一致（提交 9a85899 / 5ebf385 / 65c2041）。HTTP 分层路由端口 3101（未引 Nest 运行时）；真实 PG localhost:5433/KoreAi（vector 0.8.2 / pg_search 0.24.1），隔离 schema kore_rag_test 自建自清理，public 既有数据未触碰。诚实标注：默认 HTTP 路径仍走 fixture 检索/生成/内存 RunTracker；PgRetrievalPort 已验证但未注入默认模块（缺真实 embedding provider/持久化）；流为终态后一次性回放；run 登记在进程内存重启丢失。复核发现项 F1 已修（65c2041）；F2（stop 空 catch 有降级理由）/F3（集成文档用例计数时点差）为非阻塞披露。待裁决：M3 推荐问题 Demo 点击即发送 vs 当前只填入（Main 按 PRD 1:1 恢复）；M2 回底按钮视觉归 T-11。

自检 Agent 复查结论（只读；全量文档 + 客户端 32 个文件 + 服务端 4 文件抽查）：



* **本轮已修**：`?thread=demo` 的 BOM 读取从产物组件下沉到 dev 入口（CODEGEN\_RULES § 二.4）；`TemplateThought` 未消费的 `streaming` prop 与 `--shadow-composer` 重复行删除；`parseAnswerParagraph` 的一次性 `pushText` wrapper 内联并显式判空串；fixture 里前端编造的 "12/4/3" 检索数字改为无数字文本（05 §6.2）；`theme.css` 注释不再自行判定 05 文档为旧值。96 用例全绿、`vue-tsc` 0 错、`vite build` 成功。

* **原列为「需用户裁决」，复核文档原文后撤回**：① 颜色基线 —— 00 §3 冲突优先级 2、PRD 第 200 行、D-03（用户已确认）均规定「以真实 HTML 最终 computed style 为准，不能只读取文件第一组 `.app` 规则，也不能用旧规格声明覆盖 HTML」，05 §3.1 锚点属专项附件，不构成与实测值并列的待选项；② `0` 计数 —— 00 第 171 行、06 §1.3 第 10 行、02 第 288 行、05 第 231 行均明确「无数据为 null/—，不得用 0 冒充」。两件都是文档已决事项，不再降级为未决，由 Agent 按文档执行；剩余动作是核对 `probe-demo.mjs` 是否量到最终层叠值并补 baseline diff，属自查，不需拍板。

* **T-23 剩余项**：`err` 终态无真实呈现（先出预期稿）；客户端展示三态与服务端时间线 phase 的职责是否重复仍需评估，不能为统一而统一。原 `run-payload` 重复空值防御、服务端 reasoning 未显式排除、direct 0 填充均已在 T-25 修复。

* **未采纳**：Composer / WelcomeView 的 arbitrary value 收进 `@theme` token —— 1:1 复刻语境下先确认再动（05 §3.1、§9.6），不擅自改已测量值。

* **确认合规**：无 `Array.isArray` / 运行时 `typeof` / `try-catch` / `!!` / `=== true` / 对常量与已初始化 ref 判空；无第二套组件库；ModeSwitch 未实施；停止 / 错误态不残留永久三点；客户端 `reasoning` 恒 hidden；RAG 路径无 Agent /recovery/ 二次检索 / 动态工具；纯逻辑文件均 < 400 行。

TDD 证据链：



| 项     | 值                                                                       |
| ----- | ----------------------------------------------------------------------- |
| RED   | commit `5b3109c`，33 条真实断言失败（非 import / 语法失败），日志 `TDD-RED-01.log`        |
| GREEN | commit `19010ba`、`897bc3f`，63 条通过 + typecheck 零错误，日志 `TDD-GREEN-02.log` |
| 规模    | 5 个测试文件 / 63 条用例；覆盖率未作本轮门槛（门槛见 SPEC §13 的 G-RAG-CORE）                   |

## 2 本期偏离（详见 `G0-决策记录.md` §3）



| 编号    | 偏离                                                      | 回滚成本                           |
| ----- | ------------------------------------------------------- | ------------------------------ |
| G0-N1 | 服务端只建领域层，暂不装 Nest HTTP/DI                               | 零；装配阶段加 controller/module，不改算法 |
| G0-N2 | 检索 SQL 以构造器 + 端口 fixture 验证，未连真实 PG                     | 零；P5 用同条件跑集成，构造器不重写            |
| G0-N3 | 客户端未创建（**已解除**：用户 2026-11-23 指令按模块搭前端骨架，T-17\~T-20 已落地） | 零；原判断时无 UI 代码                  |
| UI-SCORE-01 | 链路追踪命中分数条按列归一，不按绝对值换算宽度（RRF 约 0.016、BM25 可大于 1，绝对换算会让整列压成细线或溢出） | 零；只影响条宽，展示数值保持原样 |

## 3 未决（需用户决定，Agent 不取默认值）



1. ModeSwitch 形态三问：位置与形态（图标 + 文案 + 下拉 / 分段控件）、Agentic 锁定态视觉强度、长耗时提示放两处还是只放过程区。

2. D-25：RAG 固定 Web/mixed 是否批准；未批准前只做 KB-only，`web=true` 仅记录许可。

3. 证据需求（requirements）由谁产出；查询分析接入前 gate 只能判 “有无证据”。

4. 是否把 HTTP/Nest 装配提前到本期（当前按 G0-N1 延后）。

原第 5、6 项（颜色基线、`0` 计数）复核文档后撤回：文档已有裁决与明令禁止，不属于未决，依据见 §1 自检结论。

## 4 停机卡

出现下列任一情况，停止当前动作并请求确认；细节规则见对应章节，本文不重述。



| # | 触发条件                         | 详见                            |
| - | ---------------------------- | ----------------------------- |
| 1 | 要改双控件或三种过程状态语义               | `PRD` §4、`SPEC` §3.1          |
| 2 | 要改 Demo 既有布局 / 样式 / 交互       | `05` §1、§10.2                 |
| 3 | 要改共享事件、DB schema、十一项指标、上传上限  | `02` §8/§10、`06` §6、`G0-决策记录` |
| 4 | RAG 路径出现第二次检索、动态工具或 Agent 依赖 | `SPEC` §2、§10（MODE-004）       |
| 5 | 测试只能靠硬编码、假工具或改基线变绿           | `SPEC` §9.1、`07` §7.2         |
| 6 | 原源码事实与审计文档不一致                | `04` §14                      |
| 7 | 跨工作区所有权冲突或共享契约漂移             | `07` §5、§9                    |
| 8 | 需访问密钥、未授权目录或他人未提交改动          | `07` §12                      |

## 5 本文件的维护



* 每完成一个阶段追加一行台账；偏离与未决项变化时同步更新，不新建第二份记录。

* 规则变更写进 `docs/migration/` 对应文件，本文件只跟着改 “台账 / 偏离 / 未决”，不复制规则正文。
