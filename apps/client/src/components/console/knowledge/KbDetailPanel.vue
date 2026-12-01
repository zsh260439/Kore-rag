<template>
  <section class="kb-page" aria-label="知识库文档">
    <div class="ph">
      <div>
        <h1>
          <button type="button" class="back" aria-label="返回知识库列表" @click="emit('back')">
            <AppIcon name="i-chev" />
          </button>
          <span class="kb-name">{{ kbName }}</span>
        </h1>
        <div class="ph-sub">
          <span>{{ formatCount(stats?.documentCount) }}</span> 个文档 ·
          <span>{{ formatCount(stats?.chunkCount) }}</span> 个分块 · 索引
          <span>{{ indexVer }}</span>
        </div>
        <div v-if="buildingCounts.total > 0" class="rebuild-tip">
          正在重建：{{ buildingCounts.pending }} 篇待切分 · {{ buildingCounts.processing }} 篇处理中，列表每 2 秒自动刷新
        </div>
      </div>
      <div class="ph-r">
        <div class="ssearch lg">
          <AppIcon name="i-search" />
          <input v-model="query" type="text" placeholder="搜索文档" aria-label="搜索文档" />
        </div>
        <button
          type="button"
          class="btn"
          aria-label="打开回收站"
          @click="openTrash"
        >
          <AppIcon name="i-trash" />
          <span>回收站</span>
          <span v-if="trashCount !== 0" class="cnt">{{ formatCount(trashCount) }}</span>
        </button>
        <button
          type="button"
          class="btn"
          title="查看当前索引配置"
          aria-label="查看当前索引配置"
          @click="configOpen = true"
        >
          <AppIcon name="i-gear" />
          <span>检索参数</span>
        </button>
        <button
          type="button"
          class="btn"
          aria-label="打开命中测试"
          @click="openSearch"
        >
          <AppIcon name="i-act" />
          <span>命中测试</span>
        </button>
        <button type="button" class="btn primary" :disabled="busy" @click="openUpload">
          <AppIcon name="i-plus" />
          <span>添加文档</span>
        </button>
        <button type="button" class="btn" :disabled="busy" @click="rebuildAll">
          <AppIcon name="i-act" />
          <span>重建索引</span>
        </button>
      </div>
    </div>

    <div class="tabs" role="tablist">
      <button
        v-for="tab in tabs"
        :key="tab.key"
        type="button"
        role="tab"
        :aria-selected="activeTab === tab.key"
        class="tab"
        :class="{ on: activeTab === tab.key }"
        @click="activeTab = tab.key"
      >
        {{ tab.label }}<span>{{ formatCount(tab.count) }}</span>
      </button>
    </div>

    <div v-if="selectedIds.size > 0" class="bulk">
      <span class="cnt">已选 {{ selectedIds.size }} 项</span>
      <button type="button" class="btn sm" :disabled="busy" @click="rebuildSelected">
        <AppIcon name="i-sync" />
        <span>批量重建</span>
      </button>
      <button type="button" class="btn sm danger" :disabled="busy" @click="bulkRemoving = true">
        <AppIcon name="i-trash" />
        <span>移入回收站</span>
      </button>
      <button type="button" class="linkbtn" @click="clearSelection">取消选择</button>
    </div>

    <div v-if="detailFailed" class="loadwarn">
      <span>部分数据加载失败，展示内容可能不完整</span>
      <button type="button" @click="load()">重试</button>
    </div>

    <div v-if="detailLoading" class="empty">
      <div class="ei"><AppIcon name="i-clock" /></div>
      <b>正在加载文档</b>
      <p>正在读取真实统计与文档列表</p>
    </div>

    <div v-else :key="activeTab" class="tblwrap kb-pane">
      <div class="doc-table" role="table" aria-label="文档列表">
        <div class="doc-head" role="row">
          <div class="cb" role="columnheader">
            <input
              type="checkbox"
              aria-label="全选文档"
              :checked="allSelected"
              :indeterminate.prop="partlySelected"
              :disabled="busy || filtered.length === 0"
              @change="toggleSelectAll"
            />
          </div>
          <div role="columnheader">文档</div>
          <div class="num" role="columnheader">分块</div>
          <div class="num" role="columnheader">字数</div>
          <div role="columnheader">来源</div>
          <div role="columnheader">状态</div>
          <div class="num" role="columnheader">更新</div>
          <div class="acts2" role="columnheader"></div>
        </div>

        <div
          v-bind="containerProps"
          class="doc-scroll"
          :style="{ height: `${docViewHeight}px` }"
          role="rowgroup"
        >
          <div v-bind="wrapperProps">
            <div
              v-for="entry in virtualRows"
              :key="entry.data.id"
              class="doc-row doc-open"
              role="row"
              tabindex="0"
              :aria-label="`打开文档 ${entry.data.name}`"
              @click="openDocument(entry.data.id)"
              @keydown.enter.self="openDocument(entry.data.id)"
            >
              <div class="cb" role="cell">
                <input
                  type="checkbox"
                  :aria-label="`选择 ${entry.data.name}`"
                  :checked="selectedIds.has(entry.data.id)"
                  :disabled="busy"
                  @click.stop
                  @change="toggleSelect(entry.data.id)"
                />
              </div>
              <div role="cell">
                <div class="docn">
                  <span class="ext" :class="extClass(entry.data.ext)">{{ extLabel(entry.data.ext) }}</span>
                  <span class="nm">{{ entry.data.name }}</span>
                </div>
              </div>
              <div class="num" role="cell">{{ entry.data.chunkCount.toLocaleString() }}</div>
              <div class="num" role="cell">
                <span v-if="entry.data.charCount === null" class="dash">—</span>
                <template v-else>{{ entry.data.charCount.toLocaleString() }}</template>
              </div>
              <div class="src" role="cell">{{ entry.data.sourceLabel }}</div>
              <div role="cell">
                <StatusBadge :tone="statusTone(entry.data.status)" :label="entry.data.statusLabel" />
              </div>
              <div class="num" role="cell" :title="entry.data.updatedLabel">
                {{ entry.data.dateLabel }}
              </div>
              <div class="acts2" role="cell">
                <div class="rowact">
                  <button
                    type="button"
                    class="abtn"
                    title="重建该文档索引"
                    :aria-label="`重建 ${entry.data.name} 索引`"
                    :disabled="busy"
                    @click.stop="rebuildDocument(entry.data.id)"
                  >
                    <AppIcon name="i-sync" />
                  </button>
                  <button
                    type="button"
                    class="abtn"
                    title="移入回收站"
                    :aria-label="`删除 ${entry.data.name}`"
                    :disabled="busy"
                    @click.stop="askDeleteDocument(entry.data)"
                  >
                    <AppIcon name="i-trash" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div v-if="loaded && !detailFailed && filtered.length === 0" class="empty">
        <div class="ei"><AppIcon name="i-search" /></div>
        <b>没有匹配的文档</b>
        <p>换个关键词，或清除状态筛选</p>
      </div>
    </div>

    <div class="dgrid">
      <div class="dcard">
        <div class="dc-h">
          <h4>分块大小分布</h4>
          <span class="n">{{ formatCount(stats?.chunkCount) }} 块</span>
          <span class="r">平均 {{ stats?.averageChunks ?? '—' }} 块/文档</span>
        </div>
        <div v-if="chunkSize" class="dist">
          <div class="dist-meta">
            <span>最小 {{ chunkSize.min }}</span>
            <span>中位 {{ chunkSize.median }}</span>
            <span>最大 {{ chunkSize.max }}</span>
          </div>
          <div v-for="bucket in chunkSize.buckets" :key="bucket.label" class="dist-row">
            <span class="dl">{{ bucket.label }}</span>
            <div class="dbar"><i :style="{ width: bucketWidth(bucket.count) }"></i></div>
            <span class="dn">{{ formatCount(bucket.count) }}</span>
          </div>
        </div>
        <div v-else class="empty panel-empty">
          <div class="ei"><AppIcon name="i-chart" /></div>
          <b>暂无分布数据</b>
          <p>当前索引版本下还没有分块</p>
        </div>
      </div>
      <div class="dcard">
        <div class="dc-h">
          <h4>近 7 天命中最多</h4>
          <span class="n">按引用次数</span>
          <span class="r">共 {{ formatCount(stats?.documentCount) }} 个文档</span>
        </div>
        <div class="wlist">
          <div class="wli"><span class="nm idle-text">命中统计暂未开放</span></div>
        </div>
        <div class="dc-h panel-dc-h">
          <h4>检索参数</h4>
          <span class="r">由设置管理</span>
        </div>
        <div class="wlist">
          <div class="wli"><span class="nm idle-text">检索参数由设置模块统一管理</span></div>
        </div>
      </div>
    </div>

    <Dialog :open="uploading" @update:open="(open: boolean) => { if (!open) uploading = false }">
      <DialogContent class="w-[min(420px,calc(100vw-32px))] gap-0 rounded-r4 border-line bg-panel p-0 shadow-sh3">
        <DialogHeader class="gap-1 px-[18px] pb-3 pt-4">
          <DialogTitle class="text-[15px] font-semibold text-ink">添加文档</DialogTitle>
          <DialogDescription class="text-[12px] text-ink4">
            支持 PDF / DOCX / Markdown / 纯文本，单文件不超过 50MB；上传后立即解析并切块
          </DialogDescription>
        </DialogHeader>
        <div class="px-[18px] pb-4">
          <label class="mb-1.5 block text-[11.5px] text-ink3" for="doc-file">选择文件</label>
          <input
            id="doc-file"
            type="file"
            accept=".pdf,.docx,.md,.txt"
            class="block w-full cursor-pointer rounded-r2 border border-line bg-panel px-3 py-2 text-[12.5px] text-ink3 file:mr-3 file:rounded-r1 file:border-0 file:bg-sunk file:px-2 file:py-1 file:text-[12px] file:text-ink2"
            @change="onFilePick"
          />
          <p v-if="uploadFile" class="mt-2 font-mono text-[11px] text-ink4">
            {{ uploadFile.name }} · {{ formatBytes(uploadFile.size) }}
          </p>
          <p v-else class="mt-2 text-[11px] text-ink4">选择文件后上传，解析完成即可检索</p>
        </div>
        <DialogFooter class="gap-2 border-t border-line px-[18px] py-3">
          <Button variant="outline" size="sm" @click="uploading = false">取消</Button>
          <Button size="sm" :disabled="busy || !uploadFile" @click="submitUpload">上传</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog :open="searching" @update:open="(open: boolean) => { if (!open) searching = false }">
      <DialogContent class="max-h-[calc(100vh-48px)] w-[min(900px,calc(100vw-32px))] gap-0 overflow-hidden rounded-r4 border-line bg-panel p-0 shadow-sh3">
        <DialogHeader class="gap-1 px-[18px] pb-3 pt-4">
          <DialogTitle class="text-[15px] font-semibold text-ink">命中测试</DialogTitle>
          <DialogDescription class="text-[12px] text-ink4">
            检索侧按当前装配执行：完整管线走 BM25 + 向量 → RRF → 重排，未接入时回退关键词通道
          </DialogDescription>
        </DialogHeader>
        <div class="search-work">
          <div class="search-query">
            <label class="rew">
              <input v-model="searchRewrite" type="checkbox" aria-label="LLM 改写" />
              <span>LLM 改写</span>
              <small>查询分析后再进入召回</small>
            </label>
            <textarea
              v-model="searchQuery"
              rows="4"
              class="qbox"
              placeholder="输入一个真实问题，直接测试当前知识库的 chunk 召回效果..."
              aria-label="命中测试检索词"
              @keydown.ctrl.enter.prevent="runSearch"
            />
            <div class="search-actions">
              <Button size="sm" :disabled="searchBusy || !searchQuery.trim()" @click="runSearch">
                {{ searchBusy ? '检索中' : '检索' }}
              </Button>
              <button
                v-if="searchQuery || searchSearched"
                type="button"
                class="linkbtn"
                @click="clearSearch"
              >
                清空
              </button>
              <span v-if="searchSearched" class="rescount">{{ searchHits.length }} 条</span>
            </div>
            <div v-if="searchDebug" class="debug">
              <div class="dbg-grid">
                <div><small>候选</small><b>{{ searchDebug.candidateCount }}</b></div>
                <div><small>召回</small><b>{{ searchDebug.recalled }}</b></div>
                <div><small>保留</small><b>{{ searchDebug.kept }}</b></div>
                <div><small>耗时</small><b>{{ searchDebug.ms === null ? '—' : `${searchDebug.ms} ms` }}</b></div>
              </div>
              <div class="dbg-drops">
                丢弃：低分 {{ searchDebug.drops.low_score }} · 重复 {{ searchDebug.drops.duplicate }} ·
                预算 {{ searchDebug.drops.budget }}
              </div>
            </div>
            <p v-if="searchNotice" class="notice">{{ searchNotice }}</p>
          </div>
          <div class="search-results">
            <div class="res-h">
              <span>命中文档片段</span>
              <span>{{ searchSearched ? `${searchHits.length} 条` : '等待检索' }}</span>
            </div>
            <div v-if="!searchSearched" class="res-empty">
              <b>还没有发起命中测试</b>
              <span>左侧输入问题后，这里展示召回片段和四路分数。</span>
            </div>
            <div v-else-if="searchHits.length === 0 && !searchBusy" class="res-empty">
              <b>当前知识库下没有命中内容</b>
            </div>
            <div v-else class="res-list">
              <article v-for="hit in searchHits" :key="hit.chunkId" class="hit">
                <div class="hit-score" :class="scoreTone(hit.score)">
                  {{ scoreLabel(hit) }}
                </div>
                <div class="hit-main">
                  <div class="hit-top">
                    <span class="hit-doc">{{ hit.documentName }}</span>
                    <span v-if="hit.kept === false" class="hit-drop">
                      未入上下文 · {{ dropLabel(hit.dropReason) }}
                    </span>
                    <button type="button" class="hit-open" @click="openHitDocument(hit)">
                      查看文档
                    </button>
                  </div>
                  <p class="hit-content">{{ hit.content }}</p>
                  <div class="hit-meta">
                    <span>{{ hit.chunkId }}</span>
                    <span>{{ matchLabel(hit) }}</span>
                    <span v-if="hit.page !== null">P{{ hit.page }}</span>
                  </div>
                  <div class="hit-scores">
                    <span>BM25 {{ bm25Text(hit) }}</span>
                    <span>向量 {{ scoreText(hit.scoreDetail?.vector) }}</span>
                    <span>RRF {{ scoreText(hit.scoreDetail?.rrf) }}</span>
                    <span v-if="hit.scoreDetail?.ce !== null && hit.scoreDetail?.ce !== undefined">
                      CE {{ scoreText(hit.scoreDetail.ce) }}
                    </span>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </div>
        <DialogFooter class="gap-2 border-t border-line px-[18px] py-3">
          <Button variant="outline" size="sm" @click="searching = false">关闭</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog :open="trashOpen" @update:open="(open: boolean) => { if (!open) trashOpen = false }">
      <DialogContent class="w-[min(560px,calc(100vw-32px))] gap-0 rounded-r4 border-line bg-panel p-0 shadow-sh3">
        <DialogHeader class="gap-1 px-[18px] pb-3 pt-4">
          <DialogTitle class="text-[15px] font-semibold text-ink">回收站</DialogTitle>
          <DialogDescription class="text-[12px] text-ink4">
            删除为软删除，恢复后文档与其分块重新参与检索
          </DialogDescription>
        </DialogHeader>
        <div v-if="trashLoading" class="border-t border-line px-[18px] py-6 text-center text-[12.5px] text-ink4">
          正在加载回收站…
        </div>
        <div v-else-if="trashFailed" class="border-t border-line px-[18px] py-6 text-center text-[12.5px] text-ink4">
          回收站加载失败
          <button type="button" class="ml-2 text-accent" @click="openTrash">重试</button>
        </div>
        <div v-else-if="trashDocuments.length > 0" class="max-h-[320px] overflow-y-auto border-t border-line">
          <div
            v-for="doc in trashDocuments"
            :key="doc.id"
            class="flex items-center gap-3 border-b border-line px-[18px] py-2.5"
          >
            <div class="min-w-0 flex-1">
              <div class="truncate text-[12.5px] text-ink2">{{ doc.name }}</div>
              <div class="mt-0.5 font-mono text-[10.5px] text-ink4">
                {{ doc.chunkCount }} 块 · 删除于 {{ formatDateTime(doc.deletedAt) }}
              </div>
            </div>
            <Button size="sm" variant="outline" :disabled="busy" @click="restore(doc.id)">恢复</Button>
          </div>
        </div>
        <div v-else class="border-t border-line px-[18px] py-6 text-center text-[12.5px] text-ink4">
          回收站为空
        </div>
        <DialogFooter class="gap-2 border-t border-line px-[18px] py-3">
          <Button variant="outline" size="sm" @click="trashOpen = false">关闭</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog :open="removingDoc !== null" @update:open="(open: boolean) => { if (!open) removingDoc = null }">
      <DialogContent v-if="removingDoc" class="w-[min(400px,calc(100vw-32px))] gap-0 rounded-r4 border-line bg-panel p-0 shadow-sh3">
        <DialogHeader class="gap-1 px-[18px] pb-3 pt-4">
          <DialogTitle class="text-[15px] font-semibold text-ink">移入回收站</DialogTitle>
          <DialogDescription class="text-[12px] text-ink4">
            「{{ removingDoc.name }}」将不再参与检索，可在回收站恢复。
          </DialogDescription>
        </DialogHeader>
        <DialogFooter class="gap-2 border-t border-line px-[18px] py-3">
          <Button variant="outline" size="sm" @click="removingDoc = null">取消</Button>
          <Button variant="destructive" size="sm" :disabled="busy" @click="confirmDeleteDocument">
            移入回收站
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog :open="configOpen" @update:open="(open: boolean) => { if (!open) configOpen = false }">
      <DialogContent class="w-[min(460px,calc(100vw-32px))] gap-0 rounded-r4 border-line bg-panel p-0 shadow-sh3">
        <DialogHeader class="gap-1 px-[18px] pb-3 pt-4">
          <DialogTitle class="text-[15px] font-semibold text-ink">索引配置</DialogTitle>
          <DialogDescription class="text-[12px] text-ink4">
            {{ currentVersion ? `${currentVersion.label} · 只读快照` : '当前没有索引版本' }}；修改请到设置模块
          </DialogDescription>
        </DialogHeader>
        <div class="px-[18px] pb-4">
          <div class="pcfg">
            <div v-for="item in configItems" :key="item.label">
              <span class="k">{{ item.label }}</span><span class="v">{{ item.value }}</span>
            </div>
          </div>
        </div>
        <DialogFooter class="gap-2 border-t border-line px-[18px] py-3">
          <Button variant="outline" size="sm" @click="configOpen = false">关闭</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog :open="bulkRemoving" @update:open="(open: boolean) => { if (!open) bulkRemoving = false }">
      <DialogContent class="w-[min(400px,calc(100vw-32px))] gap-0 rounded-r4 border-line bg-panel p-0 shadow-sh3">
        <DialogHeader class="gap-1 px-[18px] pb-3 pt-4">
          <DialogTitle class="text-[15px] font-semibold text-ink">移入回收站</DialogTitle>
          <DialogDescription class="text-[12px] text-ink4">
            已选 {{ selectedIds.size }} 份文档将不再参与检索，可在回收站逐份恢复。
          </DialogDescription>
        </DialogHeader>
        <DialogFooter class="gap-2 border-t border-line px-[18px] py-3">
          <Button variant="outline" size="sm" @click="bulkRemoving = false">取消</Button>
          <Button variant="destructive" size="sm" :disabled="busy" @click="confirmBulkRemove">
            移入回收站
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <DocumentDetailSheet
      v-if="selectedDocument"
      :kb-id="kbId"
      :document="selectedDocument"
      :focus="sheetFocus ?? (!focusConsumed && selectedDocument.id === initialDocumentId ? focus : null)"
      @close="closeSheet"
      @delete="askDeleteFromSheet"
      @rebuild="rebuildFromSheet"
      @versions-changed="refreshAfterVersionChange"
      @build-started="startRebuildWatch"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useVirtualList } from '@vueuse/core'
