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

      <div class="sheet-b">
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

        <!-- 原文档首次进入后常驻挂载：之后切页签只切显隐，iframe/docx 不重建，避免闪烁与高度抖动 -->
        <div v-if="originalMounted" v-show="activeView === 'original'" class="orig">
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
            <div v-else-if="isDocx && fileAvailable && !docxFailed" class="docx-shell">
              <VueOfficeDocx :src="fileUrl(false)" @error="docxFailed = true" />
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
              {{ docxFailed ? 'DOCX 解析失败，请下载原文件查看。' : '当前文件类型不能在线预览，请下载原文件查看。' }}
            </div>
          </div>
        </div>
        <div v-show="activeView !== 'original'" class="doc-main">
            <div class="doc-bd">
              <div :key="activeView" class="doc-pane">
              <template v-if="activeView === 'versions'">
                <div class="dsec">
                  <div class="lab lab-row">
                    <span>索引版本 · 保留最近 5 个</span>
                    <button
                      type="button"
                      class="btn sm"
                      :disabled="creatingVersion"
                      @click="createVersion"
                    >
                      {{ creatingVersion ? '正在新建…' : '新建版本' }}
                    </button>
                  </div>
                  <p v-if="creatingVersion" class="progress">
                    正在重建分块：完成后版本列表会自动更新；重建期间文档状态为「处理中」。
                  </p>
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
                        class="btn sm rollback"
                        :disabled="rollingBack"
                        @click="rollback(version.id)"
                      >
                        回滚
                      </button>
                    </div>
                  </template>
                </div>
                <div class="dsec">
                  <div class="lab">索引配置</div>
                  <div class="pcfg">
                    <div v-for="item in indexConfig" :key="item.label">
                      <span class="k">{{ item.label }}</span><span class="v">{{ item.value }}</span>
                    </div>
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
                          {{ chunkTypeLabels(chunk).length ? `${chunkTypeLabels(chunk).length} 种结构类型` : '无结构块元数据' }}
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
                  <button
                    v-if="nextCursor !== null"
                    type="button"
                    class="btn chunk-more"
                    :disabled="loadingMore"
                    @click="load(nextCursor)"
                  >
                    {{ loadingMore ? '加载中…' : `加载更多 · 已显示 ${chunks.length} / ${formatCount(total)} 块` }}
                  </button>
                  <div v-else class="chunk-end">
                    已显示 {{ chunks.length }} / {{ formatCount(total) }} 块 · 已显示全部分块
                  </div>
                </template>
              </template>
              </div>
            </div>
        </div>
        <aside class="doc-side">
            <div class="side-sec">
              <div class="st">文档</div>
              <div class="kv">
                <span>状态</span>
                <b><StatusBadge :tone="statusToneClass" :label="statusLabel" /></b>
              </div>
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
                <span class="id">
                  {{ version.label }}
                  <em v-if="version.id === currentIvId">当前</em>
                </span>
                <span class="c">
                  {{ version.id === currentIvId ? `${formatCount(total)} 块` : '—' }}
                </span>
              </div>
              <div v-if="sortedVersions.length === 0" class="kv"><span>—</span></div>
            </div>
        </aside>
      </div>

      <div v-if="inspected" class="cd-mask" @click.self="inspected = null">
        <div
          class="cdialog"
          role="dialog"
          aria-modal="true"
          :aria-label="`Chunk #${inspected.sequence + 1} 详情`"
        >
        <div class="cd-head">
          <b>Chunk #{{ inspected.sequence + 1 }}</b>
          <button type="button" class="cd-x" aria-label="关闭分块详情" @click="inspected = null">×</button>
        </div>
        <div class="cd-meta">
          <span>字数 {{ inspected.charCount }}</span>
          <span>约 Token {{ inspected.tokenCount === null ? '—' : `≈${inspected.tokenCount}` }}</span>
          <!-- 块数 = block 数；本库只存 block_types 标签串，没有逐 block 明细，如实显示 — -->
          <span>块数 —</span>
          <span>偏移 —</span>
          <span>路径 {{ structurePath(inspected) }}</span>
          <span>类型 {{ chunkTypeLabels(inspected).join(' / ') || '—' }}</span>
        </div>

        <div class="cd-content">
          <section class="cd-summary">
            <div class="cd-summary-copy">
              <div class="cd-sec-title">Review 重点</div>
              <p class="cd-hint">{{ reviewHint }}</p>
            </div>
            <dl class="cd-facts-grid">
              <div class="cd-fact">
                <dt>章节路径</dt>
                <dd>{{ structurePath(inspected) }}</dd>
              </div>
              <div class="cd-fact">
                <dt>结构类型</dt>
                <dd>{{ chunkTypeLabels(inspected).join(' / ') || '无' }}</dd>
              </div>
              <div class="cd-fact">
                <dt>页码范围</dt>
                <dd>{{ inspected.page ?? '—' }}</dd>
              </div>
              <div class="cd-fact">
                <dt>偏移范围</dt>
                <dd>—</dd>
              </div>
            </dl>
          </section>

          <!-- 真实库无 block 级元数据，补一块父字段/来源字段，保证原项目列出的数据不丢 -->
          <section class="cd-section">
            <div class="cd-sec-title">字段明细</div>
            <dl class="cd-facts-grid">
              <div class="cd-fact">
                <dt>父字段</dt>
                <dd>{{ inspected.primaryTitle ?? '—' }}</dd>
              </div>
              <div class="cd-fact">
                <dt>来源类型</dt>
                <dd>{{ inspected.sourceKind ?? '—' }}</dd>
              </div>
              <div class="cd-fact">
                <dt>内容指纹</dt>
                <dd :title="inspected.contentHash ?? ''">{{ inspected.contentHash ?? '—' }}</dd>
              </div>
              <div class="cd-fact">
                <dt>字数</dt>
                <dd>{{ inspected.charCount }}</dd>
              </div>
            </dl>
          </section>

          <section class="cd-section cd-section--empty">
            <div class="cd-sec-title">结构状态</div>
            <p class="cd-empty-text">{{ structureStatus }}</p>
            <p class="cd-empty-sub">{{ structureStatusHint }}</p>
          </section>

          <details class="cd-details" open>
            <summary class="cd-details-summary">Chunk 原文</summary>
            <div class="cd-raw">{{ inspected.content }}</div>
          </details>
        </div>
      </div>
      </div>

      <footer class="sheet-f">
        <div class="left">
          <a v-if="fileAvailable" :href="fileUrl(true)" class="btn" download>
            <AppIcon name="i-download" />下载原文
          </a>
          <button type="button" class="btn danger" @click="emit('delete', document)">
            <AppIcon name="i-trash" />删除
          </button>
        </div>
        <span v-if="activeView === 'chunks' && notice" class="err">{{ notice }}</span>
        <button type="button" class="btn" :disabled="exporting" @click="exportChunksJson">
          <AppIcon name="i-code" />查看分块 JSON
        </button>
        <button type="button" class="btn primary" @click="rebuildDocument">
          <AppIcon name="i-sync" />重建索引
        </button>
      </footer>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { KnowledgeDocumentChunk, KnowledgeDocumentSummary } from '@kore/share-type'
