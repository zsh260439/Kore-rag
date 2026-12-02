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
            <div v-else-if="loading" class="orig-skeleton" role="status" aria-live="polite">
              <div class="sk-status">
                <b>正在加载原文档</b>
                <span>读取原文件与文档信息</span>
              </div>
              <div class="skeleton sk-orig-page"></div>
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
                  </div>
                  <div v-if="versionsState === 'loading'" class="ver-skeleton" role="status" aria-live="polite">
                    <div class="sk-status">
                      <b>正在加载索引版本</b>
                      <span>读取版本记录与索引配置</span>
                    </div>
                    <div v-for="n in 3" :key="n" class="sk-ver-row">
                      <div>
                        <span class="skeleton" style="width: 142px; height: 10px"></span>
                        <span class="skeleton" style="width: 96px; height: 8px; margin-top: 8px"></span>
                      </div>
                      <span class="skeleton" style="width: 46px; height: 24px"></span>
                    </div>
                    <div class="sk-cfg-block">
                      <div v-for="n in 6" :key="n" class="sk-cfg-row">
                        <span class="skeleton" style="width: 54px; height: 9px"></span>
                        <span class="skeleton" style="width: 38%; height: 9px"></span>
                      </div>
                    </div>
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
                <div v-if="versionsState !== 'loading'" class="dsec">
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
                <div v-if="loading" class="doc-skeleton" role="status" aria-live="polite">
                  <div class="sk-status">
                    <b>正在加载分块</b>
                    <span>读取当前索引版本下的真实分块</span>
                  </div>
                  <div class="sk-doc-meta">
                    <div v-for="n in 4" :key="n">
                      <span class="skeleton" style="width: 32px; height: 8px"></span>
                      <span class="skeleton" style="width: 76px; height: 11px; margin-top: 7px"></span>
                    </div>
                  </div>
                  <div class="sk-chunk-list">
                    <div v-for="n in 5" :key="n" class="sk-chunk-row">
                      <span class="skeleton" style="width: 28px; height: 9px"></span>
                      <div class="sk-chunk-main">
                        <span class="skeleton" style="width: 94%; height: 9px"></span>
                        <span class="skeleton" style="width: 62%; height: 9px; margin-top: 8px"></span>
                        <span class="skeleton" style="width: 92px; height: 7px; margin-top: 9px"></span>
                      </div>
                      <div class="sk-chunk-struct">
                        <span class="skeleton" style="width: 72%; height: 8px"></span>
                        <span class="skeleton" style="width: 54%; height: 8px; margin-top: 8px"></span>
                      </div>
                      <span class="skeleton" style="width: 30px; height: 8px"></span>
                      <span class="skeleton" style="width: 36px; height: 8px"></span>
                      <span class="skeleton" style="width: 24px; height: 8px"></span>
                    </div>
                  </div>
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
                      <tr v-if="loadingMore" class="sk-more-row" aria-hidden="true">
                        <td colspan="6">
                          <div class="sk-more-line">
                            <span class="skeleton" style="width: 14%; height: 8px"></span>
                            <span class="skeleton" style="width: 48%; height: 8px"></span>
                            <span class="skeleton" style="width: 28%; height: 8px"></span>
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <button
                    v-if="nextCursor !== null && !loadingMore"
                    type="button"
                    class="btn chunk-more"
                    @click="load(nextCursor)"
                  >
                    加载更多 · 已显示 {{ chunks.length }} / {{ formatCount(total) }} 块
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
import {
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
}>()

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

<style scoped src="./DocumentDetailSheet.css"></style>