import type {
  KnowledgeDocumentSummary,
  KnowledgeSearchHit,
  KnowledgeSearchDebug,
  KnowledgeTrashDocument,
} from '@kore/share-type'
import type { ChunkFocus } from '@/types/knowledge'
import {
  buildKbIndex,
  deleteDocument,
  fetchKbDetail,
  fetchKbTrash,
  fetchKnowledgeBases,
  restoreDocument,
  searchKb,
  uploadDocument,
  type KbStats,
} from '@/api/knowledge'
import {
  invalidateKnowledgeReadCache,
  knowledgeCacheKey,
  readKnowledgeSnapshot,
  writeKnowledgeSnapshot,
} from '@/api/knowledge-cache'
import AppIcon from '@/components/ui/AppIcon.vue'
import DocumentDetailSheet from './DocumentDetailSheet.vue'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/composables/use-toast'
import { resolveBaseUrl } from '@/api/chat-transport'
import StatusBadge from './StatusBadge.vue'
import {
  formatCount,
  formatDateTime,
  indexBuildNotice,
  matchesTab,
  statusTone,
  toDocRows,
  toDocTabs,
  writeFailureNotice,
  type DocRowModel,
  type DocTabKey,
} from './kb-mappers'

const props = defineProps<{
  kbId: string
  initialDocumentId?: string | null
  focus?: ChunkFocus | null
}>()
const emit = defineEmits<{ back: [] }>()

