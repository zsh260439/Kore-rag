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
        <div v-if="activeView === 'versions'" class="versions">
          <div class="vh">索引版本 · 保留最近 5 个</div>
          <div v-if="versions.length === 0" class="empty">
            <b>暂无索引版本</b>
            <p>该知识库还没有构建过索引</p>
          </div>
          <div v-for="version in versions" :key="version.id" class="vrow">
            <div class="vmain">
              <b>{{ version.label }}</b>
              <span v-if="version.id === currentIvId" class="cur">当前</span>
              <span class="vc">{{ version.chunkCount }} 个分块</span>
            </div>
            <div class="vsub">{{ formatDateTime(version.createdAt) }}</div>
            <button
              v-if="version.id !== currentIvId"
              type="button"
              class="link"
              :disabled="rollingBack"
              @click="rollback(version.id)"
            >
              回滚
            </button>
          </div>
          <div class="vconfig">
            <h4>索引配置</h4>
            <div class="kv"><span>解析器</span><b>—</b></div>
            <div class="kv"><span>分块策略</span><b>—</b></div>
            <div class="kv"><span>chunk_size</span><b>—</b></div>
            <div class="kv"><span>overlap</span><b>—</b></div>
            <div class="kv"><span>向量模型</span><b>—</b></div>
            <div class="kv"><span>距离度量</span><b>cosine</b></div>
          </div>
          <p v-if="notice" class="err">{{ notice }}</p>
        </div>
        <div v-else-if="activeView === 'original'" class="orig">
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
            <VueOfficeDocx v-else-if="isDocx && fileAvailable" :src="fileUrl(false)" class="docx" />
            <iframe
              v-else-if="previewable && fileAvailable"
              :src="fileUrl(false)"
              :title="`${document.name} 原文预览`"
            ></iframe>
            <div v-else-if="!fileAvailable" class="unsupported">
              原文件未落盘，无法在线预览。
            </div>
            <div v-else class="unsupported">
              当前文件类型不能在线预览，请下载原文件查看。
            </div>
          </div>
        </div>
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
          <div class="chunks-layout">
            <div class="chunkgrid">
              <article
                v-for="chunk in chunks"
                :key="chunk.id"
                class="chunk"
                role="button"
                tabindex="0"
                :aria-label="`查看分块 ${chunk.sequence + 1}`"
                @click="inspected = chunk"
                @keydown.enter="inspected = chunk"
              >
                <div class="ci">
                  <b>#{{ chunk.sequence + 1 }}</b>
                  <span>{{ chunk.page === null ? 'p.—' : `p.${chunk.page}` }}</span>
                  <span>·</span>
                  <span>{{ chunk.charCount }} 字</span>
                  <span>·</span>
                  <span>{{ chunk.tokenCount === null ? '—' : `≈${chunk.tokenCount}` }}</span>
                </div>
                <p v-if="chunk.primaryTitle" class="title">{{ chunk.primaryTitle }}</p>
                <p v-if="chunk.section" class="sec">{{ chunk.section }}</p>
                <div class="tx">{{ chunk.content }}</div>
                <div class="foot">
                  <span v-if="chunk.blockTypes">{{ chunk.blockTypes }}</span>
                  <span v-if="chunk.contentHash" :title="chunk.contentHash">{{ chunk.contentHash.slice(0, 12) }}</span>
                </div>
              </article>
            </div>
            <aside class="side">
              <section>
                <h4>文档</h4>
                <div class="kv"><span>状态</span><b>{{ statusLabel }}</b></div>
                <div class="kv"><span>分块</span><b>{{ formatCount(total) }}</b></div>
                <div class="kv"><span>来源</span><b>{{ sourceLabel }}</b></div>
                <div class="kv"><span>大小</span><b>{{ fileSizeLabel }}</b></div>
                <div class="kv"><span>更新</span><b>{{ formatDateTime(document.updatedAt) }}</b></div>
                <div class="kv"><span>所属</span><b>{{ kbName }}</b></div>
              </section>
              <section>
                <h4>引用与命中</h4>
                <div class="kv"><span>近 7 天引用</span><b>—</b></div>
                <div class="kv"><span>命中测试</span><b>—</b></div>
                <div class="kv"><span>平均相似度</span><b>—</b></div>
              </section>
              <section>
                <h4>索引版本</h4>
                <div v-for="version in versions" :key="version.id" class="kv">
                  <span>{{ version.label }}</span><b>{{ version.chunkCount }} 块</b>
                </div>
                <div v-if="versions.length === 0" class="kv"><span>—</span></div>
              </section>
            </aside>
          </div>
          <div v-if="inspected" class="cdialog">
            <div class="cd-head">
              <b>#{{ inspected.sequence + 1 }}</b>
              <button type="button" class="x" @click="inspected = null">×</button>
            </div>
            <div class="cd-meta">
              <span>页码 {{ inspected.page ?? '—' }}</span>
              <span>{{ inspected.charCount }} 字</span>
              <span>{{ inspected.tokenCount === null ? 'Token —' : `≈${inspected.tokenCount} tokens` }}</span>
              <span v-if="inspected.blockTypes">{{ inspected.blockTypes }}</span>
              <span v-if="inspected.contentHash" :title="inspected.contentHash">
                {{ inspected.contentHash.slice(0, 12) }}
              </span>
            </div>
            <div v-if="inspected.primaryTitle || inspected.section" class="cd-path">
              {{ [inspected.primaryTitle, inspected.section].filter(Boolean).join(' › ') }}
            </div>
            <pre class="cd-body">{{ inspected.content }}</pre>
          </div>
        </template>
        </template>
      </div>

      <footer v-if="activeView === 'chunks'" class="sheet-f">
        <div class="left">
          <a v-if="fileAvailable" :href="fileUrl(true)" class="footlink" download>下载原文</a>
          <button type="button" class="footlink" @click="emit('delete', document)">删除</button>
          <button type="button" class="footlink" :disabled="exporting" @click="exportChunksJson">
            查看分块 JSON
          </button>
        </div>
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
      </footer>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { KnowledgeDocumentChunk, KnowledgeDocumentSummary } from '@kore/share-type'
