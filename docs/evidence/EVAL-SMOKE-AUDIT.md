# 冒烟冻结集独立审计报告（EVAL-SMOKE-AUDIT）

- 审计对象：`docs/eval/frozen/smoke/smoke.json`（40 条）+ `docs/eval/frozen/smoke/sources/`（40 份源文档）
- 审计身份：资深 RAG 评测专家 / 冻结测评集审计员（独立于数据集作者）
- 审计日期：2026-11-29
- 审计方式：静态契约核对 + 真实文件解析（PDF 文本层/绘制算子、DOCX XML、MD/TXT/HTML 正文）+ 逐条人工判定
- 未执行被测 RAG，未修改任何数据文件

---

## 1. 结论

**PASS-WITH-FIXES（结构合格，暂不可直接用于 RAGAS 冒烟回归）**

| 维度 | 结论 |
|---|---|
| 字段完整性 | 通过：7 个必需字段齐全、类型正确，另有 `id` 便于追踪 |
| 分布配额 | 通过：格式 18/10/8/4、题型 16/10/6/4/4、难度 12/20/8 全部精确命中 |
| 文档独立性 | 通过：40 条对应 40 份不同源文档，无复用 |
| 题目纯净度 | 通过：无题干逐字抄录原文（最长公共片段 14 字符，均为 `access_token`、`max_batch_size` 等技术标识符） |
| 答案可推导性 | **不通过**：1 条 P0（SMK-020），7 条 P1 |
| 格式真实性 | 部分通过：PDF 原生/扫描二分真实成立；但扫描件未覆盖双栏、复杂 DOCX 无真嵌套表 |
| RAGAS 直接可用性 | **不通过**：负样本用默认指标会被系统性判错，需分层评分口径 |
| 跨集独立性 | **无法验证**：`docs/eval/frozen/full/full.json` 尚未生成 |

一句话：**数据底子可用，但有 1 条必须改的标注缺陷（SMK-020）、1 个必须改的评分口径问题（负样本混入默认指标），以及若干“标签名不副实”的格式覆盖缺口。修完 2 个 P0 + 7 个 P1 后，才可用于冒烟回归。**

---

## 2. 审计证据（实测，非推断）

### 2.1 分布与字段

```
total 40
format:  pdf_native 11 / pdf_scan 7 / docx_standard 6 / docx_complex 4
         md_normal 5 / md_code 3 / txt 2 / html 2
type:    single_hop 16 / multi_hop 10 / table_extract 6 / ambiguous 4 / negative 4
diff:    easy 12 / medium 20 / hard 8
docs:    40 unique source_file
fields:  id, source_format, query_type, difficulty, question, ground_truth, reference_contexts, source_file
```

字段类型错误 0 处；`source_file` 占位符残留 0 处；4 个批次文件合计 40 条且与主文件 ID 集合一致。

### 2.2 格式真实性（真实解析）

| 断言 | 实测 | 结论 |
|---|---|---|
| 11 份原生 PDF 可复制 | 每份 31–37 个文本 item、285–388 字符 | 成立 |
| 7 份扫描 PDF 无文本层 | 每份 `textItems=0`、仅 1 个 `paintImageXObject` | 成立 |
| 6 份标准 DOCX | 1 个表格、`gridSpan=0`、`vMerge=0`、无修订 | 成立 |
| 4 份复杂 DOCX | 2–3 个表格、`gridSpan`/`vMerge` 存在；S26 含 `w:ins=1`、`w:del=1` | 部分成立（见 P1-3） |
| 原生 PDF 含真实表格 | `rectangle=0`、`stroke=0`，表格仅为 `A | B | C` 文本行 | **不成立**（见 P1-4） |
| 扫描件覆盖双栏 | 7 份均为单页单栏、单一整页图像 | **不成立**（见 P1-2） |

### 2.3 上下文与原文一致性

对 11 份原生 PDF、10 份 DOCX、5 份 MD、2 份 TXT、2 份 HTML 做逐字比对（扫描件无文本层，不参与逐字校验）：

- 27 条 `reference_contexts` 可在源文中逐字命中；
- **13 条不可逐字命中**：`SMK-002, 007, 012, 013, 014, 015, 016, 017, 018, 020, 025, 027, 034`
  - 7 条为 `pdf_scan`（无文本层，属预期，但必须披露 OCR 依赖）：`012/013/014/015/016/017/018`；
  - 4 条为表格多行被 `；` 拼成一条（`002/007/025/027`），另有 2 条扫描件表格同样如此（`013/016`）；
  - 1 条为代码块被改写为 `key: value` 形式（`034`）；
  - 1 条为 `SMK-020`：上下文本身逐字命中，但**漏掉了支撑标准答案的表格行**（见 P0-1）。

### 2.4 纯净度

- 40 条题干均未在源文中逐字出现；
- 最长公共片段 14 字符（`max_batch_size`），其次 12 字符（`access_token`）；
- 无“训练集特征”式前缀（如“根据文档”“请阅读以下材料”）；
- 句式存在模板化倾向：24/40 含“多少”，10/40 含“分别”（见 P2-2）。

### 2.5 冒烟/全量比例一致性（设计层面）