interface DetailSnapshot {
  stats: KbStats | null
  documents: KnowledgeDocumentSummary[]
  kbName: string
}

const DETAIL_SNAPSHOT_KEY = `ui:kb|${resolveBaseUrl()}|${props.kbId}`
const restored = readKnowledgeSnapshot<DetailSnapshot>(DETAIL_SNAPSHOT_KEY)
const stats = ref<KbStats | null>(restored?.stats ?? null)
const documents = ref<KnowledgeDocumentSummary[]>(restored?.documents ?? [])
const kbName = ref(restored?.kbName ?? props.kbId)
const loaded = ref(restored !== null)
const detailLoading = ref(restored === null)
const detailFailed = ref(false)
const busy = ref(false)
const uploading = ref(false)
const uploadFile = ref<File | null>(null)
const removingDoc = ref<{ id: string; name: string } | null>(null)
const trashOpen = ref(false)
const trashLoading = ref(false)
const trashFailed = ref(false)
const trashDocuments = ref<KnowledgeTrashDocument[]>([])
const searching = ref(false)
const searchQuery = ref('')
const searchHits = ref<KnowledgeSearchHit[]>([])
const searchDebug = ref<KnowledgeSearchDebug | null>(null)
const searchSearched = ref(false)
const searchBusy = ref(false)
const searchNotice = ref('')
const selectedDocument = ref<KnowledgeDocumentSummary | null>(null)
const sheetFocus = ref<ChunkFocus | null>(null)
const selectedIds = ref(new Set<string>())
const bulkRemoving = ref(false)
const configOpen = ref(false)
/** 深链 focus 只消费一次：关掉详情后从列表重开同一文档应回到顶部，而不是再弹上次的命中分块。 */
const focusConsumed = ref(false)
const { push } = useToast()

