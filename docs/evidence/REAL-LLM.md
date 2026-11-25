# REAL-LLM 真实 LLM 生成实录（B 分区）

- 运行时间：2026-11-24T00:46:53+08:00（Asia/Shanghai）
- 分区：B 真实 LLM 生成；归属代码 `apps/server/src/modules/llm/**`（不含 `llm/embedding/**`）
- 结论：provider 已配置并完成一次真实生成；真实 model / usage / 延迟来自 provider 响应，未估算补齐。

## 1. 配置项（只记名称，不含值）

| 配置项 | 用途 | 来源 |
| --- | --- | --- |
| `LLM_API_KEY` | provider 鉴权密钥 | 环境变量 / 只读 env 文件，进程内读取，不打印、不入库、不提交 |
| `LLM_BASE_URL` | OpenAI 兼容接口地址 | 同上 |
| `LLM_MODEL` | 真实模型名 | 同上 |
| `LLM_TIMEOUT_MS` | 单轮调用超时（可选，缺省 10000ms） | 环境变量 |
| `LLM_MAX_TOKENS` | 输出上限（可选，缺省 1024） | 环境变量 |
| `KORE_PROVIDER_ENV_FILE` | 只读 env 文件路径兜底加载；`process.env` 显式注入优先于文件值 | 环境变量 |

- 密钥纪律：未把原项目 `.env.local` 复制进 kore-rag；未在代码、日志、证据文档中记录密钥值。
- 实录时通过 `KORE_PROVIDER_ENV_FILE` 只读引用原项目 env 文件；provider 家族为 DeepSeek（OpenAI 兼容），baseUrl 主机记为 `api.deepseek.com`，完整地址与密钥脱敏。

## 2. 实录样本

- 问题：「上传上限是多少」
- 证据输入：由本分区构造的单条 KB 片段（非真实检索结果）：
  - 文档名：上传规范.md；章节：容量限制
  - 内容：产品文档上传单文件上限为 50MB；超过上限需拆分后上传。
- 答案摘录（provider 真实输出，32 字符）：

```
产品文档上传单文件上限为 50MB；超过上限需拆分后上传。[1]
```

### 真实指标

| 指标 | 值 | 口径 |
| --- | --- | --- |
| model | `deepseek-flash` | 取 provider 响应模型名，缺省回退配置模型名 |
| usage.input | 238 | provider `prompt_tokens`，source=`provider` |
| usage.output | 20 | provider `completion_tokens` |
| usage.total | 258 | provider `total_tokens` |
| ttftMs | 587 | 首个真实 answer 片段相对生成起点的本地测量值 |
| genMs | 838 | 生成起点到 provider 完成的本地测量值 |
| chunks | 20 | 收到的真实 answer 片段数 |
| chars | 32 | 最终答案 Unicode code point 数 |
| reasoningChars | 0 | 见 §4：本次无真实 reasoning 输出 |

> 第二次复测：ttftMs=568、genMs=838、chunks=20、chars=32、usage 同为 238/20/258；延迟为本地测量，受网络与排队影响，单次值不作 SLA。

## 3. 默认 / 降级选择逻辑

`LlmService.generatorFor(source)`：

| 入参 | 选择 |
| --- | --- |
| `source='fixture'` | fixture 脚本生成器（model=`fixture-llm`，脚本 usage，仅显式回退） |
| `source='extractive'` | 抽取式生成器（model=`extractive-evidence`，本地片段拼装，标注未调用大模型，usage 全 null / source=`unknown`） |
| `source='real'` | 真实 provider 生成器 |
| 缺省（null/undefined） | provider 已配置 → real；未配置 → 诚实降级 extractive |

- provider 未配置（缺 apiKey 或 model）：不进入真实生成器；缺省路径落抽取式，不发起静默真实调用。
- provider 失败（HTTP 非 2xx / 超时 / 网络错误）：生成器向上抛错，由执行器落 err 终态；不静默成功、不编造答案或 usage。
- provider 返回空正文：按空答案失败（`llm_empty_answer`），不兜底编造。
- 中止：尊重外部 `AbortSignal`，返回 `aborted=true` 并保留已输出文本；中止路径 usage 诚实置 `unknown`。

## 4. 真实 reasoning 透出结论

- 客户端解析 `reasoning_content`（DeepSeek）与通用 `reasoning` 两种字段名；有真实片段时逐段回调并聚合到 `GenerateResult.reasoning`，无则该字段省略。
- 本次实录 `reasoningChars=0`：响应未携带真实思考字段，结果不带 reasoning，前端不显示思考正文。
- 按原项目问答契约，请求体显式关闭模型思考（`thinking: { type: 'disabled' }`），避免推理型模型把 token 花在 reasoning 而正文为空。
- 禁止事项：未用模板生成「已理解 / 已覆盖」等假思考；无真实模型节点输出时，过程正文只能来自 `process.narrative`（真实 span+facts）。

### 端口扩展（向后兼容，待 D 对接）

- `GenerateResult` 新增可选字段 `reasoning?: string`；既有生成器不受影响，缺省省略。
- 当前执行器只把 `answer.delta` 投影到事件流；`reasoning` 尚未进入 `reasoning.delta` 事件 / RunTrace payload。该事件链路归 D（流式/前端）与 C（持久化/端点）对接，本分区未改执行器事件投影。

## 5. 测试与类型检查

- 定向单测：`apps/server/tests/llm.provider-real-generator.test.ts`，16 用例（mock 环境 15 通过；真实 provider 用例 guard-skip，无密钥环境不阻塞全量）。
  - 覆盖：SSE 逐片段回调、非流式 JSON 回填、真实 usage 映射、HTTP 失败抛错、外部中止透传、未配置拒绝、空问题拒绝、空答案失败、中止保留部分文本、service 默认/降级选择、reasoning 透出与空 reasoning 省略。
- 回归：`llm.extractive-generator.test.ts` 11 通过；`architecture.test.ts` 5 通过；`architecture.module-layout.test.ts` 5 通过。
- server tsc：本分区新增/改动文件 0 类型错误。仓库内并行在途文件存在未决类型错误（C：`chat/chat.controller.ts`、`chat/history-read-model.ts`；A：`llm/embedding/http-embedding-port.ts`），不归本分区处理，未改动他人代码。

## 6. 诚实缺口与未消除项

- **装配接线未切**：`chat.module` 真实执行器当前仍引用 `extractiveGenerator`；llm 工厂已暴露 `realGenerator` / `defaultGenerator`，默认 real 的执行器接线在 C 分区 chat 边界，本轮按边界未改 `chat.module`。
- **证据输入为构造片段**：实录未走真实 PG 检索链路；端到端真实 KB → 真实生成需待检索（A/S1）与装配接线（C）汇合后复测。
- **无真实 embedding provider**：向量通道仍空返回（A 分区边界）。
- **reasoning 事件链路未通**：见 §4，待 D/C 对接；当前即使 provider 返回 reasoning，也只停留在生成结果对象，未进入持久化事件与前端思考区。
- **流式事件推送**：本分区只保证 `onDelta` 真实逐片段回调；长连接推送归 D 分区。
- 单次延迟（ttft/genMs）受本机网络与 provider 排队影响，仅作实录记录，不作为性能基线。