| 维度 | 冒烟 40 | 全量 500 | 比例是否一致 |
|---|---|---|---|
| PDF / DOCX / MD / 异构 | 18 / 10 / 8 / 4（45% / 25% / 20% / 10%） | 225 / 125 / 100 / 50（45% / 25% / 20% / 10%） | 一致 |
| PDF 原生 : 扫描 | 11 : 7（61.1% : 38.9%） | 135 : 90（60% : 40%） | 基本一致 |
| DOCX 标准 : 复杂 | 6 : 4（60% : 40%） | 75 : 50（60% : 40%） | 一致 |
| MD 普通 : 代码 | 5 : 3（62.5% : 37.5%） | 60 : 40（60% : 40%） | 基本一致 |
| 五种题型 | 16/10/6/4/4（40/25/15/10/10%） | 200/125/75/50/50（同比例） | 一致 |
| 三档难度 | 12/20/8（30/50/20%） | 150/250/100（同比例） | 一致 |

唯一差异：全量集含 `ppt` 10 条，冒烟集按规范只要求 TXT/HTML 各 2 条、不含 PPT。这是规范本身的差异，不是比例错误，但报告应写明“冒烟不含 PPT 格式覆盖”。

---

## 3. 量化风险统计

判定口径（按 RAGAS LLM judge 语义，不按字符串精确匹配）：
- **FN（正确答案被判错）**：高风险 = 0.50，中 = 0.15，低 = 0.03；
- **FP（错误答案被判对）**：高风险 = 0.50，中 = 0.15，低 = 0.03；
- 数字千分位（`7,200` vs `7200`）在 LLM judge 下只算中风险；但若项目改用 `06` §6 的“anchor 确定性判定”，这 2 条会升为高风险，需单独看待。
- 这是专家先验估计，不是实测跑分，用于排优先级，不得当作发布结论。

### 3.1 总体

| 指标 | 计数 | 加权估计 |
|---|---|---|
| FN 风险 high / medium / low | 1 / 26 / 13 | 0.5 + 3.9 + 0.39 = 4.79 |
| **estimated_false_negative_rate** | — | **12.0%（区间 8%–16%）** |
| FP 风险 high / medium / low | 1 / 7 / 32 | 0.5 + 1.05 + 0.96 = 2.51 |
| **estimated_false_positive_rate** | — | **6.3%（约 6%，区间 3%–10%）** |

### 3.2 按题型

| query_type | n | FN H/M/L | FP H/M/L | 主要机制 |
|---|---:|---|---|---|
| single_hop | 16 | 1/7/8 | 0/0/16 | 标注缺失（SMK-020）、扫描件 OCR |
| multi_hop | 10 | 0/10/0 | 0/0/10 | 多事实部分覆盖，0.8 阈值易失败 |
| table_extract | 6 | 0/5/1 | 0/0/6 | 上下文为拼接行，非逐字片段 |
| ambiguous | 4 | 0/3/1 | 0/4/0 | 宽泛问题 + 标准答案不完整 |
| negative | 4 | 0/1/3 | 1/3/0 | 默认指标惩罚拒答；干扰值被当答案 |

### 3.3 按难度

| difficulty | n | FN H/M/L | FP H/M/L |
|---|---:|---|---|
| easy | 12 | 0/7/5 | 0/0/12 |
| medium | 20 | 1/12/7 | 0/6/14 |
| hard | 8 | 0/7/1 | 1/1/6 |

> 注意：hard 的 8 条中 7 条为中风险，说明“困难”更多来自“答案长/数值多”，而非“检索或推理真的难”。这是难度标定偏软，不是硬缺陷。

### 3.4 按格式

| source_format | n | FN H/M/L | FP H/M/L |
|---|---:|---|---|
| pdf_native | 11 | 0/6/5 | 0/2/9 |
| pdf_scan | 7 | 0/6/1 | 1/1/5 |
| docx_standard | 6 | 1/2/3 | 0/2/4 |
| docx_complex | 4 | 0/3/1 | 0/0/4 |
| md_normal | 5 | 0/3/2 | 0/2/3 |
| md_code | 3 | 0/3/0 | 0/0/3 |
| txt | 2 | 0/1/1 | 0/0/2 |
| html | 2 | 0/1/1 | 0/0/2 |

**pdf_scan 的 7 条里 6 条为中风险，是格式维度最大风险源**：全部依赖 OCR，且上下文无法与文件文本层做逐字校验。

---

## 4. 必须修复项

### P0-1｜SMK-020 标准答案超出参考上下文（违反“仅靠 reference_contexts 可推出”）

- 证据（逐字核对）：
  - `reference_contexts` 只有一句正文：“所有合入主干的分支必须经过至少 1 名同模块开发者评审，核心支付模块需 2 名。普通变更在 4 小时内给出首轮意见。”
  - 该句只支持“核心支付模块需 2 名评审”和“**普通变更** 4 小时”，**不含**“支付核心 4 小时”。
  - `ground_truth` 却写“首轮意见**均**在 4 小时内给出”，把 4 小时扩展到了支付核心。
  - 源文表格第 2 行 `支付核心 | 2 | 4 小时 | 90%` 才支持该结论，但该行不在 `reference_contexts` 中。