const REWRITE_STORAGE_KEY = 'koreai.retrieval.rewrite-enabled'

function readRewritePreference(): boolean {
  try {
    const stored = localStorage.getItem(REWRITE_STORAGE_KEY)
    return stored === null ? true : stored === 'true'
  } catch {
    return true
  }
}

const searchRewrite = ref(readRewritePreference())
watch(searchRewrite, (enabled) => {
  try {
    localStorage.setItem(REWRITE_STORAGE_KEY, String(enabled))
  } catch {
    // 隐私模式禁用存储时只保留当前选择，不影响检索
  }
})

function openDocument(id: string) {
  sheetFocus.value = null
  selectedDocument.value = documents.value.find((doc) => doc.id === id) ?? null
}

function closeSheet() {
  focusConsumed.value = true
  sheetFocus.value = null
  selectedDocument.value = null
}

function askDeleteFromSheet(document: KnowledgeDocumentSummary) {
  closeSheet()
  removingDoc.value = { id: document.id, name: document.name }
}

const query = ref('')
const activeTab = ref<DocTabKey>('all')

let pollTimer: ReturnType<typeof setInterval> | null = null
let pollStartedAt = 0
const POLL_INTERVAL_MS = 2000
const POLL_MAX_MS = 15 * 60 * 1000

/** 重建进度：待切分 + 处理中，两个数都来自服务端文档状态，不靠前端猜。 */
const buildingCounts = computed(() => {
  let pending = 0
  let processing = 0
  for (const doc of documents.value) {
    if (doc.status === 'pending') pending += 1
    else if (doc.status === 'processing') processing += 1
  }
  return { pending, processing, total: pending + processing }
})

