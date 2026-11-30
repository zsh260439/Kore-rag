<template>
  <div class="mask" @click.self="emit('close')">
    <section
      class="sheet"
      role="dialog"
      aria-modal="true"
      :aria-label="`文档详情 ${document.name}`"
      @keydown.esc="emit('close')"
    >
      <header class="sheet-h">
        <div class="ht">
          <b :title="document.name">{{ document.name }}</b>
          <div class="hs">
            <span>{{ extLabel }}</span>
            <i class="sp2"></i>
            <span>{{ statusLabel }}</span>
            <i class="sp2"></i>
            <span>{{ formatCount(total) }} 块</span>
          </div>
        </div>
        <button type="button" class="x" aria-label="关闭文档详情" @click="emit('close')">×</button>
      </header>

      <div class="dtabs" role="tablist">
        <button
          type="button"
          role="tab"
          :aria-selected="activeView === 'chunks'"
          :class="['dtab', { on: activeView === 'chunks' }]"
          @click="activeView = 'chunks'"
        >
          分块<span class="n">{{ formatCount(total) }}</span>
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeView === 'original'"
          :class="['dtab', { on: activeView === 'original' }]"
          @click="activeView = 'original'"
        >
          原文档
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeView === 'versions'"
          :class="['dtab', { on: activeView === 'versions' }]"
          @click="activeView = 'versions'"
        >
          版本<span class="n">{{ versions.length }}</span>
        </button>
      </div>

      <div class="sheet-b">
        <div v-if="activeView === 'original'" class="orig">
          <aside class="orig-meta">
            <div class="orig-head">
              <div>
                <h2>原文档信息</h2>
                <p>这里展示入库时保存的原始文件，不经过切块和内容重排。</p>
              </div>
              <a v-if="fileAvailable" :href="fileUrl(true)" class="dl" download>下载原文件</a>
            </div>
            <dl class="facts">
              <div><dt>文件名称</dt><dd :title="document.name">{{ document.name }}</dd></div>
              <div><dt>文件类型</dt><dd>{{ extLabel }}</dd></div>
              <div><dt>文件大小</dt><dd>{{ fileSizeLabel }}</dd></div>
              <div><dt>更新时间</dt><dd>{{ formatDateTime(document.updatedAt) }}</dd></div>
              <div><dt>内容指纹</dt><dd :title="contentHash ?? ''">{{ contentHash ?? '—' }}</dd></div>
              <div><dt>来源</dt><dd>{{ sourceLabel }}</dd></div>
              <div><dt>所属</dt><dd>{{ kbName }}</dd></div>
            </dl>
          </aside>
          <div class="orig-viewer">
            <div v-if="failed" class="empty">
              <b>原文档加载失败</b>
              <p>{{ notice }}</p>
              <button type="button" class="more" @click="load(null)">重试</button>
            </div>
            <div v-else-if="loading" class="empty">
              <b>正在加载原文档</b>
              <p>读取原文件与文档信息</p>
            </div>
            <div v-else-if="isDocx && fileAvailable" :class="['docx-shell', { 'is-ready': docxRendered }]">
              <VueOfficeDocx :src="fileUrl(false)" @rendered="docxRendered = true" />
            </div>
            <iframe
              v-else-if="previewable && fileAvailable"
              :src="fileUrl(false)"
              :title="`${document.name} 原文预览`"
            ></iframe>
            <div v-else-if="!fileAvailable" class="parsed">
              <div class="parsed-note">
                <b>原文件未落盘</b>
                <span>以下为入库时解析出的文本，版式与原文不完全一致，仅供核对内容。</span>
              </div>
              <pre class="parsed-body">{{ originalText }}</pre>
            </div>
            <div v-else class="unsupported">
              当前文件类型不能在线预览，请下载原文件查看。
            </div>
          </div>
        </div>
        <div v-else class="doc-wrap">
          <div class="doc-main">
            <div class="doc-bd">
              <template v-if="activeView === 'versions'">
                <div class="lab">索引版本 · 保留最近 5 个</div>
                <div v-if="versionsState === 'loading'" class="empty">
                  <b>正在加载索引版本</b>
                </div>
                <div v-else-if="versionsState === 'failed'" class="empty">
                  <b>索引版本加载失败</b>
                  <p>无法读取该知识库的索引版本</p>
                  <button type="button" class="more" @click="loadVersions">重试</button>
                </div>
                <div v-else-if="sortedVersions.length === 0" class="empty">
                  <b>暂无索引版本</b>
                  <p>该知识库还没有构建过索引</p>
                </div>
                <template v-else>
                  <div v-for="version in sortedVersions" :key="version.id" class="rev">
                    <div class="ri">
                      <b>
                        {{ version.label }} ·
                        {{ version.id === currentIvId ? `${formatCount(total)} 个分块` : '— 个分块' }}
                        <span v-if="version.id === currentIvId" class="cnt">当前</span>
                      </b>
                      <span>
                        {{ formatDateTime(version.createdAt) }} ·
                        {{ version.id === currentIvId ? '当前版本' : '历史版本' }}
                      </span>
                    </div>
                    <button
                      v-if="currentIvId !== null && version.id !== currentIvId"
                      type="button"
                      class="rollback"
                      :disabled="rollingBack"
                      @click="rollback(version.id)"
                    >
                      回滚
                    </button>
                  </div>
                </template>
                <div class="lab pcfg-lab">索引配置</div>
                <div class="pcfg">
                  <div v-for="item in indexConfig" :key="item.label">
                    <span class="k">{{ item.label }}</span><span class="v">{{ item.value }}</span>
                  </div>
                </div>
                <p v-if="versionsState === 'ready' && currentIvId === null" class="err">
                  当前索引版本未知，暂不能回滚
                </p>
                <p v-if="notice" class="err">{{ notice }}</p>
              </template>

              <template v-else>
                <div v-if="loading" class="empty">
                  <b>正在加载分块</b>
                  <p>读取当前索引版本下的真实分块</p>
                </div>
                <div v-else-if="failed" class="empty">
                  <b>分块加载失败</b>
                  <p>{{ notice }}</p>
                  <button type="button" class="more" @click="load(null)">重试</button>
                </div>
                <div v-else-if="chunks.length === 0" class="empty">
                  <b>暂无分块</b>
                  <p>该文档在当前索引版本下还没有分块</p>
                </div>
                <template v-else>
                  <div class="metaRow">
                    <div><span>分块</span><b>{{ formatCount(total) }}</b></div>
                    <div><span>状态</span><b>{{ statusLabel }}</b></div>
                    <div><span>来源</span><b>{{ sourceLabel }}</b></div>
                    <div><span>更新</span><b>{{ formatDateTime(document.updatedAt) }}</b></div>
                  </div>
                  <table class="ctable">
                    <thead>
                      <tr>
                        <th class="w-chunk">Chunk</th>
                        <th>内容摘要</th>
                        <th class="w-struct">结构摘要</th>
                        <th class="w-num">字数</th>
                        <th class="w-num">约 Token</th>
                        <th class="w-act">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr
                        v-for="chunk in chunks"
                        :key="chunk.id"
                        :id="`chunk-${chunk.id}`"
                        class="chunk"
                        role="button"
                        tabindex="0"
                        :aria-label="`查看分块 ${chunk.sequence + 1}`"
                        @click="inspected = chunk"
                        @keydown.enter="inspected = chunk"
                      >
                        <td class="num">#{{ chunk.sequence + 1 }}</td>
                        <td>
                          <div class="preview">{{ chunk.content }}</div>
                          <div class="smeta">
                            <span>{{ chunk.page === null ? 'p.—' : `p.${chunk.page}` }}</span>
                            <span v-if="chunk.contentHash" :title="chunk.contentHash">
                              {{ chunk.contentHash.slice(0, 12) }}
                            </span>
                          </div>
                        </td>
                        <td>
                        <div class="sstatus">
                          {{ chunkTypeLabels(chunk).length ? `${chunkTypeLabels(chunk).length} 类结构块` : '无结构块元数据' }}
                        </div>
                        <div class="sfield"><i>父字段</i>{{ chunk.primaryTitle ?? '—' }}</div>
                        <div class="sfield"><i>主要路径</i>{{ chunk.section ?? '—' }}</div>
                        <div class="smeta-line">
                          <span>偏移 —</span>
                          <span>页码 {{ chunk.page ?? '—' }}</span>
                        </div>
                        <div v-if="chunkTypeLabels(chunk).length" class="stags">
                          <span v-for="label in chunkTypeLabels(chunk)" :key="label" class="tag">{{ label }}</span>
                          </div>
                        </td>
                        <td class="num">{{ chunk.charCount }}</td>
                        <td class="num">{{ chunk.tokenCount === null ? '—' : `≈${chunk.tokenCount}` }}</td>
                        <td><button type="button" class="link" @click.stop="inspected = chunk">查看</button></td>
                      </tr>
                    </tbody>
                  </table>
                </template>
              </template>
            </div>
          </div>
          <aside class="doc-side">
            <div class="side-sec">
              <div class="st">文档</div>
              <div class="kv"><span>状态</span><b>{{ statusLabel }}</b></div>
              <div class="kv"><span>分块</span><b>{{ formatCount(total) }}</b></div>
              <div class="kv"><span>来源</span><b>{{ sourceLabel }}</b></div>
              <div class="kv"><span>大小</span><b>{{ fileSizeLabel }}</b></div>
              <div class="kv"><span>更新</span><b>{{ formatDateTime(document.updatedAt) }}</b></div>
              <div class="kv"><span>所属</span><b>{{ kbName }}</b></div>
            </div>
            <div class="side-sec">
              <div class="st">引用与命中</div>
              <div class="kv"><span>近 7 天引用</span><b>—</b></div>
              <div class="kv"><span>命中测试</span><b>—</b></div>
              <div class="kv"><span>平均相似度</span><b>—</b></div>
            </div>
            <div class="side-sec">
              <div class="st">索引版本</div>
              <div v-for="version in sortedVersions" :key="version.id" class="vmini">
                <span class="id">{{ version.label }}</span>
                <span class="c">
                  {{ version.id === currentIvId ? `${formatCount(total)} 块` : '—' }}
                </span>
              </div>
              <div v-if="sortedVersions.length === 0" class="kv"><span>—</span></div>
            </div>
          </aside>
        </div>
      </div>

      <div v-if="inspected" class="cdialog">
        <div class="cd-head">
          <b>#{{ inspected.sequence + 1 }}</b>
          <button type="button" class="x" @click="inspected = null">×</button>
        </div>
        <dl class="cd-facts">
          <div><dt>父字段</dt><dd>{{ inspected.primaryTitle ?? '—' }}</dd></div>
          <div><dt>章节路径</dt><dd>{{ inspected.section ?? '—' }}</dd></div>
          <div><dt>结构类型</dt><dd>{{ chunkTypeLabels(inspected).join(' / ') || '无结构块元数据' }}</dd></div>
          <div><dt>页码</dt><dd>{{ inspected.page ?? '—' }}</dd></div>
          <div><dt>偏移</dt><dd>—</dd></div>
          <div><dt>字数</dt><dd>{{ inspected.charCount }}</dd></div>
          <div><dt>约 Token</dt><dd>{{ inspected.tokenCount === null ? '—' : `≈${inspected.tokenCount}` }}</dd></div>
          <div><dt>来源类型</dt><dd>{{ inspected.sourceKind ?? '—' }}</dd></div>
          <div><dt>内容指纹</dt><dd :title="inspected.contentHash ?? ''">{{ inspected.contentHash ?? '—' }}</dd></div>
        </dl>
        <div class="cd-sec-title">Chunk 原文</div>
        <pre class="cd-body">{{ inspected.content }}</pre>
      </div>