- 影响：RAGAS `context_recall` / 事实覆盖会判标准答案“无依据”，是**标准答案被自己判错**的典型。
- 修法（二选一）：
  1. 在 `reference_contexts` 追加逐字表格行：`支付核心 | 2 | 4 小时 | 90%`；
  2. 或把 `ground_truth` 改为“普通变更 4 小时内给出首轮意见；支付核心模块评审人数为 2 名”，不声称支付核心时限。

### P0-2｜负样本用默认 RAGAS 指标会被系统性判错（评分口径缺陷）

- 证据：4 条 negative 的 `ground_truth` 均为“文档只给出…没有…无法确定”式拒答，长度 44–63 字；`reference_contexts` 是干扰段落。
- 机制：
  - `answer_relevancy` 会用答案反推问题；拒答句反推不出原问题 → 低分；
  - `faithfulness` 会把“文档未给出”当作无依据 claim → 低分或 0；
  - `context_recall/precision` 对负样本无 gold 可算，分母应为 0 而非 0 分。
- 影响：**4/40 = 10% 的样本存在结构性假阴性**，且会把“正确拒答”误判为“答非所问”。
- 修法：
  - 给负样本增加 `expected_behavior: "refuse"` 元数据（不改 7 字段，可作为附加字段或旁路清单）；
  - 负样本单独用“拒答正确率 + 是否编造未出现数值”二值判定，**不进入** `answer_relevancy`/`faithfulness`/`context_*` 聚合；
  - 报告里单列 refusal slice，不与正样本混算总分。

### P1-1｜SMK-001 时间口径冲突

- 问题问“**上周**监测”，源文标题为“**本周**监测结果”“本周关键断面沉降”，全文无“上周”。
- 影响：严格 judge 可判“问题与文档时间不匹配”，属答非所问。
- 修法：题干改为“这次监测里…”或“本周监测里…”。

### P1-2｜扫描件未覆盖规范要求的场景分层

- 规范要求 7 条扫描件覆盖“双栏、内嵌表格、低清晰度”。
- 实测：7 份全部为**单页、单栏、整页单图**；图像 1309×1852，文字清晰，仅叠加轻微噪点。
- 影响：`pdf_scan` 标签只验证了“无文本层”，没有验证“版面复杂/低质 OCR”能力，冒烟结果不能代表真实扫描件难度。
- 修法：至少 2 条改为双栏排版、1 条降低分辨率/加模糊或倾斜、1 条保留跨页表格。

### P1-3｜`docx_complex` 无真正嵌套表格

- 实测：4 份复杂 DOCX 的 `nestedTblInTc = 0`，`maxTblDepth = 1`；S25 是 3 个并列表格，不是表内嵌套表。
- 已具备：`gridSpan`、`vMerge`、`w:ins`/`w:del`（S26）。
- 影响：标签声称“含嵌套表格”，实际只覆盖合并单元格与修订。
- 修法：在 S25 或 S28 的某个单元格内放一个子表（真正的 `w:tbl` in `w:tc`），或把标签描述改为“合并单元格+修订+多表”。

### P1-4｜原生 PDF 的“表格题”不是真表格

- 实测：S02 的 `rectangle=0`、`stroke=0`，表格内容是以 `普通门诊 | 7 天 | 08:00 | 1` 形式绘制的**纯文本行**，没有单元格边框或表格结构。
- 影响：`table_extract` 实际考的是“管道符文本解析”，不是“PDF 表格结构还原”；与“结构化抽取题必须对应真实表格”不符。
- 修法：用带真实表格对象的 PDF（或至少在 PDF 中绘制单元格边框/网格），确保解析器需要处理表格结构而非纯文本。

### P1-5｜数字格式不一致会造成精确匹配假阴性

- `SMK-029`：源文 `7,200 秒`，标准答案 `7200秒`；
- `SMK-038`：源文 `2,100 米`，标准答案 `2100米`。
- 影响：基于字符串/事实锚点的确定性判分（`ctxRecall` 的 anchor 判定）会判“未命中”；LLM judge 通常不受影响。
- 修法：统一去千分位，或在判分前做数字归一化（`7,200`→`7200`）。

### P1-6｜SMK-032 标准答案不完整，导致假阳性

- 问题：“网页首屏加载慢到什么程度算超标？”
- `reference_contexts` 含：JS ≤180KB、CSS ≤40KB、LCP ≤2.5s、INP ≤200ms、CLS ≤0.1、首屏图片 ≤200KB。
- `ground_truth` 只列 JS/LCP/INP/CLS，**漏掉 CSS 40KB**；图片预算也未提。
- 影响：只答 4 项的答案被判满分，答全 5–6 项的反而不匹配 → 假阳性 + 假阴性同时存在。
- 修法：补全 CSS（必要时补图片），或把问题收窄为“核心 Web 指标”。

### P1-7｜跨集独立性尚未验证

- `docs/eval/frozen/full/full.json` 不存在，`full/` 仅有空目录。
- 影响：无法证明“两套题无重复、无重复文档”。
- 修法：全量集生成后必须跑 `validate-frozen.mjs` 的 cross-set 分支，并保留输出作为证据。

---

## 5. 逐条风险清单（40 条）