function stopRebuildWatch(): void {
  if (pollTimer !== null) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

/**
 * 重建期间每 2 秒回读一次文档状态：进入页面看到「待切分/处理中」也能持续更新，
 * 切完一篇就从处理中列表消失，不需要手动刷新。重建结束或超时后自动停。
 */
function startRebuildWatch(): void {
  if (pollTimer !== null) return
  pollStartedAt = Date.now()
  pollTimer = setInterval(() => {
    if (Date.now() - pollStartedAt > POLL_MAX_MS) {
      stopRebuildWatch()
      return
    }
    if (detailLoading.value) return
    // 轮询必须绕过 60 秒读缓存，否则看到的还是上一帧状态
    invalidateKnowledgeReadCache(knowledgeCacheKey('kb', props.kbId))
    void load({ preserveSelection: true, silent: true })
  }, POLL_INTERVAL_MS)
}

async function load(options: { preserveSelection?: boolean; silent?: boolean } = {}) {
  if (!options.silent) detailLoading.value = true
  const [detail, listResult] = await Promise.all([fetchKbDetail(props.kbId), fetchKnowledgeBases()])
  detailFailed.value = !detail.ok
  stats.value = detail.stats
  documents.value = detail.documents
  const matched = listResult.knowledgeBases.find((kb) => kb.id === props.kbId)
  kbName.value = matched?.name ?? props.kbId
  loaded.value = true
  detailLoading.value = false
  if (detail.ok) {
    writeKnowledgeSnapshot(DETAIL_SNAPSHOT_KEY, {
      stats: stats.value,
      documents: documents.value,
      kbName: kbName.value,
    })
  }
  if (!options.preserveSelection) selectedIds.value = new Set()
  // 只有未消费的深链才在重载后恢复详情，否则上传/删除后的刷新会反复弹出用户已关掉的文档
  if (props.initialDocumentId && !focusConsumed.value) openDocument(props.initialDocumentId)
  if (buildingCounts.value.total > 0) startRebuildWatch()
  else stopRebuildWatch()
}

function openUpload() {
  uploadFile.value = null
  uploading.value = true
}

function onFilePick(event: Event) {
  uploadFile.value = (event.target as HTMLInputElement).files?.[0] ?? null
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

async function submitUpload() {
  if (uploadFile.value === null) return
  busy.value = true
  const result = await uploadDocument(props.kbId, uploadFile.value)
  busy.value = false
  if (!result.ok) {
    push(writeFailureNotice(result))
    return
  }
  uploading.value = false
  const { indexing } = result
  push(
    indexing.status === 'indexed'
      ? `已上传并切分 ${indexing.chunks} 块` +
        (indexing.embeddedChunks === indexing.chunks
          ? '，向量已生成'
          : `；向量未生成：${indexing.embeddingError ?? '未知原因'}`)
      : `已上传，但解析失败：${indexing.reason ?? '未知原因'}`
  )
  await load()
}

function askDeleteDocument(row: { id: string; name: string }) {
  removingDoc.value = { id: row.id, name: row.name }
}

async function confirmDeleteDocument() {
  if (removingDoc.value === null) return
  busy.value = true
  const result = await deleteDocument(props.kbId, removingDoc.value.id)
  busy.value = false
  if (!result.ok) {
    push(writeFailureNotice(result))
    return
  }
  removingDoc.value = null
  push('已移入回收站')
  await load()
}

async function openTrash() {
  trashOpen.value = true
  trashLoading.value = true
  trashFailed.value = false
  const result = await fetchKbTrash(props.kbId)
  trashDocuments.value = result.documents
  trashFailed.value = !result.ok
  trashLoading.value = false
}

async function restore(documentId: string) {
  busy.value = true
  const result = await restoreDocument(props.kbId, documentId)
  busy.value = false
  if (!result.ok) {
    push(writeFailureNotice(result))
    return
  }
  push('已恢复文档')
  await Promise.all([load(), openTrash()])
}

async function rebuildDocument(documentId: string) {
  busy.value = true
  push('开始重建该文档分块，完成后状态会自动更新')
  startRebuildWatch()
  const result = await buildKbIndex(props.kbId, { documentIds: [documentId] })
  busy.value = false
  if (!result.ok) {
    push(writeFailureNotice(result))
    return
  }
  push(indexBuildNotice(result))
  if (result.status !== 'failed') await load()
}

/** 每个知识库自己的整库重建入口：按当前设置新建一个索引版本。 */
function nextVersionLabel(): string {
  const versions = stats.value?.indexVersions ?? []
  const numbers = versions
    .map((version) => /^v(\d+)$/.exec(version.label)?.[1])
    .filter((value): value is string => value !== undefined)
    .map(Number)
  return `v${numbers.length > 0 ? Math.max(...numbers) + 1 : versions.length + 1}`
}

async function rebuildAll() {
  busy.value = true
  const label = nextVersionLabel()
  push(`开始新建 ${label}，正在重建分块…`)
  startRebuildWatch()
  const result = await buildKbIndex(props.kbId, { label })
  busy.value = false
  if (!result.ok) {
    push(writeFailureNotice(result))
    return
  }
  push(indexBuildNotice(result))
  await load()
}

/** 详情弹层里的「重建索引」复用同一构建入口，完成后回读文档列表。 */
async function rebuildFromSheet(document: KnowledgeDocumentSummary) {
  await rebuildDocument(document.id)
}

/** 弹层里新建版本或回滚后，页头的版本徽标与检索参数也要跟着换，不能等下次进库。 */
function refreshAfterVersionChange() {
  void load()
}

function toggleSelect(id: string) {
  const next = new Set(selectedIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selectedIds.value = next
}

function clearSelection() {
  selectedIds.value = new Set()
}

const allSelected = computed(() => {
  const rows = filtered.value
  return rows.length > 0 && rows.every((row) => selectedIds.value.has(row.id))
})

const partlySelected = computed(() => selectedIds.value.size > 0 && !allSelected.value)

function toggleSelectAll() {
  selectedIds.value = allSelected.value
    ? new Set()
    : new Set(filtered.value.map((row) => row.id))
}

/** 批量重建沿用当前版本：一次请求重切选中文档，失败文档沿用旧片段。 */
async function rebuildSelected() {
  const ids = [...selectedIds.value]
  if (ids.length === 0) return
  busy.value = true
  push(`开始重建 ${ids.length} 篇文档的分块，完成后状态会自动更新`)
  startRebuildWatch()
  const result = await buildKbIndex(props.kbId, { documentIds: ids })
  busy.value = false
  if (!result.ok) {
    push(writeFailureNotice(result))
    return
  }
  push(indexBuildNotice(result))
  await load()
}

async function confirmBulkRemove() {
  const ids = [...selectedIds.value]
  bulkRemoving.value = false
  if (ids.length === 0) return
  busy.value = true
  const failures: string[] = []
  const failedIds: string[] = []
  for (const id of ids) {
    const result = await deleteDocument(props.kbId, id)
    if (!result.ok) {
      failures.push(result.message)
      failedIds.push(id)
    }
  }
  busy.value = false
  push(
    failures.length === 0
      ? `已移入回收站 ${ids.length} 份文档`
      : `${ids.length - failures.length} 份已移入回收站，${failures.length} 份失败：${failures.slice(0, 3).join('；')}${failures.length > 3 ? ' 等' : ''}`,
  )
  await load()
  // 刷新会清空选择；把失败的留在选中态，用户可以直接重试
  if (failedIds.length > 0) selectedIds.value = new Set(failedIds)
}

function openSearch() {
  searching.value = true
}

function clearSearch() {
  searchQuery.value = ''
  searchHits.value = []
  searchDebug.value = null
  searchSearched.value = false
  searchNotice.value = ''
}

async function runSearch() {
  if (searchBusy.value) return
  const query = searchQuery.value.trim()
  if (!query) return
  searchBusy.value = true
  searchSearched.value = true
  // 不传 topK：由服务端按当前生效设置（retrieval.previewTopK）决定命中条数
  const result = await searchKb(props.kbId, { query, rewrite: searchRewrite.value })
  searchBusy.value = false
  if (!result.ok) {
    searchNotice.value =
      result.code === 'INDEX_BUILD_PENDING'
        ? `检索未开放：${result.message}`
        : writeFailureNotice(result)
    searchHits.value = []
    searchDebug.value = null
    return
  }
  searchHits.value = result.hits
  searchDebug.value = result.debug ?? null
  searchNotice.value =
    result.hits.length === 0
      ? '该关键词在当前索引版本下没有命中'
      : result.debug === null || result.debug === undefined
        ? '当前走关键词通道兜底；完整管线接入后显示融合分数与漏斗'
        : ''
}

function openHitDocument(hit: KnowledgeSearchHit) {
  const doc = documents.value.find((item) => item.id === hit.documentId)
  if (doc === undefined) {
    push('该命中文档不在当前列表中')
    return
  }
  searching.value = false
  sheetFocus.value = { chunkId: hit.chunkId, page: hit.page, section: hit.section }
  selectedDocument.value = doc
}

function scoreTone(score: number | undefined): string {
  if (score === undefined) return 'muted'
  if (score >= 80) return 'success'
  if (score >= 60) return 'warn'
  return 'muted'
}

function scoreLabel(hit: KnowledgeSearchHit): string {
  return hit.score === undefined ? '—' : hit.score.toFixed(2)
}

function scoreText(value: number | null | undefined): string {
  return typeof value === 'number' ? value.toFixed(4) : '-'
}

function bm25Text(hit: KnowledgeSearchHit): string {
  return hit.scoreDetail === undefined ? scoreText(hit.bm25Score) : scoreText(hit.scoreDetail.bm25)
}

function matchLabel(hit: KnowledgeSearchHit): string {
  if (hit.scoreDetail === undefined) return 'BM25'
  const bm25 = hit.scoreDetail?.bm25 !== null && hit.scoreDetail?.bm25 !== undefined
  const vector = hit.scoreDetail?.vector !== null && hit.scoreDetail?.vector !== undefined
  if (bm25 && vector) return 'BM25 + 向量'
  if (bm25) return 'BM25'
  if (vector) return '向量'
  return '未标记'
}

function dropLabel(reason: KnowledgeSearchHit['dropReason']): string {
  if (reason === 'low_score') return '低于阈值'
  if (reason === 'budget') return '上下文预算'
  return '未保留'
}

// 快照命中就直接渲染上次的数据，不再请求、不再显示「正在加载」；
// 只有首次进入或写操作让快照失效时才走网络。
onMounted(() => {
  if (restored === null) {
    void load()
    return
  }
  if (props.initialDocumentId && !focusConsumed.value) openDocument(props.initialDocumentId)
  if (buildingCounts.value.total > 0) startRebuildWatch()
})
onBeforeUnmount(stopRebuildWatch)

// 同一次会话里再次从链路追踪跳转（同一知识库、另一份文档）不会重新挂载本组件，
// 只靠 onMounted 读取 initialDocumentId 会停在列表页，所以跟随入参变化再打开一次。
watch(
  () => props.initialDocumentId,
  (id) => {
    if (!id) return
    focusConsumed.value = false
    openDocument(id)
  },
)

const tabs = computed(() => toDocTabs(stats.value))
const docRows = computed<DocRowModel[]>(() => toDocRows(documents.value))

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  return docRows.value.filter((doc) => {
    if (!matchesTab(doc, activeTab.value)) return false
    return !q || doc.name.toLowerCase().includes(q)
  })
})

const DOC_ROW_HEIGHT = 48
const DOC_VIEWPORT_MAX = 520
const { list: virtualRows, containerProps, wrapperProps, scrollTo } = useVirtualList(filtered, {
  itemHeight: DOC_ROW_HEIGHT,
  overscan: 6,
})
// 视口高度取整行倍数，避免滚动区底部出现被裁掉一半的行。
const DOC_VIEWPORT_ROWS = Math.floor(DOC_VIEWPORT_MAX / DOC_ROW_HEIGHT)
const docViewHeight = computed(() =>
  Math.min(filtered.value.length * DOC_ROW_HEIGHT, DOC_VIEWPORT_ROWS * DOC_ROW_HEIGHT),
)

// 只跟随筛选条件清选择/回顶：重建轮询每 2 秒换一次 documents 数组，
// 若监听 filtered 会把用户的选择和滚动位置一起重置。
watch([activeTab, query], () => {
  clearSelection()
  void nextTick(() => scrollTo(0))
})

const currentVersion = computed(() => {
  const versions = stats.value?.indexVersions ?? []
  const currentId = stats.value?.currentIndexVersionId
  return (currentId ? versions.find((version) => version.id === currentId) : undefined) ?? versions.at(-1) ?? null
})
const indexVer = computed(() => currentVersion.value?.label ?? '—')
const configItems = computed(() => {
  const manifest = currentVersion.value?.manifest
  return [
    { label: '解析器', value: manifest?.parser ?? '—' },
    { label: '分块策略', value: manifest?.chunkStrategy ?? '—' },
    { label: 'chunk_size', value: manifest?.chunkSize === null || manifest?.chunkSize === undefined ? '—' : String(manifest.chunkSize) },
    { label: 'overlap', value: manifest?.chunkOverlap === null || manifest?.chunkOverlap === undefined ? '—' : String(manifest.chunkOverlap) },
    {
      label: '向量模型',
      value:
        manifest?.embeddingModel === null || manifest?.embeddingModel === undefined
          ? '—'
          : `${manifest.embeddingModel}${manifest.embeddingDimensions === null || manifest.embeddingDimensions === undefined ? '' : ` · ${manifest.embeddingDimensions}`}`,
    },
    { label: '距离度量', value: manifest?.distanceMetric ?? '—' },
  ]
})
const trashCount = computed(() => stats.value?.documents.deleted ?? null)
const chunkSize = computed(() => stats.value?.chunkSize ?? null)
const maxBucketCount = computed(() =>
  Math.max(1, ...(chunkSize.value?.buckets.map((bucket) => bucket.count) ?? [0])),
)

function bucketWidth(count: number): string {
  return `${Math.round((count / maxBucketCount.value) * 100)}%`
}

function extClass(ext: string): string {
  if (ext === 'md') return 'md'
  if (ext === 'pdf') return 'pdf'
  return ''
}

function extLabel(ext: string): string {
  return ext === '—' ? '—' : ext.toUpperCase()
}

</script>

<style scoped>
.kb-page {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  width: 100%;
  max-width: 1240px;
  margin: 0 auto;
  padding: 24px 32px 56px;
}

.ph {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 20px;
}

.ph > div:first-child {
  min-width: 0;
}

.ph h1 {
  display: flex;
  align-items: center;
  font-size: 24px;
  font-weight: 650;
  line-height: 30px;
  letter-spacing: -0.018em;
  color: var(--color-ink);
}

.back {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  margin-right: 6px;
  border-radius: var(--radius-r1);
  color: var(--color-ink4);
}

.back svg {
  width: 15px;
  height: 15px;
  transform: rotate(180deg);
}

.back:hover {
  background: var(--color-sunk);
  color: var(--color-ink);
}

.kb-name {
  font-size: 24px;
  font-weight: 650;
  line-height: 30px;
  color: var(--color-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ph-sub {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  font-size: 12.5px;
  line-height: 18.75px;
  color: var(--color-ink4);
}

.rebuild-tip {
  margin-top: 6px;
  font-size: 12px;
  color: var(--color-accent);
}

.ph-r {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: nowrap;
  flex: none;
  min-width: 0;
  padding-bottom: 2px;
}

.btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 31px;
  padding: 0 12px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-r2);
  background: var(--color-panel);
  font-size: 12.5px;
  font-weight: 500;
  line-height: 18.75px;
  color: var(--color-ink2);
  white-space: nowrap;
}

.btn svg {
  width: 13px;
  height: 13px;
}

.btn.primary {
  border-color: var(--color-accent);
  background: var(--color-accent);
  color: var(--color-panel);
}

.btn:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.btn:disabled:hover {
  border-color: var(--color-line2);
  background: var(--color-panel);
  color: var(--color-ink2);
}

.btn.sm {
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
}

.btn.danger {
  border-color: #e8c9c5;
  color: #a63b32;
}

.linkbtn {
  height: 28px;
  padding: 0 6px;
  border: 0;
  background: transparent;
  font-size: 12px;
  color: var(--color-ink3);
}

.linkbtn:hover {
  color: var(--color-accent);
}

.bulk {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 10px;
  padding: 8px 12px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-r2);
  background: var(--color-sunk);
  font-size: 12px;
  color: var(--color-ink2);
}