import type { ChunkFocus } from '@/types/knowledge'
import VueOfficeDocx from '@vue-office/docx/lib/v3/vue-office-docx.mjs'
import '@vue-office/docx/lib/v3/index.css'
import AppIcon from '@/components/ui/AppIcon.vue'
import StatusBadge from './StatusBadge.vue'
import type { IndexVersionSummary } from '@kore/share-type'
import { useToast } from '@/composables/use-toast'
import {
  buildKbIndex,
  documentFileUrl,
  fetchDocumentChunks,
  fetchKbStats,
  setCurrentIndexVersion,
} from '@/api/knowledge'
import {
  docDetailStatusLabel,
  formatCount,
  formatDateTime,
  formatFileSize,
  statusTone,
} from './kb-mappers'

const props = defineProps<{
  kbId: string
  document: KnowledgeDocumentSummary
  focus?: ChunkFocus | null
}>()
const emit = defineEmits<{
  close: []
  delete: [document: KnowledgeDocumentSummary]
  rebuild: [document: KnowledgeDocumentSummary]
  versionsChanged: []
  buildStarted: []
}>()

const { push } = useToast()

const chunks = ref<KnowledgeDocumentChunk[]>([])
const total = ref<number | null>(null)
const activeView = ref<'chunks' | 'original' | 'versions'>('chunks')
const versions = ref<IndexVersionSummary[]>([])
const versionsState = ref<'loading' | 'ready' | 'failed'>('loading')
const currentIvId = ref<string | null>(null)
const creatingVersion = ref(false)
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
/** 原文档首次打开后才挂载；之后切页签仅切显隐，避免 iframe/docx 反复重建。 */
const originalMounted = ref(activeView.value === 'original')