import VueOfficeDocx from '@vue-office/docx/lib/v3/vue-office-docx.mjs'
import '@vue-office/docx/lib/v3/index.css'
import {
  documentFileUrl,
  fetchDocumentChunks,
  fetchKbStats,
  setCurrentIndexVersion,
} from '@/api/knowledge'
import { formatCount, formatDateTime } from './kb-mappers'

const props = defineProps<{
  kbId: string
  document: KnowledgeDocumentSummary
}>()
const emit = defineEmits<{ close: []; delete: [document: KnowledgeDocumentSummary] }>()

const chunks = ref<KnowledgeDocumentChunk[]>([])
const total = ref<number | null>(null)
const activeView = ref<'chunks' | 'original' | 'versions'>('chunks')
const versions = ref<Array<{ id: string; label: string; chunkCount: number; createdAt: string }>>([])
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

const extLabel = computed(() => (props.document.ext ?? '—').toUpperCase())
const previewable = computed(() =>
  ['pdf', 'txt', 'md', 'html'].includes((props.document.ext ?? '').toLowerCase())
)
const isDocx = computed(() => (props.document.ext ?? '').toLowerCase() === 'docx')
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
  fileSizeLabel.value =
    result.documentFacts.fileSizeBytes === null ? '—' : `${result.documentFacts.fileSizeBytes} B`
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
  const stats = await fetchKbStats(props.kbId)
  versions.value = stats?.indexVersions ?? []
  await load(null)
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
  void fetchKbStats(props.kbId).then((stats) => {
    versions.value = stats?.indexVersions ?? []
  })
  window.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<style scoped>
.mask {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: grid;
  place-items: center;
  padding: 32px 24px;
  background: rgba(20, 24, 32, 0.3);
  backdrop-filter: blur(2px);
}

.sheet {
  display: flex;
  flex-direction: column;
  width: 1020px;
  max-width: calc(100vw - 48px);
  height: min(86vh, 940px);
  max-height: min(86vh, 940px);
  background: var(--color-panel);
  border-radius: 14px;
  box-shadow:
    0 40px 96px -32px rgba(16, 24, 40, 0.4),
    0 10px 28px -16px rgba(16, 24, 40, 0.22);
  overflow: hidden;
}

