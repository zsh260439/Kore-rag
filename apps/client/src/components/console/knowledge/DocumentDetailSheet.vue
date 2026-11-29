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
      </div>

      <div class="sheet-b">
        <div v-if="activeView === 'original'" class="orig">
          <dl class="facts">
            <div><dt>文件名称</dt><dd :title="document.name">{{ document.name }}</dd></div>
            <div><dt>文件类型</dt><dd>{{ extLabel }}</dd></div>
            <div><dt>文件大小</dt><dd>{{ fileSizeLabel }}</dd></div>
            <div><dt>更新时间</dt><dd>{{ formatDateTime(document.updatedAt) }}</dd></div>
            <div><dt>内容指纹</dt><dd :title="contentHash ?? ''">{{ contentHash ?? '—' }}</dd></div>
          </dl>
          <div class="orig-body">
            <div v-if="loading" class="empty">
              <b>正在加载解析文本</b>
              <p>读取当前索引版本下的原文</p>
            </div>
            <pre v-else-if="originalText !== ''" class="orig-text">{{ originalText }}</pre>
            <div v-else class="empty"><b>暂无解析文本</b><p>当前 manifest 下没有可预览的原文</p></div>
          </div>
        </div>
        <div v-else-if="loading" class="empty">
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
        <div v-else class="chunkgrid">
          <article v-for="chunk in chunks" :key="chunk.id" class="chunk">
            <div class="ci">
              <b>#{{ chunk.sequence + 1 }}</b>
              <span>{{ chunk.page === null ? 'p.—' : `p.${chunk.page}` }}</span>
              <span>·</span>
              <span>{{ chunk.charCount }} 字</span>
              <span>·</span>
              <span>{{ chunk.tokenCount === null ? '—' : `${chunk.tokenCount} tokens` }}</span>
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
      </div>

      <footer v-if="activeView === 'chunks'" class="sheet-f">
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
import { fetchDocumentChunks } from '@/api/knowledge'
import { formatCount, formatDateTime } from './kb-mappers'

const props = defineProps<{
  kbId: string
  document: KnowledgeDocumentSummary
}>()
const emit = defineEmits<{ close: [] }>()

const chunks = ref<KnowledgeDocumentChunk[]>([])
const total = ref<number | null>(null)
const activeView = ref<'chunks' | 'original'>('chunks')
const originalText = ref('')
const contentHash = ref<string | null>(null)
const fileSizeLabel = ref('—')
const nextCursor = ref<string | null>(null)
const loading = ref(true)
const loadingMore = ref(false)
const failed = ref(false)
const notice = ref('')

const extLabel = computed(() => (props.document.ext ?? '—').toUpperCase())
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
  originalText.value = result.originalText
  contentHash.value = result.documentFacts.contentHash
  fileSizeLabel.value =
    result.documentFacts.fileSizeBytes === null ? '—' : `${result.documentFacts.fileSizeBytes} B`
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
}

onMounted(() => {
  void load(null)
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
  grid-template-columns: 220px minmax(0, 1fr);
  gap: 18px;
  align-items: start;
}

.facts {
  padding: 12px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-r2);
  font-size: 12px;
}

.facts > div {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  padding: 5px 0;
}

.facts dt {
  flex: none;
  color: var(--color-ink4);
}

.facts dd {
  min-width: 0;
  overflow: hidden;
  color: var(--color-ink2);
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.orig-body {
  max-height: 62vh;
  overflow: auto;
  padding: 14px 16px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-r2);
  background: var(--color-panel);
}

.orig-text {
  margin: 0;
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 12px;
  line-height: 1.75;
  color: var(--color-ink2);
  white-space: pre-wrap;
  word-break: break-word;
}

.chunkgrid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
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
  display: -webkit-box;
  overflow: hidden;
  white-space: pre-wrap;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 6;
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

@media (max-width: 720px) {
  .chunkgrid {
    grid-template-columns: 1fr;
  }

  .orig {
    grid-template-columns: 1fr;
  }
}
</style>