<footer class="sheet-f">
        <div class="left">
          <a v-if="fileAvailable" :href="fileUrl(true)" class="footlink" download>下载原文</a>
          <button type="button" class="footlink" @click="emit('delete', document)">删除</button>
          <button type="button" class="footlink" :disabled="exporting" @click="exportChunksJson">
            查看分块 JSON
          </button>
        </div>
        <template v-if="activeView === 'chunks'">
          <span class="count">已显示 {{ chunks.length }} / {{ formatCount(total) }} 块</span>
          <span v-if="notice && chunks.length > 0" class="err">{{ notice }}</span>
          <button
            v-if="nextCursor !== null"
            type="button"
            class="more"
            :disabled="loadingMore"
            @click="load(nextCursor)"
          >
            {{ loadingMore ? '加载中…' : '加载更多' }}
          </button>
          <span v-else-if="!loading && !failed" class="done">已显示全部分块</span>
        </template>
      </footer>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type {
  IndexVersionSummary,
  KnowledgeDocumentChunk,
  KnowledgeDocumentSummary
} from '@kore/share-type'
import VueOfficeDocx from '@vue-office/docx/lib/v3/vue-office-docx.mjs'
import '@vue-office/docx/lib/v3/index.css'
import {
  documentFileUrl,
  fetchDocumentChunks,
  fetchKbStats,
  setCurrentIndexVersion,
} from '@/api/knowledge'
import { formatCount, formatDateTime, formatFileSize } from './kb-mappers'