.sheet-h {
  display: flex;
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
  font-size: 11.5px;
  color: var(--color-ink4);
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

.sheet-b {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 18px 22px 22px;
}

.dtabs {
  display: flex;
  gap: 2px;
  padding: 0 22px;
  border-bottom: 1px solid var(--color-line);
}

.dtab {
  position: relative;
  padding: 9px 10px;
  font-size: 12.5px;
  color: var(--color-ink3);
}

.dtab .n {
  margin-left: 5px;
  font-size: 10.5px;
  color: var(--color-ink4);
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

.orig {
  display: grid;
  min-height: 0;
  flex: 1;
  grid-template-columns: 280px minmax(0, 1fr);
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
  margin: 0;
  min-width: 0;
  overflow: hidden;
  color: var(--color-ink2);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.orig-viewer {
  min-width: 0;
  overflow: auto;
  padding: 24px;
}

.orig-viewer iframe {
  display: block;
  width: 100%;
  min-height: 100%;
  border: 0;
  background: #fff;
}

.docx {
  display: block;
  width: 100%;
  min-height: 800px;
  background: #fff;
}

.unsupported {
  display: grid;
  min-height: 320px;
  place-items: center;
  color: var(--color-ink4);
  background: #fff;
  font-size: 13px;
}

.chunkgrid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.metaRow {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin-bottom: 16px;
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
  font-size: 10.5px;
  color: var(--color-ink4);
}

.metaRow b {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--color-ink2);
  font-variant-numeric: tabular-nums;
}

.chunk {
  padding: 10px 11px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-r2);
  font-size: 12.5px;
  line-height: 1.68;
  color: var(--color-ink2);
}

.chunk:hover {
  background: #fafbfc;
  border-color: var(--color-line2);
}

.ci {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 5px;
  font-size: 10.5px;
  color: var(--color-ink4);
  font-variant-numeric: tabular-nums;
}

.ci b {
  color: var(--color-ink3);
  font-weight: 500;
}

.sec {
  margin-bottom: 4px;
  font-size: 11.5px;
  color: var(--color-ink4);
}

.title {
  margin-bottom: 2px;
  font-size: 11.5px;
  color: var(--color-ink3);
}

.foot {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin-top: 6px;
  font-size: 10.5px;
  color: var(--color-ink4);
  font-variant-numeric: tabular-nums;
}

.tx {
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

.count,
.done {
  font-size: 11.5px;
  color: var(--color-ink4);
  font-variant-numeric: tabular-nums;
}

.err {
  font-size: 11.5px;
  color: var(--color-err);
}

.more {
  min-width: 160px;
  height: 30px;
  padding: 0 14px;
  border: 1px solid var(--color-line2);
  border-radius: var(--radius-r2);
  font-size: 12px;
  color: var(--color-ink2);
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
  text-align: center;
  color: var(--color-ink4);
}

.empty b {
  display: block;
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-ink2);
}

.empty p {
  font-size: 12px;
}

.empty .more {
  margin-top: 14px;
}

.chunks-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 220px;
  gap: 16px;
  align-items: start;
}

.ctable {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.ctable th {
  padding: 8px;
  border-bottom: 1px solid var(--color-line);
  background: var(--color-subhead, #fbfbfc);
  color: var(--color-ink4);
  font-weight: 500;
  text-align: left;
}

.ctable td {
  padding: 9px 8px;
  border-bottom: 1px solid var(--color-line);
  color: var(--color-ink2);
  vertical-align: top;
}

.ctable .w-chunk { width: 62px; }
.ctable .w-num { width: 74px; text-align: right; }
.ctable .w-act { width: 54px; }

.preview {
  display: -webkit-box;
  overflow: hidden;
  line-height: 1.6;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

.spath {
  font-size: 11.5px;
  color: var(--color-ink4);
}

.smeta {
  display: flex;
  gap: 8px;
  font-size: 10.5px;
  color: var(--color-ink4);
}

.num {
  text-align: right;
  font-family: var(--font-mono, ui-monospace, monospace);
  font-variant-numeric: tabular-nums;
}

.link {
  color: var(--color-accent);
  font-size: 12px;
}

.side section {
  margin-bottom: 10px;
  padding: 10px 12px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-r2);
}

.side h4 {
  margin-bottom: 6px;
  font-size: 11px;
  color: var(--color-ink4);
}

.kv {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 3px 0;
  font-size: 12px;
}

.kv span { color: var(--color-ink4); }
.kv b { font-weight: 500; color: var(--color-ink2); }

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

.cd-meta {
  display: flex;
  gap: 10px;
  margin: 6px 0;
  font-size: 11px;
  color: var(--color-ink4);
}

.cd-body {
  max-height: 240px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.7;
  white-space: pre-wrap;
}

.sheet-f .left {
  display: flex;
  gap: 10px;
}

.footlink {
  font-size: 12px;
  color: var(--color-accent);
}

.vconfig {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid var(--color-line);
}

.vh {
  margin-bottom: 10px;
  font-size: 11px;
  color: var(--color-ink4);
}

.vrow {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 4px 12px;
  padding: 10px 0;
  border-bottom: 1px solid var(--color-line);
}

.vmain {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
}

.vmain b {
  font-weight: 600;
}

.cur {
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--color-soft);
  color: var(--color-accent);
  font-size: 10.5px;
}

.vc {
  color: var(--color-ink4);
  font-size: 11.5px;
}

.vsub {
  color: var(--color-ink4);
  font-size: 11px;
}

.vrow .link {
  grid-row: 1 / 3;
  grid-column: 2;
  align-self: center;
}

.vconfig h4 {
  margin-bottom: 6px;
  font-size: 11px;
  color: var(--color-ink4);
}

.vrow .link {
  margin-top: 4px;
}

@media (max-width: 720px) {
  .chunkgrid {
    grid-template-columns: 1fr;
  }

  .orig {
    grid-template-columns: 1fr;
  }
}
</style>
