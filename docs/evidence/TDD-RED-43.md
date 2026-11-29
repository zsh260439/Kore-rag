# TDD-RED-43：本轮知识库新增端点 / 描述字段 / 单文档重建的 RED 事实
# 采集方式：把 knowledge.service.ts 的「回收站 / 软删 / 恢复 / 命中测试」四个方法、
# 以及 http.adapter.ts 的四条新增路由临时回退到改动前状态，再跑同一批测试。
# 原始输出见同目录 TDD-RED-43.log，以下是失败用例摘录。

【RED-1】knowledge.routes.test.ts（路由未注册）
  × GET trash / DELETE document / POST restore 各自命中，不互相吞路由
  × POST search 透传请求体
  现象：四个新路径落到 404 NOT_FOUND，stub 零调用

【RED-2】knowledge.console.integration.test.ts（服务方法缺失）
  × 文档软删除 / 回收站 / 恢复，以及命中测试复用检索端口
    TypeError: controller.deleteDocument is not a function
  × 检索端口未注入时命中测试返回 501 INDEX_BUILD_PENDING
    TypeError: bare.search is not a function

【RED-3】knowledge.a-index-builder.test.ts（documentIds 过滤缺失）
  该文件在 RED 阶段 4 条全绿，因为它是适配器层桩测试；真正的缺口在
  retrieval/pg/index-builder.ts 的 SQL 条件，由 index-builder.test.ts 的
  「单文档重建：documentIds 进 SQL 参数」覆盖，删掉该条件即失败（见下）。

【RED-4】index-builder.test.ts（SQL 缺 documentIds 过滤）
  变异：删掉 `AND (cardinality($4::uuid[]) = 0 OR document_id = ANY($4::uuid[]))`
  × 单文档重建：documentIds 进 SQL 参数，缺失时按全库处理

【RED-5】knowledge.console.integration.test.ts（恢复守卫缺失）
  变异：把 restore 的 `deleted_at IS NOT NULL` 改成无条件更新
  × 文档软删除 / 回收站 / 恢复，以及命中测试复用检索端口
  现象：恢复一个仍 active 的文档返回 200，期望 404

【GREEN】还原后同一批 5 个文件 24 条全绿，见 TDD-GREEN-43.log。

【RED-6】http.adapter.test.ts（URL 解析在 try 外）
  变异：把 `new URL(req.url)` 从 try 内移回 try 外
  × 非法请求目标返回 400，进程不被未捕获 rejection 打崩
  现象：裸 socket 发 `GET http://[bad HTTP/1.1`，服务端回 500（或进程因
  unhandled rejection 退出），期望 400 且后续请求仍可服务。

【RED-7】knowledge.routes.test.ts（入口无 UUID 校验）
  变异：移除 dispatchKnowledge 的 segments UUID 守卫
  × 非法 UUID 在入口返回 400，不落到 SQL 变成 500
  现象：`/api/knowledge-bases/not-a-uuid/trash` 进入 stub，未被 400 拦截。