const props = defineProps<{
  kbId: string
  document: KnowledgeDocumentSummary
  focus?: { chunkId: string; page: number | null; section: string | null } | null
}>()
const emit = defineEmits<{ close: []; delete: [document: KnowledgeDocumentSummary] }>()

const chunks = ref<KnowledgeDocumentChunk[]>([])
const total = ref<number | null>(null)
const activeView = ref<'chunks' | 'original' | 'versions'>('chunks')
const versions = ref<IndexVersionSummary[]>([])
const versionsState = ref<'loading' | 'ready' | 'failed'>('loading')
const currentIvId = ref<string | null>(null)
const originalText = ref('')
const contentHash = ref<string | null>(null)
const fileSizeLabel = ref('—')
const fileAvailable = ref(false)
const sourceLabel = ref('—')
const kbName = ref('—')
const nextCursor = ref<string | null>(null)
const loading = ref(true)
const loadingMore = ref(false)
const failed = ref(false)
const notice = ref('')
const inspected = ref<KnowledgeDocumentChunk | null>(null)
const exporting = ref(false)
const rollingBack = ref(false)
const docxRendered = ref(false)

const extLabel = computed(() => (props.document.ext ?? '—').toUpperCase())
const previewable = computed(() =>
  ['pdf', 'txt', 'md', 'html'].includes((props.document.ext ?? '').toLowerCase())
)
const isDocx = computed(() => (props.document.ext ?? '').toLowerCase() === 'docx')
/** 最新版本在前（服务端按创建时间升序返回）；同刻按 id 兜底，避免抖动。 */
const sortedVersions = computed(() =>
  [...versions.value].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
)
/** 索引参数尚无真实来源，只保留已知的距离度量；其余显示「—」，不编造。 */
const indexConfig = [
  { label: '解析器', value: '—' },
  { label: '分块策略', value: '—' },
  { label: 'chunk_size', value: '—' },
  { label: 'overlap', value: '—' },
  { label: '向量模型', value: '—' },
  { label: '距离度量', value: 'cosine' }
]
/** blockTypes 是空格分隔的真实类型串（如 heading paragraph list），按原项目拆成标签。 */
const chunkTypeLabels = (chunk: KnowledgeDocumentChunk) =>
  Array.from(new Set((chunk.blockTypes ?? '').split(/\s+/).filter(Boolean))).slice(0, 4)