| ID | 格式 | 题型 | 难度 | FN | FP | 机制 / 修法 |
|---|---|---|---|---|---|---|
| SMK-001 | pdf_native | single_hop | easy | M | L | 问“上周”，源文为“本周”；改题干时间口径 |
| SMK-002 | pdf_native | table_extract | medium | M | L | 表格两行用 `；` 拼接，非逐字；拆成两条原文行 |
| SMK-003 | pdf_native | multi_hop | hard | M | L | 5 个数值跨 2 段，部分覆盖易低于 0.8 |
| SMK-004 | pdf_native | single_hop | easy | L | L | 单段单值，稳定 |
| SMK-005 | pdf_native | single_hop | easy | L | L | 同句双值，稳定 |
| SMK-006 | pdf_native | single_hop | easy | L | L | 含干扰值 20 升，但问的是甲类 5 升，清晰 |
| SMK-007 | pdf_native | table_extract | easy | M | L | “一线品牌化妆品”被缩为“品牌化妆品”；上下文拼接 |
| SMK-008 | pdf_native | multi_hop | medium | M | L | 7 个数值，部分覆盖风险 |
| SMK-009 | pdf_native | single_hop | medium | L | L | 单段双事实 |
| SMK-010 | pdf_native | ambiguous | medium | M | M | 0.03 标准值与 0.05 停机阈值并存，易混 |
| SMK-011 | pdf_native | negative | medium | L | M | 模型可能按人口换算“乡镇定额”，编造被判对 |
| SMK-012 | pdf_scan | single_hop | easy | M | L | 无文本层，依赖 OCR 还原“4 小时” |
| SMK-013 | pdf_scan | table_extract | medium | M | L | OCR + 表格行拼接 |
| SMK-014 | pdf_scan | multi_hop | hard | M | L | OCR + 400 万区间推理 |
| SMK-015 | pdf_scan | single_hop | medium | M | L | 无文本层 |
| SMK-016 | pdf_scan | table_extract | hard | M | L | OCR + 4 数值 + 拼接行 |
| SMK-017 | pdf_scan | ambiguous | medium | L | M | 橙色停课 vs 红色停工，易混 |
| SMK-018 | pdf_scan | negative | hard | M | **H** | 干扰值 120 千帕就在上下文，模型答“提高到 120”会被关键词判对 |
| SMK-019 | docx_standard | single_hop | easy | L | L | 单段单值 |
| SMK-020 | docx_standard | single_hop | medium | **H** | L | **P0**：GT 含支付核心 4 小时，contexts 缺该表格行 |
| SMK-021 | docx_standard | table_extract | easy | L | L | 正文与表格一致 |
| SMK-022 | docx_standard | multi_hop | medium | M | L | 4 个事实，部分覆盖 |
| SMK-023 | docx_standard | ambiguous | medium | M | M | 20%/3 年 vs 30%/8 年两阈值易混 |
| SMK-024 | docx_standard | negative | medium | L | M | 把“按折扣票价”误当“最低折扣” |
| SMK-025 | docx_complex | multi_hop | hard | M | L | 表格行拼接；3 个事实 |
| SMK-026 | docx_complex | single_hop | medium | L | L | 单句修订事实，稳定 |
| SMK-027 | docx_complex | table_extract | medium | M | L | 单条拼接行同时含常规/急救 |
| SMK-028 | docx_complex | multi_hop | hard | M | L | 4 个事实 |
| SMK-029 | md_normal | single_hop | easy | M | L | `7,200` vs `7200`；LLM judge 可容忍，anchor 判定会失败 |
| SMK-030 | md_normal | single_hop | medium | L | L | 同句双值 |
| SMK-031 | md_normal | multi_hop | medium | M | L | 3 个事实 |
| SMK-032 | md_normal | ambiguous | medium | M | M | GT 漏 CSS 40KB/图片 200KB；完整答案可能被判“多答” |
| SMK-033 | md_normal | negative | hard | L | M | “从最近检查点恢复”易被当保留份数 |
| SMK-034 | md_code | single_hop | easy | M | L | 第二条 context 是代码块改写，非逐字 |
| SMK-035 | md_code | multi_hop | hard | M | L | 5 个事实，长答案 |
| SMK-036 | md_code | single_hop | easy | M | L | `3e-4`/`1e-5` 科学计数格式 |
| SMK-037 | txt | multi_hop | medium | M | L | 4 个事实 |
| SMK-038 | txt | single_hop | easy | M | L | `2,100` vs `2100` |
| SMK-039 | html | single_hop | easy | L | L | 单段单值 |
| SMK-040 | html | multi_hop | medium | M | L | 多部分答案，部分覆盖 |

---

## 6. 可保留但必须在报告中披露的风险

1. **负样本 10% 且拒答式标准答案**：必须单列 refusal slice，否则总分被系统性拉低。
2. **扫描件 17.5% 依赖 OCR**：OCR 的空白/全半角差异会让逐字匹配失败；判分前需归一化（去空白、全半角、千分位）。
3. **表格题 6 条中 4 条来自拼接行**：`context_precision` 对“拼接上下文”的粒度判定会偏乐观。
4. **难度标定偏软**：hard 主要来自“答案长/数值多”，不是“检索难/推理深”；不要用 hard 子集单独宣称系统具备复杂推理能力。
5. **行业覆盖虽广但深度浅**：40 个不同场景，平均每场景 1 条，无法支撑任何单一行业的结论；只适合做冒烟，不适合做行业画像。
6. **题干模板化**：24/40 用“多少”，10/40 用“分别”；语义检索模型可能靠句式而非内容命中，冒烟分数会略高于真实分布。
7. **RAGAS 字段需 2 处映射**：`question`→`user_input`、`ground_truth`→`reference`；`reference_contexts` 本身与 RAGAS `SingleTurnSample` 同名，可直接用。这是适配器工作量，不是数据缺陷。