const extLabel = computed(() => (props.document.ext ?? '—').toUpperCase())
const previewable = computed(() =>
  ['pdf', 'txt', 'md', 'html'].includes((props.document.ext ?? '').toLowerCase())
)
const isDocx = computed(() => (props.document.ext ?? '').toLowerCase() === 'docx')
/** 库解析失败时 emit error；不接就会留一块白板，看起来像「不支持该格式」。 */
const docxFailed = ref(false)
/**
 * 最新版本在前（服务端按创建时间升序返回）；同刻按 id 兜底，避免抖动。
 * 「保留最近 5 个」是页面明写的承诺，所以这里再裁一次：服务端裁剪失效时也不会多渲染。
 */
const sortedVersions = computed(() =>
  [...versions.value]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
    .slice(0, 5)
)
/**
 * 索引配置只读「当前索引版本」的 manifest 快照（index_versions 的版本级列）。
 * settings 里的 chunk.* 是运行配置，会被后续修改，不能反推历史版本，所以不拿来兜底。
 * manifest 为 null（该版本建于加列之前）或字段为空时显示「—」。
 */
const indexConfig = computed(() => {
  const manifest = sortedVersions.value.find((item) => item.id === currentIvId.value)?.manifest ?? null
  const dash = (value: string | number | null) =>
    value === null || value === '' ? '—' : String(value)
  return [
    { label: '解析器', value: dash(manifest?.parser ?? null) },
    { label: '分块策略', value: dash(manifest?.chunkStrategy ?? null) },
    { label: 'chunk_size', value: dash(manifest?.chunkSize ?? null) },
    { label: 'overlap', value: dash(manifest?.chunkOverlap ?? null) },
    {
      label: '向量模型',
      value:
        manifest?.embeddingModel === null || manifest?.embeddingModel === undefined
          ? '—'
          : `${manifest.embeddingModel}${manifest.embeddingDimensions === null ? '' : ` · ${manifest.embeddingDimensions}`}`,
    },
    { label: '距离度量', value: dash(manifest?.distanceMetric ?? null) },
  ]
})
/** blockTypes 是空格分隔的真实类型串（如 heading paragraph list），按原项目拆成标签。 */
const chunkTypeLabels = (chunk: KnowledgeDocumentChunk) =>
  Array.from(new Set((chunk.blockTypes ?? '').split(/[,\s]+/).filter(Boolean)))
const structurePath = (chunk: KnowledgeDocumentChunk) =>
  [chunk.primaryTitle, chunk.section].filter(Boolean).join(' / ') || '—'
/** 弹窗文案随真实字段变化：有类型元数据时不能说「没有结构化数据」，否则结论与同屏字段自相矛盾。 */
const reviewHint = computed(() =>
  inspected.value && chunkTypeLabels(inspected.value).length
    ? '当前 chunk 含结构类型元数据，但无 block 级明细。'
    : '当前 chunk 没有结构化 block 数据，页面只展示基础 chunk 信息。'
)
const structureStatus = computed(() =>
  inspected.value && chunkTypeLabels(inspected.value).length
    ? `当前 chunk 记录了 ${chunkTypeLabels(inspected.value).join(' / ')} 类型，但没有 block 级明细。`
    : '当前 chunk 没有结构化 block 数据。'
)
const structureStatusHint = computed(() =>
  inspected.value && chunkTypeLabels(inspected.value).length
    ? '如果你要 review 结构化切分效果，这说明当前索引只保存了类型标签，没有逐 block 的路径与偏移。'
    : '如果你要 review 结构化切分效果，这说明当前 chunk 只保留了基础文本，没有附带 block 级元数据。'
)
const statusToneClass = computed(() => statusTone(props.document.status))
const fileUrl = (download: boolean) =>
  documentFileUrl(props.kbId, props.document.id, download)
const statusLabel = computed(() => docDetailStatusLabel(props.document.status))

async function load(cursor: string | null): Promise<boolean> {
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
    return false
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
  if (cursor === null) await focusRequestedChunk()
  return true
}

/**
 * 链路追踪命中项跳转：chunkId 是唯一可靠标识，必须跨页找完；
 * 翻完仍没有（命中来自旧 revision）才退回同页、同章节兜底，最后才判定旧版本。
 */