const fileUrl = (download: boolean) =>
  documentFileUrl(props.kbId, props.document.id, download)
const statusLabel = computed(() => {
  const map: Record<string, string> = {
    indexed: '就绪',
    processing: '处理中',
    failed: '失败',
    dirty: '待构建'
  }
  return map[props.document.status] ?? props.document.status
})

async function load(cursor: string | null) {
  if (cursor === null) {
    loading.value = true
    failed.value = false
    notice.value = ''
  } else {
    loadingMore.value = true
  }
  const result = await fetchDocumentChunks(props.kbId, props.document.id, cursor)
  loading.value = false
  loadingMore.value = false
  if (!result.ok) {
    failed.value = cursor === null
    notice.value = result.message
    return
  }
  chunks.value = cursor === null ? result.chunks : [...chunks.value, ...result.chunks]
  total.value = result.totalChunks
  nextCursor.value = result.nextCursor
  currentIvId.value = result.currentIndexVersionId
  originalText.value = result.originalText
  contentHash.value = result.documentFacts.contentHash
  fileAvailable.value = result.documentFacts.fileAvailable
  sourceLabel.value = result.documentFacts.sourceLabel
  kbName.value = result.documentFacts.knowledgeBaseName
  fileSizeLabel.value = formatFileSize(result.documentFacts.fileSizeBytes)
  if (cursor === null) focusRequestedChunk()
}