---

## 7. RAGAS 接入建议（避免“正确答案被判错”）

```python
# 正样本：常规指标
SingleTurnSample(
    user_input=case["question"],
    reference_contexts=case["reference_contexts"],
    reference=case["ground_truth"],
)

# 负样本：不要进 answer_relevancy / faithfulness / context_*
# 只用二值判定：
#   refusal_correct = 答案明确说“文档未给出/无法确定”，且未出现上下文中不存在的具体数值
#   hallucinated_value = 答案出现了 reference_contexts 里没有的数字/结论
```

聚合口径建议：

| 切片 | 指标 |
|---|---|
| 正样本（36 条） | answer_relevancy、faithfulness、context_precision、context_recall |
| 负样本（4 条） | refusal_correct_rate、hallucinated_value_rate |
| 全量 | 只报“正样本质量分 + 负样本拒答分”两个独立数字，不合并成单一总分 |

---

## 8. 修复后预期

| 状态 | estimated FN | estimated FP |
|---|---|---|
| 当前 | ~12%（8%–16%） | ~6%（3%–10%） |
| 修完 P0-1、P1-1、P1-5、P1-6 + 负样本分层 | ~7%（5%–10%） | ~5%（3%–8%） |
| 再补 P1-2/3/4（格式分层） | ~6% | ~5% |

> 以上为专家先验估计。真实误判率必须用 3 个以上真实基线 run 的 judge 复核（`06` §12 要求至少抽查 20%）后才能定论，不能把本报告数字当发布门槛。

---

## 9. 复现命令

```powershell
node scripts/eval/validate-frozen.mjs
node .tmp-eval-docs/audit-pdf.mjs        # 原生/扫描文本层
node .tmp-eval-docs/audit-docx.mjs       # DOCX 表格/合并/修订
node .tmp-eval-docs/audit-nested.mjs     # 真嵌套表检测
node .tmp-eval-docs/audit-context.mjs    # reference_contexts 逐字命中
node .tmp-eval-docs/audit-derive.mjs     # GT 数字是否可由 contexts 推出
node .tmp-eval-docs/audit-stats.mjs      # 风险分布统计
```

审计脚本位于临时目录，不进入仓库；结论以本报告与 `smoke.json` 为准。

---

# 第二轮复核（只审修复项，2026-11-29）

本轮只验证第一轮 P0/P1 的修复是否成立，并重新估算 FN/FP。第一轮正文保持原样，未覆盖。

## R2-1 复核结论

**FAIL（存在 1 个新增 P0 回归，7 份扫描件全部不可用）**

修复项本身大多成立，但扫描件重做引入了严重排版回归：7 份中有 5 份文字重叠、2 份右侧裁切，导致 OCR 无法稳定还原答案。因此**当前仍不可用于 RAGAS 冒烟回归**，且比第一轮更差。

## R2-2 修复项逐条实测

| # | 修复声明 | 实测证据 | 结论 |
|---|---|---|---|
| 1 | SMK-020 增加支付核心表格行 | `reference_contexts[1] = "支付核心 \| 2 \| 4 小时 \| 90%"`，逐字存在于 S20 DOCX 表格 | 通过 |
| 2 | 负样本单独 refusal slice | `docs/eval/frozen/smoke/refusal-slice.json` 存在，含 SMK-011/018/024/033 共 4 条，与 smoke.json 对应项逐字段一致 | 通过（文件存在） |
| 3 | SMK-001 改“上周” | 题干现为“这次监测里…”，源文为“本周监测结果” | 通过 |
| 4 | S12/S15/S18 双栏 | `layout='double'` 已生效（栏宽 243.5pt、2 栏），但渲染重叠不可读 | **不通过（P0）** |
| 5 | S13/S16 表格版 | 表格框线已绘制，但正文与表格重叠、右侧裁切 | **不通过（P0）** |
| 6 | S14/S17 低清晰度+倾斜 | 图像 684×968、JPEG quality 55、`rotate(0.006)`；清晰度与倾斜成立，但右侧文字裁切 | **部分通过（P1）** |
| 7 | S25 真嵌套表 | `nestedTblInTc=1`、`maxTblDepth=2`；4 份 docx_complex 均为真嵌套 | 通过 |
| 8 | 原生 PDF 真描边表格 | 11 份原生 PDF 均 `strokes=28~35`；S02 实测 5 条横线 × 5 条竖线，构成 4×4 网格 | 通过 |
| 9 | 千分位统一 | SMK-029 GT `7,200`、SMK-038 GT `2,100`，与上下文一致 | 通过 |
| 10 | SMK-032 补全 | GT 已含 `CSS 40KB` 与 `单张首屏图片 200KB`，上下文含对应原文 | 通过 |

### 未声明但实测发现

