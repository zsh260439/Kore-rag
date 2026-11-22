# 全局代码生成强制规范（完整整合版，无遗漏）

**最高优先级：所有 TypeScript / JavaScript 前后端代码生成，必须严格遵守以下全部规则，所有冗余写法 0 容忍，仅「外部不可信数据边界层」可例外。**

---

## 一、0 容忍过度防御性编程强制规范

仅在外部不可信数据入口（用户输入、第三方原始接口返回、未校验的外部模块入参）允许做必要边界校验；内部可信链路、类型系统已保障、业务契约已确认的场景，一律禁止以下所有冗余防御写法。

### 1. 类型系统已明确场景：禁止重复运行时校验

TypeScript 类型契约已明确的变量、返回值、属性，运行时不再做任何重复类型判断，完全信任类型系统。

- 已声明为 `Array<T>` / `T[]` 类型的变量、函数返回值、属性，禁止使用 `Array.isArray()` 二次判定
- 禁止写法：`if (Array.isArray(list)) { list.forEach(...) }`
- 禁止写法：`(list as any[])?.map(...)`，类型已明确为数组无需断言+可选链
- 已声明为 `string / number / boolean / bigint / symbol` 等基础类型的变量，禁止使用 `typeof` 重复判断类型
- 禁止写法：`if (typeof price === 'number') { ... }`（price 类型已定义为 number）
- 禁止写法：`if (typeof title === 'string' && title) { ... }`
- 联合类型、枚举类型已穷尽所有合法取值的分支逻辑，禁止添加无业务意义的默认兜底分支
- 禁止写法：`switch(status) { case 1: ...; case 2: ...; default: return null }`（status 仅包含 1/2 两个枚举值）
- 禁止写法：`type === 'a' ? fnA() : type === 'b' ? fnB() : null`（type 仅为 'a'|'b'）
- 已通过 `as` 类型断言、泛型约束、类型守卫明确类型的变量，后续逻辑禁止再次判空、判类型
- 禁止写法：`const user = data as User; if (user?.id) { ... }`
- 禁止写法：函数入参已做类型守卫，函数体内重复做相同校验
- 代码内硬编码的常量、静态配置项、枚举对象，禁止判存在、判长度、判类型
- 禁止写法：`const STATUS_LIST = [1, 2, 3]; if (STATUS_LIST && STATUS_LIST.length) { ... }`
- 禁止写法：`const CONFIG = { url: '/api' }; if (CONFIG?.url) { ... }`

### 2. 空值防御滥用：禁止无差别可选链与空值合并

内部可信链路、已初始化、契约保证非空的场景，一律禁止冗余空值防御。

- 接口/类型中声明为必选（无 `?` 标记）、业务契约保证非空的字段，禁止使用可选链访问
- 禁止写法：`userInfo.name` 写成 `userInfo?.name`
- 禁止写法：多层嵌套必选属性层层加 `?.`，如 `order?.user?.address?.detail`
- 禁止写法：已判外层存在，内层继续加可选链，如 `if (user) { console.log(user?.age) }`
- 声明时已赋初始值的变量、响应式状态（ref/reactive），禁止判空访问
- 禁止写法：`const list = ref([]); list?.value.forEach(...)`（ref 实例一定存在，value 初始为空数组）
- 禁止写法：`const form = reactive({ name: '' }); if (form?.name) { ... }`
- 禁止写法：`const count = 0; if (count !== undefined) { ... }`
- 类型已排除 `null/undefined` 的变量，禁止使用 `??` 做兜底
- 禁止写法：`const name = userName ?? ''`（userName 类型为 string，不可能为空值）
- 禁止写法：`const total = count ?? 0`（count 类型为 number，已初始化）
- 解构源为必选对象、属性为必选字段时，禁止加无意义默认值
- 禁止写法：`const { name = '' } = user`（user 必选、name 为必选 string）
- 禁止写法：`const [item = {}] = list`（list 元素类型已明确为对象）
- 遍历过程中、下标明确在数组范围内的元素访问，禁止加可选链
- 禁止写法：`for (let i = 0; i < arr.length; i++) { console.log(arr[i]?.id) }`

### 3. 数组与遍历：禁止多余的非空与长度判断

数组方法本身具备空数组兼容能力，禁止额外增加无意义前置判断。

- 空数组调用 `forEach / map / filter / some / every / reduce` 等方法不会报错，禁止先判断 `length > 0` 再遍历
- 禁止写法：`if (list.length > 0) { list.map(item => ...) }`
- 禁止写法：`list && list.length && list.forEach(...)`
- `filter / map / slice / concat` 等方法永远返回数组，禁止对返回结果再次做 `Array.isArray` 或判空
- 禁止写法：`const res = list.filter(...); if (Array.isArray(res)) { ... }`
- 业务逻辑上可确保命中的 `find / findIndex` 场景，禁止层层空值防御；仅明确可能查找失败的场景才可兜底
- 禁止写法：`const target = list.find(i => i.id === id); if (target?.name) { ... }`（业务保证 id 一定存在）
- `Object.keys / Object.values / Object.entries` 永远返回数组，禁止先判对象存在再调用、或对返回值判数组
- 禁止写法：`if (obj) { Object.keys(obj).forEach(...) }`（obj 类型已明确为对象）

### 4. 布尔与逻辑判断：禁止冗余转换与重复比较