/** 链路追踪命中项跳转：优先按 chunkId 定位，其次同页、同章节；都不中说明来自旧版本。 */
function focusRequestedChunk() {
  const target = props.focus
  if (!target) return

  const matched =
    chunks.value.find((chunk) => chunk.id === target.chunkId) ??
    (target.page === null ? undefined : chunks.value.find((chunk) => chunk.page === target.page)) ??
    (target.section === null ? undefined : chunks.value.find((chunk) => chunk.section === target.section))

  if (matched === undefined) {
    notice.value = '该命中来自旧版本或已不在当前 manifest，已展示当前文档'
    return
  }

  inspected.value = matched
  void nextTick(() => {
    document.getElementById(`chunk-${matched.id}`)?.scrollIntoView?.({ block: 'center' })
  })
}

async function rollback(indexVersionId: string) {
  rollingBack.value = true
  const result = await setCurrentIndexVersion(props.kbId, indexVersionId)
  rollingBack.value = false
  if (!result.ok) {
    notice.value = result.message
    return
  }
  currentIvId.value = indexVersionId
  await loadVersions()
  await load(null)
}

async function loadVersions() {
  versionsState.value = 'loading'
  const stats = await fetchKbStats(props.kbId)
  if (stats === null) {
    versionsState.value = 'failed'
    return
  }
  versions.value = stats.indexVersions
  versionsState.value = 'ready'
}

