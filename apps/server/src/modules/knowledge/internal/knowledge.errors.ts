/** KB / 文档不存在；控制器映射 404 NOT_FOUND。 */
export class KnowledgeNotFoundError extends Error {
  constructor(message = '知识库或文档不存在') {
    super(message)
    this.name = 'KnowledgeNotFoundError'
  }
}

/** 索引构建端口未接入 A 分区公开 API；控制器映射 501 INDEX_BUILD_PENDING，不伪造构建成功。 */
export class IndexBuilderPendingError extends Error {
  constructor(message = '索引构建管线尚未接入：embedding / 解析端口由检索分区提供，待接后开放') {
    super(message)
    this.name = 'IndexBuilderPendingError'
  }
}

/** 同一知识库已有构建在跑；控制器映射 409 BUILD_IN_PROGRESS，避免重复构建。 */
export class KnowledgeBuildInProgressError extends Error {
  constructor(message = '该知识库正在重建，请等待当前任务完成') {
    super(message)
    this.name = 'KnowledgeBuildInProgressError'
  }
}