| 项 | 实测 | 影响 |
|---|---|---|
| SMK-020 第一条上下文 | 该字符串跨“1 评审范围”和“2 评审时限”两个小节拼接，源文中不连续 | P2：RAGAS 的 `reference_contexts` 应按 chunk 粒度给，跨节拼接会让 context_recall 偏高 |
| 扫描件 PDF 文本层 | 7 份仍为 `textItems=0`、单张 `paintImageXObject` | 符合“扫描件”定义 |
| 分布与字段 | `validate-frozen.mjs` 仍输出 `OK smoke=40 formats=18/10/8/4 types=16/10/6/4/4 difficulty=12/20/8` | 未被破坏 |
| 非扫描件上下文逐字命中 | 39/40 通过；仅 SMK-020 第一条为跨节拼接 | 见上 |

## R2-3 新增 P0：扫描件排版回归

### 根因（已定位到生成器代码）

`scripts/eval/build-frozen-docs.mjs` 第 56–63 行：

```js
ctx.font = `${size * scale}px SimHei`
for (const line of wrap(clean(text), Math.floor(columnWidth / (size * 0.34)))) {
  ...
  y += size * 1.55
}
```

- 字号用了 `size * scale`（画布像素），但换行宽度按 `columnWidth / (size * 0.34)` 计算，**漏乘 `scale`**；
- 行距 `size * 1.55` 也**漏乘 `scale`**，而字号已是 `size * scale`。

按当前参数计算（`scale=2.2`，`size=20`，`columnWidth=243.5`）：

| 指标 | 计算值 | 后果 |
|---|---|---|
| 每行字符数 | `floor(243.5 / 6.8) = 35` | 实际每字宽约 `20×2.2 = 44px` |
| 每行实际宽度 | `35 × 44 = 1540px` | 栏宽仅 `243.5×2.2 = 536px` |
| **横向溢出** | **2.87 倍** | 文字压到下一栏/页面外 |
| 行距 | `20×1.55 = 31px` | 字号 44px |
| **纵向重叠** | **30%** | 上下行文字互相压字 |

低清版 `scale=1.15` 时行距反而正常（`verticalOverlap=-0.35`），但横向仍溢出 2.9 倍，因此 S14/S17 是“右侧裁切”而非“重叠”。

### 逐份实测

| 文件 | 版面 | 图像尺寸 | 右侧留白 | 现象 | 严重度 |
|---|---|---:|---:|---|---|
| S12 | double | 1309×1852 | 1px | 标题/正文/表格三重重叠，表格压住正文 | **P0** |
| S13 | table | 1309×1852 | 1px | 正文与表格重叠，右边界裁切 | **P0** |
| S14 | low | 684×968 | 2px | 内容可读，右侧文字被裁切（如“年销售收入…”） | P1 |
| S15 | double | 1309×1852 | 1px | 标题/正文/表格重叠 | **P0** |
| S16 | table | 1309×1852 | 5px | 正文与表格重叠，取芯频率列裁切 | **P0** |
| S17 | low | 684×968 | 2px | 内容可读，右侧文字裁切 | P1 |
| S18 | double | 1309×1852 | 1px | 标题/正文/表格重叠，表格数值错位 | **P0** |

补充客观指标：7 份扫描件的暗像素最大 X 均到达画布边缘（`rightGap = 1~5px`），即内容确实画到了纸外。

### 对评测的影响

- S12/S13/S15/S16/S18 的答案数字（如“4 小时”“5/7/3 层”“96%/1.2”）与相邻文字重叠，OCR 可能输出粘连串或漏字；
- S14/S17 右侧被裁，SMK-014 依赖的“年销售收入 15%”“300 万至 500 万”可能缺字；
- 因此这 7 条的正样本 FN 从“中风险”升为“高风险”，负样本 SMK-018 的干扰值 110/120 千帕也更容易被 OCR 读错，FP 风险同步升高。

## R2-4 重新估算 FN / FP

口径与第一轮一致（高风险 0.50、中 0.15、低 0.03），仅更新受影响 case：

- 已修复降级：SMK-001 M→L、SMK-020 H→L、SMK-029 M→L、SMK-038 M→L、SMK-032 M→L（FN）；
- 新增回归升级：SMK-012/013/014/015/016/017/018 的 FN 全部升为 H（SMK-017 为 H，FP 为 M；SMK-018 FP 保持 H）。

| 指标 | 第一轮 | 第二轮 | 变化 |
|---|---|---|---|
| FN 风险 high / medium / low | 1 / 26 / 13 | 7 / 16 / 17 | high +6 |
| **estimated_false_negative_rate** | **12.0%** | **16.0%** | **+4.0pp（变差）** |
| FP 风险 high / medium / low | 1 / 7 / 32 | 1 / 7 / 32 | 不变 |
| **estimated_false_positive_rate** | **6.3%** | **6.3%** | 不变 |

### 按格式

| source_format | n | 第一轮 FN H/M/L | 第二轮 FN H/M/L | 说明 |
|---|---:|---|---|---|
| pdf_native | 11 | 0/6/5 | 0/5/6 | 略改善（SMK-001 降级） |
| pdf_scan | 7 | 0/6/1 | **7/0/0** | **全部升为高风险** |
| docx_standard | 6 | 1/2/3 | 0/2/4 | SMK-020 修复 |
| docx_complex | 4 | 0/3/1 | 0/3/1 | 不变 |
| md_normal | 5 | 0/3/2 | 0/1/4 | SMK-029/032/038 修复 |
| md_code | 3 | 0/3/0 | 0/3/0 | 不变 |
| txt | 2 | 0/2/0 | 0/1/1 | SMK-038 修复 |
| html | 2 | 0/1/1 | 0/1/1 | 不变 |