async function focusRequestedChunk(): Promise<void> {
  const target = props.focus
  if (!target) return

  const findById = (): KnowledgeDocumentChunk | undefined =>
    chunks.value.find((chunk) => chunk.id === target.chunkId)

  let matched = findById()
  let cursor = nextCursor.value
  while (matched === undefined && cursor !== null) {
    if (!(await load(cursor))) return
    matched = findById()
    // 游标不前进说明服务端分页异常，停手交给「旧版本」提示，避免死循环。
    if (nextCursor.value === cursor) break
    cursor = nextCursor.value
  }

  matched ??=
    (target.page === null ? undefined : chunks.value.find((chunk) => chunk.page === target.page)) ??
    (target.section === null ? undefined : chunks.value.find((chunk) => chunk.section === target.section))

  if (matched === undefined) {
    notice.value = '该命中来自旧版本或已不在当前 manifest，已展示当前文档'
    return
  }

  inspected.value = matched
  void nextTick(() => {
    document.getElementById(`chunk-${matched.id}`)?.scrollIntoView({ block: 'center' })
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
  emit('versionsChanged')
}

/** 新建版本名沿用 v{n} 序列：取最近版本里最大的编号 + 1，避免重名。 */
function nextVersionLabel(): string {
  const numbers = versions.value
    .map((version) => /^v(\d+)$/.exec(version.label)?.[1])
    .filter((value): value is string => value !== undefined)
    .map(Number)
  return `v${numbers.length > 0 ? Math.max(...numbers) + 1 : versions.value.length + 1}`
}

/** 新建版本会按当前生效设置整库重切，成功后自动切为当前版本。 */
async function createVersion() {
  const label = nextVersionLabel()
  creatingVersion.value = true
  notice.value = ''
  push(`开始新建 ${label}，正在重建分块…`)
  emit('buildStarted')
  const result = await buildKbIndex(props.kbId, { label })
  creatingVersion.value = false
  if (!result.ok) {
    notice.value = result.message
    push(`新建 ${label} 失败：${result.message}`)
    return
  }
  const failedNames = result.failedDocuments.map((item) => item.name).join('、')
  const buildNotice =
    result.status === 'failed'
      ? `索引 ${result.label} 构建未完成${failedNames === '' ? '' : `：${failedNames}`}`
      : result.status === 'partial'
        ? `部分文档解析失败，已沿用旧片段：${failedNames}`
        : ''
  await loadVersions()
  await load(null)
  emit('versionsChanged')
  push(
    result.status === 'failed'
      ? `索引 ${label} 构建未完成`
      : result.status === 'partial'
        ? `索引 ${label} 已建立，部分文档沿用旧片段`
        : `索引 ${label} 已建立`
  )
  // 重载本身可能写入失败原因，不能用构建提示把它盖掉
  if (buildNotice !== '' && notice.value === '') notice.value = buildNotice
}

/** v4 行为：先收起详情弹层，再由父层触发重建并给出构建结果提示。 */
function rebuildDocument() {
  emit('rebuild', props.document)
  emit('close')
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
  // 分块接口失败时 currentIvId 会是 null，用统计里的指针兜底，回滚按钮才不会整排消失
  if (currentIvId.value === null && stats.currentIndexVersionId !== null) {
    currentIvId.value = stats.currentIndexVersionId
  }
}

async function exportChunksJson() {
  exporting.value = true
  const all: KnowledgeDocumentChunk[] = []
  let cursor: string | null = null
  let aborted = false
  do {
    const requestedCursor: string | null = cursor
    const page = await fetchDocumentChunks(props.kbId, props.document.id, cursor, 100)
    if (!page.ok) {
      notice.value = page.message
      aborted = true
      break
    }
    all.push(...page.chunks)
    cursor = page.nextCursor
    // 服务端若重复返回同一游标会死循环并把导出按钮永久禁用
    if (cursor !== null && cursor === requestedCursor) {
      notice.value = '分块游标未前进，已中止导出'
      aborted = true
      break
    }
  } while (cursor !== null)
  exporting.value = false
  if (aborted) return
  if (all.length === 0) {
    notice.value = '当前索引版本下没有可导出的分块'
    return
  }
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

watch(activeView, (view) => {
  if (view === 'original') originalMounted.value = true
})

// 同一份文档再次从链路追踪跳转、只换了命中分块时，详情页不会重新挂载。
watch(
  () => props.focus,
  (next, prev) => {
    if (next === null || next === undefined) return
    if (prev !== null && prev !== undefined && next.chunkId === prev.chunkId) return
    activeView.value = 'chunks'
    void focusRequestedChunk()
  },
)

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
  grid-column: 1;
  grid-row: 1;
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

/* 三个视图共用同一高度，切换页签不改变窗口尺寸。
   v4 结构：页签只在主列，右侧栏从页签这一行开始向下贯穿，
   所以这里用网格；doc-wrap 用 display:contents 把主列与侧栏提升为直接网格项。 */
.sheet-b {
  display: grid;
  flex: 1;
  min-height: 0;
  grid-template-columns: minmax(0, 1fr) 252px;
  grid-template-rows: auto minmax(0, 1fr);
  overflow: hidden;
  padding: 0;
}

.doc-main {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  grid-column: 1;
  grid-row: 2;
}

.doc-bd {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 16px 22px 24px;
}

.doc-pane {
  animation: doc-pane-in 0.18s ease;
}

@keyframes doc-pane-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .doc-pane {
    animation: none;
  }
}

.doc-side {
  grid-column: 2;
  grid-row: 1 / span 2;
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

.vmini .id em {
  margin-left: 6px;
  padding: 1px 5px;
  border-radius: 3px;
  background: var(--color-soft);
  color: var(--color-accent);
  font-size: 10px;
  font-style: normal;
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

/* 对齐原项目 chunk-tag.css：描边标签，而不是填充色块。 */
.tag {
  display: inline-flex;
  align-items: center;
  padding: 3px 8px;
  border: 1px solid var(--color-line2);
  border-radius: 5px;
  background: var(--color-subhead, #f7f7f3);
  color: var(--color-ink3);
  font-size: 12px;
  font-weight: 600;
}

.link {
  color: var(--color-accent);
  font-size: 12px;
}

.cd-mask {
  position: fixed;
  inset: 0;
  z-index: 90;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(20, 24, 32, 0.28);
}

.cdialog {
  width: min(980px, calc(100vw - 48px));
  /* 按视口收口而不是写死 760px：矮屏上仍能完整看到「Chunk 原文」 */
  max-height: calc(100vh - 48px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-r4, 12px);
  /* 原项目弹窗用暖白底 + 满幅分区；纯白会让分区线看起来像表格框 */
  background: var(--color-bg, #fafaf7);
  box-shadow: 0 24px 64px rgba(16, 24, 40, 0.28);
}

.cd-head {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 20px 10px;
  border-bottom: 1px solid var(--color-line);
}

.cd-head b {
  color: var(--color-ink);
  font: 600 20px ui-serif, Georgia, 'Songti SC', serif;
}

.cd-x {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  color: var(--color-ink3);
  font-size: 17px;
  line-height: 1;
}

.cd-x:hover {
  background: var(--color-hover);
}

.cd-meta {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  padding: 10px 20px 12px;
  border-bottom: 1px solid var(--color-line);
  color: var(--color-ink4);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.cd-content {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 0 20px 18px;
}

.cd-summary {
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr);
  gap: 16px;
  border-bottom: 1px solid var(--color-line);
  padding: 16px 0;
}

.cd-summary-copy {
  display: grid;
  align-content: start;
  gap: 8px;
}

.cd-section {
  padding: 16px 0;
  border-bottom: 1px solid var(--color-line);
}

.cd-section--empty {
  background: var(--color-subhead, #f7f7f3);
  padding: 16px 18px;
}

.cd-sec-title {
  margin-bottom: 6px;
  color: var(--color-ink);
  font: 600 15px ui-serif, Georgia, 'Songti SC', serif;
}

.cd-hint {
  margin: 0 0 10px;
  color: var(--color-ink3);
  font-size: 12px;
  line-height: 1.7;
}

.cd-facts-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0;
  margin: 0;
  border-top: 1px solid var(--color-line);
  border-bottom: 1px solid var(--color-line);
}

.cd-fact {
  min-width: 0;
  padding: 14px 16px;
}

.cd-fact:nth-child(odd) {
  border-right: 1px solid var(--color-line);
}

.cd-fact:nth-child(-n + 2) {
  border-bottom: 1px solid var(--color-line);
}

.cd-facts-grid dt {
  margin-bottom: 6px;
  color: var(--color-ink4);
  font-size: 12px;
}

.cd-facts-grid dd {
  margin: 0;
  color: var(--color-ink2);
  font-size: 13px;
  line-height: 1.7;
  word-break: break-word;
}

.cd-empty-text {
  margin: 0 0 4px;
  color: var(--color-ink2);
  font-size: 14px;
  font-weight: 600;
}

.cd-empty-sub {
  margin: 0;
  color: var(--color-ink3);
  font-size: 13px;
  line-height: 1.75;
}

.cd-details {
  padding-top: 14px;
}

.cd-details-summary {
  margin-bottom: 8px;
  color: var(--color-ink);
  font: 600 15px ui-serif, Georgia, 'Songti SC', serif;
  cursor: pointer;
}

.cd-raw {
  margin-top: 10px;
  /* 取自原项目 chunk-tag.css 的 --strong 变体描边色，用于标记「这里是原文块」；不是 v4 主题 token。 */
  border-left: 2px solid #d8d6ff;
  background: var(--color-subhead, #f7f7f3);
  padding: 16px;
  color: var(--color-ink2);
  font-size: 13px;
  line-height: 1.85;
  white-space: pre-wrap;
  word-break: break-word;
}

.orig {
  display: grid;
  min-height: 0;
  grid-template-columns: 236px minmax(0, 1fr);
  /* 与分块/版本共用同一格：右侧栏在三个页签下都保留，切换时版心不跳 */
  grid-column: 1;
  grid-row: 2;
  overflow: hidden;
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

/* docx 渲染是异步的，但不再用遮罩/淡入：切换瞬间闪一下「正在排版」再揭开，
   会被看成页面上冒出几条线。这里直接按真实版面铺开，由库自己完成排版。 */
.docx-shell {
  flex: 1;
  min-height: 100%;
  background: #fff;
  overflow: auto;
}

/* 容器比 A4 窄时，库把页面写成固定 595.3pt 内联宽度，会溢出后被居中裁掉两侧。
   改成按容器宽度重排（与库自身的窄屏规则一致）；库用内联 style，必须 !important 才盖得住。 */
.docx-shell :deep(.docx-wrapper) {
  padding: 16px;
  background: transparent;
}

.docx-shell :deep(.docx-wrapper > section.docx) {
  width: 100% !important;
  min-height: 0 !important;
  box-shadow: none;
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
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 16px 12px 22px;
  border-top: 1px solid var(--color-line);
  background: #fcfcfd;
}

.sheet-f .left {
  margin-right: auto;
  display: flex;
  gap: 8px;
}

.btn {
  display: inline-flex;
  height: 30px;
  align-items: center;
  gap: 6px;
  padding: 0 11px;
  border: 1px solid var(--color-line2);
  border-radius: var(--radius-r2);
  background: var(--color-panel);
  color: var(--color-ink2);
  font-size: 12.5px;
  white-space: nowrap;
}

.btn:hover:not(:disabled) {
  background: #f6f7f9;
  color: var(--color-ink);
}

.btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.btn.primary {
  border-color: var(--color-accent);
  background: var(--color-accent);
  color: #fff;
}

.btn.primary:hover:not(:disabled) {
  border-color: var(--color-accent2);
  background: var(--color-accent2);
  color: #fff;
}

.btn.danger:hover:not(:disabled) {
  border-color: rgba(179, 64, 42, 0.35);
  background: var(--color-errbg, #fdeceb);
  color: var(--color-err);
}

.btn.sm {
  height: 26px;
  padding: 0 9px;
  font-size: 12px;
}

.btn :deep(svg) {
  width: 13px;
  height: 13px;
}

.chunk-more {
  display: block;
  min-width: 210px;
  margin: 14px auto 2px;
}

.chunk-end {
  margin-top: 14px;
  color: var(--color-ink4);
  font-size: 11.5px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.err {
  color: var(--color-err);
  font-size: 11.5px;
}

.progress {
  margin: -2px 0 10px;
  color: var(--color-ink3);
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

  .lab-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

.rev {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 2px;
  border-bottom: 1px solid var(--color-line);
}

.rev:last-child {
  border-bottom: 0;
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
  margin-left: 5px;
  padding: 1px 5px;
  border-radius: 999px;
  background: var(--color-sunk, #eef0f2);
  color: var(--color-ink4);
  font-size: 10px;
  font-family: var(--font-mono, ui-monospace, monospace);
}

.dsec {
  margin-bottom: 18px;
}

.dsec:last-of-type {
  margin-bottom: 0;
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
  .doc-side {
    display: none;
  }

  /* 窄屏只剩主列：页签与内容都回到第 1 列 */
  .sheet-b {
    grid-template-columns: minmax(0, 1fr);
  }

  .orig {
    grid-template-columns: 1fr;
  }
}
</style>