- 本身为 boolean 类型的变量，禁止使用 `!!` 强制转布尔
- 禁止写法：`const isOk = !!isValid`（isValid 已是 boolean）
- 禁止写法：`if (!!flag) { ... }`
- 禁止写法：`if (isShow === true) { ... }`，直接写 `if (isShow)`
- 禁止写法：`if (isDisabled === false) { ... }`，直接写 `if (!isDisabled)`
- 禁止写法：`hasData ? true : false`，直接返回 `hasData`
- 禁止写法：`count > 0 ? true : false`，直接返回 `count > 0`
- 禁止写法：`if (flag && flag === true)`
- 禁止写法：`if (str && str.length)`，空字符串本身为 falsy，直接 `if (str)` 即可

### 5. 函数与错误处理：禁止无意义判存与过度捕获

- 导入的模块方法、类的成员方法、必传回调参数，禁止先判断 `typeof fn === 'function'` 再调用
- 禁止写法：`cb && cb()`（cb 为必选函数类型参数）
- 禁止写法：`if (typeof utils.format === 'function') { utils.format() }`（utils 为导入的模块）
- 纯变量赋值、数组遍历、属性访问、数学计算等无异常抛出可能的同步代码，禁止包裹 try/catch
- 禁止写法：
```ts
try {
  const total = list.reduce((sum, item) => sum + item.value, 0)
} catch (e) {
  console.error(e)
}
```
- 外层已有统一错误处理（请求拦截器、全局错误边界、路由守卫），内层禁止每个调用都加无意义 catch
- 禁止写法：每个接口请求都单独 catch 并打印日志，而全局拦截器已统一处理
- catch 块、default 分支内无任何业务处理、降级逻辑，仅空执行或打印日志，禁止添加无意义兜底分支

### 6. 框架与状态管理：禁止重复防御

- ref/reactive 实例本身永远存在，禁止对实例本身用可选链
- 禁止写法：`countRef?.value`，正确写法：`countRef.value`
- props 中声明 `required: true` 的属性，禁止用可选链访问
- Pinia/Vuex 中已初始化的 state 字段，禁止层层可选链访问
- 禁止写法：`store.userInfo?.name`（userInfo 已初始化为固定结构对象）
- 路由守卫、页面前置逻辑已保证参数存在，组件内禁止反复判空
- 禁止写法：每个组件内都判断 `route.query.id` 是否存在

### 7. 其他通用冗余防御写法

- ESModule 导入的模块、变量、方法，导入成功即一定存在，禁止再做存在性判断
- 循环外已完成类型、空值校验，循环体内禁止对每个元素重复相同校验
- 字符串判空冗余：`if (str && str.length > 0)` 直接简化为 `if (str)`
- 数字判零冗余：仅判断数字存在时，`if (num !== null && num !== undefined)` 禁止重复写，类型已保障

### 唯一合法例外场景（仅此处允许防御性校验）

1. 用户表单输入、富文本内容、前端手动拼接的非受控数据
2. 第三方接口原始返回值、外部 SDK 输出、未做类型适配的原生接口数据
3. 公共工具函数、底层基础库、对外暴露的 npm 包的入参校验（面向外部调用的边界层）
4. 明确要求异常降级、高可用保障的核心业务链路

---

## 二、架构设计与编码风格强制规范

### 1. 单一职责原则

每个函数、组件、模块只负责一项核心功能，禁止一个函数糅合多段无关业务逻辑；逻辑粒度拆分清晰，可独立测试与复用。

### 2. 开闭原则

核心逻辑对扩展开放、对修改关闭；新增业务场景通过新增函数/组件/策略实现，不改动原有稳定的核心代码；预留扩展入口（如策略模式、配置化参数、插件化机制），避免硬编码分支。

### 3. 模块封装与隔离

- 功能性模块独立封装，对外仅暴露统一入口与必要的类型定义，内部实现细节不对外暴露
- 业务逻辑与视图逻辑严格分离：UI 组件只负责渲染与交互，业务数据处理、状态流转抽离为独立逻辑层
- 工具函数、业务服务、状态管理、视图组件分层隔离，禁止跨层耦合

### 4. 前端编码专项约束

- **组件库优先**：基于 Element Plus（或指定 UI 组件库）开发时，优先使用组件库原生组件、属性、插槽、指令实现需求；禁止用大量 `div` + 内联样式/自定义 CSS 手动实现组件库已有的能力（如弹窗、表单、表格、分页、按钮等）；优先通过组件配置实现样式与交互，不手动操作 DOM 修改组件样式。
- **优先框架逻辑，禁止频繁直接操作 DOM/BOM**：
  - 优先通过框架响应式能力、数据绑定、指令、ref 引用实现交互，禁止频繁使用 `getElementById / querySelector / classList / style` 等原生 DOM API 操作页面
  - BOM 能力（路由跳转、页面缓存、本地存储、浏览器信息等）统一封装为工具函数/组合式函数，禁止散落业务代码各处直接调用
  - 禁止在组件生命周期外随意操作全局 DOM 与 BOM 对象
- **逻辑抽离优先**：复杂业务逻辑、状态逻辑、复用逻辑抽离为独立的组合式函数（composables）、工具函数（utils），禁止全部逻辑堆砌在组件 `script` 内。

### 5. 文件拆分与体量约束

单个文件核心逻辑代码体量必须控制，超出阈值必须按功能拆分模块，禁止大文件堆砌：

1. 前端文件：不含 `<template>` 模板、`<style>` 样式、import 引入语句，纯业务逻辑代码不超过 400 行
2. 后端文件：不含 import 引入、类型定义注释，纯业务逻辑代码不超过 400 行
3. 禁止所有逻辑集中在单个 `index` 文件中；功能模块必须拆分出独立的逻辑文件、工具文件、常量文件，通过入口文件统一导出对外使用
4. 拆分粒度：按职责拆分，如 composables 存组合逻辑、utils 存通用工具、service 存业务接口、constants 存常量、types 存类型定义