> 结论很清楚：**文本类修复全部有效，扫描件修复反而把唯一的格式维度从“中风险”推到“全高风险”。**

## R2-5 仍需修复项

### P0（必须修，否则不可用）

| ID | 问题 | 证据 | 建议 |
|---|---|---|---|
| R2-P0-1 | S12/S13/S15/S16/S18 文字重叠不可读 | 见 R2-3 逐份实测与溢出计算 | 换行宽度改为 `columnWidth * scale / (size * scale)`，行距改为 `size * scale * 1.55`；改完重新渲染逐张目检 |
| R2-P0-2 | S14/S17 右侧裁切 | `rightGap=2px`，正文“年销售收入…”“发布黄色…”被截断 | 同上修正后重渲染；低清版也要按 `scale` 计算换行 |

### P1（应修）

| ID | 问题 | 证据 | 建议 |
|---|---|---|---|
| R2-P1-1 | 扫描件仍只有单页 | 7 份均 `pages=1` | 规范要求覆盖跨页表格；至少 1 份改为 2 页 |
| R2-P1-2 | SMK-020 第一条上下文跨节拼接 | 源文中“1 评审范围”与“2 评审时限”之间有小节标题 | 拆成两条 context，或只保留表格行 |

### P2（可保留披露）

- `refusal-slice.json` 只是 4 条负样本的副本，未附 `expected_behavior` / 判分口径；若 RAGAS 适配器只读 smoke.json，仍会混算。建议在 slice 中加 `expected_behavior: "refuse"` 并在报告中引用该字段。
- 第一轮的“表格上下文为拼接行”“hard 偏软”“题干模板化”问题仍在，未在本轮修复范围内。

## R2-6 复核命令

```powershell
node scripts/eval/validate-frozen.mjs
node .tmp-eval-docs/r2-pdf.mjs          # 文本层 + 描边 + 图像
node .tmp-eval-docs/r2-docx.mjs         # 真嵌套表 / 合并 / 修订
node .tmp-eval-docs/r2-context.mjs      # 非扫描件上下文逐字命中
node .tmp-eval-docs/r2-scan.mjs         # 扫描件导出 PNG 目检
node .tmp-eval-docs/r2-math.mjs         # 溢出/重叠比例计算
node .tmp-eval-docs/r2-stats.mjs        # FN/FP 前后对比
```

**最终判定：FAIL。** 10 项修复声明中 7 项通过、1 项部分通过、2 项（双栏/表格版扫描件）引入 P0 回归。修正 R2-P0-1、R2-P0-2 并重渲染后可再次复核。

---

# 第三轮复核（只验证本轮修复项，2026-11-29）

## R3-1 复核结论

**PASS（仅剩 1 个 P1 上下文保真问题，不影响冒烟回归启动）**

三项修复全部落地：7 份扫描件逐页目检无重叠、无裁切、无溢出；4 条负样本的 `expected_behavior` 在主文件与 slice 中一致；SMK-014 已补 400 万元区间上下文。

唯一遗留是 SMK-014 新增的第 3 条 context 属于**推断句而非原文**，建议下个版本修掉；它不阻断本轮冒烟回归。

## R3-2 扫描件实测（7 份 × 2 页，逐页目检 + 像素统计）

| 文件 | 页数 | 文本层 | 版面 | 右侧留白 | 目检结论 |
|---|---:|---|---|---:|---|
| S12 | 2 | 0 | 第 1 页双栏、第 2 页表格 | 117 / 101 px | 通过：双栏不重叠，表格四列对齐 |
| S13 | 2 | 0 | 第 1 页单栏正文、第 2 页表格 | 203 / 101 px | 通过：正文完整，表格完整 |
| S14 | 2 | 0 | 第 1 页低清正文、第 2 页低清表格 | 137 / 51 px | 通过：低清可读，无裁切 |
| S15 | 2 | 0 | 第 1 页双栏、第 2 页表格 | 172 / 101 px | 通过：双栏不重叠，表格完整 |
| S16 | 2 | 0 | 第 1 页单栏正文、第 2 页表格 | 157 / 101 px | 通过：正文完整，表格完整 |
| S17 | 2 | 0 | 第 1 页低清正文、第 2 页低清表格 | 67 / 51 px | 通过：低清可读，无裁切 |
| S18 | 2 | 0 | 第 1 页双栏、第 2 页表格 | 154 / 101 px | 通过：双栏不重叠，表格数值正确 |

对比第二轮的关键变化：

| 指标 | 第二轮 | 第三轮 | 说明 |
|---|---|---|---|
| 页数 | 全部 1 页 | 全部 2 页 | 正文页与表格页分离 |
| 右侧留白 | 1~5 px（贴边） | 51~203 px | 不再裁切 |
| 行带空白间隔 | 无（30% 重叠） | 每页 5~15 处 | 行距恢复为字号的 1.55 倍 |
| 文本层 | 0 | 0 | 仍为纯图像扫描件，符合定义 |