.bulk .cnt {
  margin-right: auto;
  color: var(--color-ink3);
}

.search-work {
  display: grid;
  grid-template-columns: minmax(300px, 380px) minmax(0, 1fr);
  min-height: 360px;
  border-top: 1px solid var(--color-line);
}

.search-query {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 18px;
  border-right: 1px solid var(--color-line);
  background: var(--color-side, #fcfcf9);
}

.rew {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--color-ink2);
}

.rew small {
  color: var(--color-ink4);
  font-size: 10.5px;
}

.qbox {
  width: 100%;
  min-height: 150px;
  resize: vertical;
  border: 1px solid var(--color-line);
  border-left: 3px solid var(--color-accent);
  border-radius: var(--radius-r2);
  background: var(--color-panel);
  padding: 12px 14px;
  font-size: 13px;
  line-height: 1.7;
  color: var(--color-ink);
  outline: none;
}

.qbox:focus {
  border-color: var(--color-accent);
}

.search-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.rescount {
  margin-left: auto;
  font-size: 11px;
  color: var(--color-ink4);
}

.debug {
  border: 1px solid var(--color-line);
  border-radius: var(--radius-r2);
  background: var(--color-panel);
  padding: 10px 12px;
}

.dbg-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}

.dbg-grid small {
  display: block;
  font-size: 10px;
  color: var(--color-ink4);
}