async function exportChunksJson() {
  exporting.value = true
  const all: KnowledgeDocumentChunk[] = []
  let cursor: string | null = null
  let aborted = false
  do {
    const page = await fetchDocumentChunks(props.kbId, props.document.id, cursor, 100)
    if (!page.ok) {
      notice.value = page.message
      aborted = true
      break
    }
    all.push(...page.chunks)
    cursor = page.nextCursor
  } while (cursor !== null)
  exporting.value = false
  if (aborted || all.length === 0) return
  const blob = new Blob([JSON.stringify(all, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${props.document.name}.chunks.json`
  anchor.click()
  URL.revokeObjectURL(url)
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
}

onMounted(() => {
  void load(null)
  void loadVersions()
  window.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))

// docx 组件切走会卸载；再切回时必须重新等待 rendered，避免闪现半成品版面。
watch(activeView, (view) => {
  if (view === 'original') docxRendered.value = false
})
</script>

<style scoped>
.mask {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: grid;
  place-items: center;
  overflow: hidden;
  padding: 32px 24px;
  background: rgba(20, 24, 32, 0.3);
  backdrop-filter: blur(2px);
}

.sheet {
  display: flex;
  flex-direction: column;
  /* 六列表格 + 右侧栏需要更宽的版心；三个页签共用同一宽度 */
  width: 1100px;
  max-width: calc(100vw - 48px);
  /* 固定高度：三个页签与加载过程都不随内容伸缩，避免切换时窗口抖动 */
  height: min(80vh, 860px);
  min-height: 0;
  overflow: hidden;
  border-radius: 14px;
  background: var(--color-panel);
  box-shadow:
    0 40px 96px -32px rgba(16, 24, 40, 0.4),
    0 10px 28px -16px rgba(16, 24, 40, 0.22);
}

.sheet-h {
  display: flex;
  flex: none;
  align-items: flex-start;
  gap: 12px;
  padding: 17px 14px 15px 22px;
  border-bottom: 1px solid var(--color-line);
}

.sheet-h .ht {
  flex: 1;
  min-width: 0;
}

.sheet-h b {
  display: block;
  overflow: hidden;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.42;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
  margin-top: 4px;
  color: var(--color-ink4);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}

.sp2 {
  width: 1px;
  height: 9px;
  background: var(--color-line2);
}

.x {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  color: var(--color-ink3);
  font-size: 18px;
  line-height: 1;
}

.x:hover {
  background: var(--color-hover);
}

.dtabs {
  display: flex;
  flex: none;
  gap: 2px;
  padding: 0 22px;
  border-bottom: 1px solid var(--color-line);
}

.dtab {
  position: relative;
  padding: 9px 10px;
  color: var(--color-ink3);
  font-size: 12.5px;
}

.dtab .n {
  margin-left: 5px;
  color: var(--color-ink4);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}

.dtab.on {
  color: var(--color-accent);
}

.dtab.on::after {
  position: absolute;
  right: 8px;
  bottom: -1px;
  left: 8px;
  height: 2px;
  background: var(--color-accent);
  content: '';
}

/* 三个视图共用同一高度，切换页签不改变窗口尺寸 */
.sheet-b {
  display: flex;
  flex: 1;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  padding: 18px 22px 22px;
}

.doc-wrap {
  display: grid;
  flex: 1;
  min-height: 0;
  grid-template-columns: minmax(0, 1fr) 232px;
  gap: 0;
  margin: -18px -22px -22px;
  border-top: 1px solid var(--color-line);
}

.doc-main {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  padding: 0;
}

.doc-bd {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 16px 22px 24px;
}

.doc-side {
  overflow: auto;
  padding: 14px 16px 22px;
  border-left: 1px solid var(--color-line);
  background: var(--color-side, #fcfcfd);
}

.side-sec {
  padding: 11px 0;
  border-bottom: 1px solid var(--color-line);
}

.side-sec:first-child {
  padding-top: 2px;
}

.side-sec:last-child {
  border-bottom: 0;
}

.side-sec .st {
  margin-bottom: 7px;
  color: var(--color-ink4);
  font-size: 10.5px;
}

.kv {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 3px 0;
  font-size: 12px;
}

.kv span {
  flex: none;
  color: var(--color-ink4);
}

.kv b {
  overflow: hidden;
  color: var(--color-ink2);
  font-weight: 500;
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vmini {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 0;
}

.vmini .id {
  color: var(--color-ink2);
  font-size: 12px;
}

.vmini .c {
  color: var(--color-ink4);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.metaRow {
  display: grid;
  flex: none;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin-bottom: 16px;
  overflow: hidden;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-r2);
}

.metaRow > div {
  padding: 9px 10px;
  border-right: 1px solid var(--color-line);
}

.metaRow > div:last-child {
  border-right: 0;
}

.metaRow span {
  display: block;
  margin-bottom: 3px;
  color: var(--color-ink4);
  font-size: 10.5px;
}

.metaRow b {
  color: var(--color-ink2);
  font-size: 12.5px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.ctable {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.ctable thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: 9px 10px;
  border-bottom: 1px solid var(--color-line);
  background: var(--color-subhead, #fbfbfc);
  color: var(--color-ink4);
  font-weight: 500;
  text-align: left;
  white-space: nowrap;
}

.ctable tbody td {
  padding: 10px;
  border-bottom: 1px solid var(--color-line);
  color: var(--color-ink2);
  vertical-align: top;
}

.ctable tbody tr.chunk {
  cursor: pointer;
}

.ctable tbody tr.chunk:hover {
  background: #fafbfc;
}

.ctable tbody tr.chunk:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: -2px;
}

.ctable .w-chunk {
  width: 62px;
}

.ctable .w-struct {
  width: 214px;
}

.ctable .w-num {
  width: 74px;
  text-align: right;
}

.ctable .w-act {
  width: 54px;
}

.ctable .num {
  text-align: right;
  font-family: var(--font-mono, ui-monospace, monospace);
  font-variant-numeric: tabular-nums;
}

.preview {
  display: -webkit-box;
  overflow: hidden;
  line-height: 1.62;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

.smeta {
  display: flex;
  gap: 8px;
  margin-top: 5px;
  color: var(--color-ink4);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}


.sstatus {
  margin-bottom: 5px;
  color: var(--color-ink);
  font-size: 12px;
  font-weight: 600;
}

.sfield {
  color: var(--color-ink2);
  font-size: 11.5px;
  line-height: 1.65;
  word-break: break-word;
}

.sfield i {
  margin-right: 5px;
  color: var(--color-ink4);
  font-style: normal;
}

.smeta-line {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 3px;
  color: var(--color-ink4);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}

.stags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 5px;
}

.tag {
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--color-soft);
  color: var(--color-accent);
  font-size: 10.5px;
}

.link {
  color: var(--color-accent);
  font-size: 12px;
}

.cdialog {
  position: fixed;
  z-index: 90;
  top: 50%;
  left: 50%;
  width: min(720px, calc(100vw - 48px));
  max-height: min(72vh, 720px);
  overflow: auto;
  padding: 16px 18px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-r4, 12px);
  background: var(--color-panel);
  box-shadow: 0 24px 64px rgba(16, 24, 40, 0.28);
  transform: translate(-50%, -50%);
}

.cd-head {
  display: flex;
  justify-content: space-between;
}


.cd-facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1px;
  margin: 10px 0 12px;
  overflow: hidden;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-r2);
  background: var(--color-line);
}

.cd-facts > div {
  min-width: 0;
  padding: 8px 10px;
  background: var(--color-panel);
}

/* 字段数为奇数时最后一项占满整行，避免右侧留一块空白单元格 */
.cd-facts > div:last-child:nth-child(odd) {
  grid-column: span 2;
}

.cd-facts dt {
  margin-bottom: 3px;
  color: var(--color-ink4);
  font-size: 10.5px;
}

.cd-facts dd {
  overflow: hidden;
  margin: 0;
  color: var(--color-ink2);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cd-sec-title {
  margin-bottom: 6px;
  color: var(--color-ink4);
  font-size: 11px;
}



.cd-body {
  max-height: 300px;
  overflow: auto;
  margin: 0;
  font-size: 12px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}

.orig {
  display: grid;
  flex: 1;
  min-height: 0;
  grid-template-columns: 236px minmax(0, 1fr);
  overflow: hidden;
  margin: -18px -22px -22px;
  border-top: 1px solid var(--color-line);
  background: var(--color-bg, #f1f1ed);
}

.orig-meta {
  overflow: auto;
  padding: 24px 20px;
  border-right: 1px solid var(--color-line);
  background: var(--color-side, #fafaf7);
}

.orig-head {
  display: grid;
  gap: 16px;
  margin-bottom: 22px;
}

.orig-head h2 {
  margin: 0 0 6px;
  color: var(--color-ink);
  font-size: 16px;
}

.orig-head p {
  margin: 0;
  color: var(--color-ink4);
  font-size: 12px;
  line-height: 1.65;
}

.dl {
  display: inline-flex;
  width: fit-content;
  min-height: 34px;
  align-items: center;
  gap: 7px;
  padding: 0 11px;
  border: 1px solid var(--color-line2);
  border-radius: var(--radius-r7, 7px);
  color: var(--color-ink2);
  font-size: 12px;
}

.dl:hover {
  border-color: var(--color-accent);
  color: var(--color-accent);
}

.facts {
  margin: 0;
  font-size: 12px;
}

.facts > div {
  padding: 12px 0;
  border-top: 1px solid var(--color-line);
}

.facts dt {
  margin-bottom: 5px;
  color: var(--color-ink4);
  font-size: 11px;
}

.facts dd {
  min-width: 0;
  overflow: hidden;
  margin: 0;
  color: var(--color-ink2);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.orig-viewer {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  overflow: auto;
  padding: 20px;
}

.orig-viewer iframe {
  display: block;
  width: 100%;
  min-height: 100%;
  flex: 1;
  border: 0;
  background: #fff;
}

/* docx 渲染是异步的：先占住版面再淡入，避免切换瞬间的三段式塌缩 */
.docx-shell {
  position: relative;
  flex: 1;
  min-height: 100%;
  background: #fff;
  opacity: 0;
  transition: opacity 0.18s ease-out;
}

.docx-shell.is-ready {
  opacity: 1;
}

.unsupported {
  display: grid;
  min-height: 320px;
  flex: 1;
  place-items: center;
  background: #fff;
  color: var(--color-ink4);
  font-size: 13px;
}

.parsed {
  display: flex;
  min-height: 100%;
  flex-direction: column;
  gap: 12px;
  padding: 20px 22px;
  background: #fff;
}

.parsed-note {
  display: grid;
  gap: 4px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--color-line);
}

.parsed-note b {
  color: var(--color-ink2);
  font-size: 12.5px;
  font-weight: 600;
}

.parsed-note span {
  color: var(--color-ink4);
  font-size: 11.5px;
  line-height: 1.65;
}

.parsed-body {
  flex: 1;
  margin: 0;
  color: var(--color-ink2);
  font-family: inherit;
  font-size: 13px;
  line-height: 1.85;
  white-space: pre-wrap;
  word-break: break-word;
}

.sheet-f {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 22px;
  border-top: 1px solid var(--color-line);
  background: #fcfcfd;
}

.sheet-f .left {
  display: flex;
  gap: 10px;
}

.footlink {
  color: var(--color-accent);
  font-size: 12px;
}

.count,
.done {
  color: var(--color-ink4);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}

.err {
  color: var(--color-err);
  font-size: 11.5px;
}

.more {
  min-width: 160px;
  height: 30px;
  padding: 0 14px;
  border: 1px solid var(--color-line2);
  border-radius: var(--radius-r2);
  color: var(--color-ink2);
  font-size: 12px;
}

.more:hover:not(:disabled) {
  border-color: var(--color-accent);
  color: var(--color-accent);
}

.more:disabled {
  opacity: 0.5;
  cursor: default;
}

.empty {
  padding: 56px 0;
  color: var(--color-ink4);
  text-align: center;
}

.empty b {
  display: block;
  margin-bottom: 6px;
  color: var(--color-ink2);
  font-size: 13px;
  font-weight: 600;
}

.empty p {
  font-size: 12px;
}

.empty .more {
  margin-top: 14px;
}

.lab {
  margin-bottom: 10px;
  color: var(--color-ink4);
  font-size: 11px;
}

.rev {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 2px;
  border-bottom: 1px solid var(--color-line);
}

.rev .ri {
  flex: 1;
  min-width: 0;
}

.rev .ri b {
  display: block;
  color: var(--color-ink);
  font-size: 12.5px;
  font-weight: 600;
}

.rev .ri span {
  color: var(--color-ink4);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.cnt {
  margin-left: 6px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--color-sunk, #eef0f2);
  color: var(--color-ink4);
  font-size: 10px;
}

.rollback {
  flex: none;
  height: 26px;
  padding: 0 10px;
  border: 1px solid var(--color-line2);
  border-radius: var(--radius-r2);
  color: var(--color-ink2);
  font-size: 11.5px;
}

.rollback:hover:not(:disabled) {
  border-color: var(--color-accent);
  color: var(--color-accent);
}

.rollback:disabled {
  opacity: 0.5;
  cursor: default;
}

.pcfg-lab {
  margin-top: 20px;
}

.pcfg {
  display: grid;
  gap: 1px;
  overflow: hidden;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-r2);
  background: var(--color-line);
}

.pcfg > div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 12px;
  background: var(--color-panel);
  font-size: 12px;
}

.pcfg .k {
  color: var(--color-ink4);
}

.pcfg .v {
  color: var(--color-ink2);
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 11.5px;
}

@media (max-width: 720px) {
  .doc-wrap {
    grid-template-columns: minmax(0, 1fr);
  }

  .doc-side {
    display: none;
  }

  .orig {
    grid-template-columns: 1fr;
  }
}
</style>