根因修复确认：`scripts/eval/render-scan.mjs` 的 `wrap()` 改为按 `fontSize * 1.02` 计算点数宽度，`drawBlock()` 的行距与字号都以 `scale` 为基准，消除了第二轮的“漏乘 `scale`”问题。

## R3-3 负样本 `expected_behavior` 实测

| case | smoke.json | refusal-slice.json | 一致 |
|---|---|---|---|
| SMK-011 | `refuse` | `refuse` | 是 |
| SMK-018 | `refuse` | `refuse` | 是 |
| SMK-024 | `refuse` | `refuse` | 是 |
| SMK-033 | `refuse` | `refuse` | 是 |

- 非负样本误带该字段：0 条；
- slice 中出现主文件没有的 ID：0 条；
- `validate-frozen.mjs` 第 50 行校验 `expected_behavior === 'refuse'`，第 63~70 行校验 slice 存在、ID 集合一致、slice 内字段一致；
- `node scripts/eval/validate-frozen.mjs` 输出 `OK smoke=40 formats=18/10/8/4 types=16/10/6/4/4 difficulty=12/20/8`。

## R3-4 SMK-014 上下文实测

`reference_contexts` 现为 3 条：

1. `信用贷款额度不超过年销售收入的 15%，单户最高 500 万元。`（原文）
2. `300 万元以下由分行审批，300 万元至 500 万元由总行普惠部审批。`（原文）
3. `申请 400 万元，属于 300 万元至 500 万元区间。`（**推断句，非原文**）

- 前两条在 S14 正文中逐字存在（扫描件无文本层，按渲染图核对）；
- 第 3 条是审计建议的“桥接句”，源文没有这句；
- 影响：RAGAS `context_recall` 会把它当作“应有上下文”，而真实检索永远召不回这句，造成系统性偏低；`faithfulness` 不受影响。

**判定：P1，不阻断本轮。** 建议删除第 3 条，改为只保留两条原文；400 万元属于哪个区间由答案自行推理。

## R3-5 FN / FP 三轮对比

口径不变（高 0.50 / 中 0.15 / 低 0.03）。

| 轮次 | FN high/medium/low | estimated FN | FP high/medium/low | estimated FP |
|---|---|---|---|---|
| 第一轮 | 1 / 26 / 13 | 12.0% | 1 / 7 / 32 | 6.3% |
| 第二轮 | 7 / 16 / 17 | 16.0% | 1 / 7 / 32 | 6.3% |
| **第三轮** | **0 / 22 / 18** | **9.6%** | **1 / 7 / 32** | **6.3%** |

变化明细（第二轮 → 第三轮）：

`SMK-012 H→M`、`SMK-013 H→M`、`SMK-014 H→M`、`SMK-015 H→M`、`SMK-016 H→M`、`SMK-017 H→L`、`SMK-018 H→M`

### 按格式

| source_format | n | 第三轮 FN H/M/L | 第三轮 FP H/M/L |
|---|---:|---|---|
| pdf_native | 11 | 0/5/6 | 0/2/9 |
| pdf_scan | 7 | 0/6/1 | 1/1/5 |
| docx_standard | 6 | 0/2/4 | 0/2/4 |
| docx_complex | 4 | 0/3/1 | 0/0/4 |
| md_normal | 5 | 0/1/4 | 0/2/3 |
| md_code | 3 | 0/3/0 | 0/0/3 |
| txt | 2 | 0/1/1 | 0/0/2 |
| html | 2 | 0/1/1 | 0/0/2 |

`pdf_scan` 已从第二轮的 `7/0/0` 回到 `0/6/1`，与第一轮持平；全表不再有任何 FN 高风险项。

## R3-6 遗留项（不阻断本轮）

| ID | 级别 | 问题 | 证据 | 建议 |
|---|---|---|---|---|
| R3-P1-1 | P1 | SMK-014 第 3 条 context 为推断句 | 源文无“申请 400 万元，属于 300 万元至 500 万元区间” | 删除该条，保留两条原文 |
| R3-P2-1 | P2 | 扫描件均为 2 页，仍无跨页表格 | 7 份均 `pages=2`，表格完整落在第 2 页 | 后续版本可让 1 份表格跨页 |
| R3-P2-2 | P2 | 表格类 context 仍是拼接行 | SMK-002/007/013/016/025/027 | 与第一轮一致，未在本轮范围 |
| R3-P2-3 | P2 | 全量集仍未生成 | `docs/eval/frozen/full/full.json` 不存在 | 生成后跑 cross-set 校验 |

## R3-7 复核命令

```powershell
node scripts/eval/validate-frozen.mjs
node .tmp-eval-docs/r3-scan.mjs     # 逐页导出 PNG + 像素统计
node .tmp-eval-docs/r3-fields.mjs   # expected_behavior / slice 一致性
node .tmp-eval-docs/r3-stats.mjs    # 三轮 FN/FP 对比
```

**最终判定：PASS（冒烟回归可启动）。** 三项修复全部成立，FN 从 16.0% 回落到 9.6%，低于第一轮的 12.0%；无 FN 高风险项。建议在正式跑分前顺手删掉 SMK-014 的推断句 context。