.dbg-grid b {
  font-size: 13px;
  color: var(--color-ink);
  font-variant-numeric: tabular-nums;
}

.dbg-drops {
  margin-top: 8px;
  font-size: 10.5px;
  color: var(--color-ink4);
}

.notice {
  font-size: 11.5px;
  color: var(--color-ink4);
}

.search-results {
  display: flex;
  min-width: 0;
  flex-direction: column;
  background: var(--color-sunk);
}

.res-h {
  display: flex;
  justify-content: space-between;
  padding: 10px 16px;
  border-bottom: 1px solid var(--color-line);
  font-size: 11px;
  color: var(--color-ink4);
}

.res-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 520px;
  overflow: auto;
  padding: 12px 16px;
}

.res-empty {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 36px 18px;
  text-align: center;
  font-size: 12px;
  color: var(--color-ink4);
}

.res-empty b {
  font-size: 13px;
  color: var(--color-ink2);
}

.hit {
  display: grid;
  grid-template-columns: 68px minmax(0, 1fr);
  gap: 12px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-r2);
  padding: 12px;
  background: var(--color-panel);
}

.hit-score {
  display: grid;
  place-items: center;
  min-height: 64px;
  border-radius: var(--radius-r1);
  font-size: 16px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.hit-score.success {
  background: #ccfbf1;
  color: #0f766e;
}

.hit-score.warn {
  background: #fef3c7;
  color: #b45309;
}

.hit-score.muted {
  background: #e2e8f0;
  color: #334155;
}

.hit-main {
  min-width: 0;
}

.hit-top {
  display: flex;
  align-items: center;
  gap: 8px;
}

.hit-doc {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--color-ink2);
}

.hit-drop {
  flex: none;
  border-radius: 999px;
  padding: 1px 7px;
  background: #fef3c7;
  color: #b45309;
  font-size: 10px;
}

.hit-open {
  margin-left: auto;
  flex: none;
  border: 0;
  background: transparent;
  color: var(--color-accent);
  font-size: 11.5px;
}

.hit-content {
  display: -webkit-box;
  overflow: hidden;
  margin-top: 8px;
  border-left: 2px solid var(--color-line2);
  padding-left: 10px;
  color: var(--color-ink3);
  font-size: 12.5px;
  line-height: 1.75;
  white-space: pre-wrap;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

.hit-meta {
  display: flex;
  gap: 10px;
  margin-top: 7px;
  color: var(--color-ink4);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10px;
}

.hit-scores {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 6px;
  color: var(--color-ink4);
  font-size: 10.5px;
}

@media (max-width: 760px) {
  .search-work {
    grid-template-columns: 1fr;
  }

  .search-query {
    border-right: 0;
    border-bottom: 1px solid var(--color-line);
  }

  .dbg-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.pcfg {
  overflow: hidden;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-r2);
}

.pcfg > div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 11px;
  border-bottom: 1px solid var(--color-line);
  font-size: 12px;
}

.pcfg > div:last-child {
  border-bottom: 0;
}

.pcfg .k {
  color: var(--color-ink3);
}

.pcfg .v {
  color: var(--color-ink);
  text-align: right;
}

.cnt {
  min-width: 16px;
  height: 16px;
  margin-left: 5px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--color-sunk);
  color: var(--color-ink4);
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  line-height: 16px;
  text-align: center;
}

.ssearch {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--color-ink4);
}

.ssearch.lg {
  width: 220px;
  height: 31px;
  padding: 0 12px;
  border: 1px solid var(--color-line2);
  border-radius: 999px;
  background: var(--color-panel);
}

.ssearch.lg:hover {
  border-color: var(--color-line3);
}

.ssearch.lg:focus-within {
  border-color: rgba(23, 107, 117, 0.45);
  box-shadow: 0 0 0 3px rgb(23 107 117 / 0.07);
}

.ssearch svg {
  width: 13px;
  height: 13px;
  flex: none;
}

.ssearch input {
  flex: 1;
  min-width: 0;
  border: 0;
  background: transparent;
  font-size: 12.5px;
  color: var(--color-ink);
  outline: none;
  box-shadow: none;
}

.ssearch input:focus,
.ssearch input:focus-visible {
  outline: none;
  box-shadow: none;
}

.ssearch input::placeholder {
  color: var(--color-ink4);
}

.tabs {
  display: flex;
  align-items: center;
  gap: 2px;
  height: 35px;
  border-bottom: 1px solid var(--color-line);
}

.loadwarn {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 12px;
  border: 1px solid var(--color-warn-line);
  border-radius: var(--radius-r2);
  background: var(--color-warnbg);
  color: var(--color-warn-ink);
  font-size: 12px;
}

.loadwarn button {
  margin-left: auto;
  color: var(--color-accent);
  font-weight: 500;
}

.tab {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 11px;
  border-radius: var(--radius-r1) var(--radius-r1) 0 0;
  font-size: 12.5px;
  font-weight: 500;
  line-height: 18.75px;
  color: var(--color-ink4);
  transition: color 0.16s, background 0.16s;
}

.tab:hover {
  color: var(--color-ink);
  background: var(--color-sunk);
}

.tab.on {
  color: var(--color-ink);
}

.tab.on::after {
  content: '';
  position: absolute;
  left: 10px;
  right: 10px;
  bottom: -1px;
  height: 1.5px;
  border-radius: 2px;
  background: var(--color-accent);
}

.tab span {
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 500;
  line-height: 1;
  color: var(--color-ink4);
  font-variant-numeric: tabular-nums;
}

.tblwrap {
  overflow-x: auto;
  overflow-y: hidden;
  border: 1px solid var(--color-line);
  border-top: 0;
  border-radius: 0 0 var(--radius-r4) var(--radius-r4);
  background: var(--color-panel);
}

.kb-pane {
  animation: kb-pane-in 0.18s ease;
}

@keyframes kb-pane-in {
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
  .kb-pane {
    animation: none;
  }
}

.doc-table {
  /* 列宽对齐 koreai-app.html 1440×900 实测（36/自适应/65/90/100/109/127/75/81）。 */
  --doc-cols: 36px minmax(180px, 1fr) 65px 90px 100px 109px 75px 81px;
  width: 100%;
  min-width: 760px;
  font-size: 13px;
}

.doc-head {
  display: grid;
  grid-template-columns: var(--doc-cols);
  align-items: center;
  height: 38px;
  border-bottom: 1px solid var(--color-line);
  background: var(--color-sunk);
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  white-space: nowrap;
  color: var(--color-ink4);
}

.doc-head > div {
  min-width: 0;
  padding: 0 12px;
}

.doc-head .num {
  text-align: right;
  font-size: 12px;
  color: var(--color-ink3);
}

.doc-head .cb {
  padding-left: 12px;
  padding-right: 0;
}

.doc-scroll {
  overflow-x: hidden;
  overscroll-behavior: contain;
}

.doc-row {
  display: grid;
  grid-template-columns: var(--doc-cols);
  align-items: center;
  box-sizing: border-box;
  height: 48px;
  border-bottom: 1px solid var(--color-line);
  color: var(--color-ink2);
  transition: background 0.14s;
}

.doc-row > div {
  min-width: 0;
  padding: 0 12px;
}

.doc-row:hover {
  background: #f7f6f1;
}

.doc-open {
  cursor: pointer;
}

.doc-open:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: -2px;
}

.doc-row .num {
  text-align: right;
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1;
  color: var(--color-ink3);
  font-variant-numeric: tabular-nums;
}

.doc-row .cb {
  padding-left: 12px;
  padding-right: 0;
}

.doc-head input[type='checkbox'],
.doc-row input[type='checkbox'] {
  width: 13px;
  height: 13px;
  accent-color: var(--color-accent);
  cursor: pointer;
  vertical-align: middle;
}

.docn {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}

.ext {
  display: grid;
  place-items: center;
  flex: none;
  width: 22px;
  height: 22px;
  border: 1px solid var(--color-line);
  border-radius: 4px;
  background: var(--color-sunk);
  color: var(--color-ink3);
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: 0.02em;
}

.ext.md {
  border-color: transparent;
  background: var(--color-soft);
  color: var(--color-accent);
}

.ext.pdf {
  border-color: transparent;
  background: var(--color-errbg);
  color: var(--color-err);
}

.nm {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 36ch;
  font-weight: 500;
  color: var(--color-ink);
}

.src {
  font-size: 12.5px;
  color: var(--color-ink3);
}

.dash {
  color: var(--color-ink4);
}

.acts2 {
  text-align: right;
}

.rowact {
  display: flex;
  justify-content: flex-end;
  gap: 1px;
  opacity: 0;
  transition: opacity 0.16s;
}

.doc-row:hover .rowact,
.doc-row:focus-within .rowact {
  opacity: 1;
}

.abtn {
  display: grid;
  place-items: center;
  width: 28px;
  height: 26px;
  border-radius: var(--radius-r1);
  color: var(--color-ink4);
}

.abtn svg {
  width: 15px;
  height: 15px;
}

.abtn:hover {
  background: var(--color-hover2);
  color: var(--color-ink);
}

.abtn:disabled {
  cursor: not-allowed;
  opacity: 0.3;
}

.abtn:disabled:hover {
  background: transparent;
  color: var(--color-ink4);
}

.dgrid {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr);
  gap: 16px;
  margin-top: 16px;
}

.dcard {
  padding: 13px 15px 15px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-r4);
  background: var(--color-panel);
}

.dc-h {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 11px;
}

.dc-h h4 {
  font-size: 11.5px;
  font-weight: 600;
  line-height: 17.25px;
  color: var(--color-ink);
}

.dc-h .n {
  font-size: 10.5px;
  line-height: 15.75px;
  color: var(--color-ink4);
}

.dc-h .r {
  margin-left: auto;
  font-size: 10.5px;
  line-height: 15.75px;
  color: var(--color-ink4);
}

.panel-dc-h {
  margin: 14px 0 8px;
}

.dist {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.dist-meta {
  display: flex;
  gap: 12px;
  font-size: 10.5px;
  color: var(--color-ink4);
}

.dist-row {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr) 44px;
  align-items: center;
  gap: 9px;
  font-size: 11px;
  color: var(--color-ink3);
}

.dist-row .dl {
  font-variant-numeric: tabular-nums;
}

.dist-row .dbar {
  height: 8px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--color-sunk);
}

.dist-row .dbar i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--color-accent);
  transition: width 0.35s cubic-bezier(0.2, 0.7, 0.3, 1);
}

.dist-row .dn {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.wlist {
  display: flex;
  flex-direction: column;
  margin-top: 2px;
}

.wli {
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 34px;
  padding: 7px 0;
  border-bottom: 1px solid var(--color-line);
  font-size: 12.5px;
  color: var(--color-ink2);
}

.wli:last-child {
  border-bottom: 0;
}

.wli .nm {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.idle-text {
  color: var(--color-ink4);
}

.empty {
  padding: 44px 16px;
  text-align: center;
  color: var(--color-ink3);
}

.empty.panel-empty {
  padding: 28px 16px;
}

.empty .ei {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  margin: 0 auto 12px;
  border-radius: 50%;
  background: var(--color-sunk);
  color: var(--color-ink4);
}

.empty .ei svg {
  width: 16px;
  height: 16px;
}

.empty b {
  display: block;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--color-ink2);
  margin-bottom: 5px;
}

.empty p {
  font-size: 12.5px;
  color: var(--color-ink4);
}
</style>
