<template>
  <section class="kb-page" aria-label="知识库文档">
    <div class="ph">
      <div>
        <h1>
          <button type="button" class="back" aria-label="返回知识库列表" @click="emit('back')">
            <AppIcon name="i-chev" />
          </button>
          <span class="kb-name">{{ loaded ? kbName || '知识库' : '正在加载知识库…' }}</span>
        </h1>
        <div v-if="loaded" class="ph-sub">
          <span>{{ formatCount(stats?.documentCount) }}</span> 个文档 ·
          <span>{{ formatCount(stats?.chunkCount) }}</span> 个分块 · 索引
          <span>{{ indexVer }}</span>
        </div>
        <div v-else class="ph-sub">正在读取真实统计与文档列表…</div>
        <div v-if="buildingCounts.total > 0" class="rebuild-tip">
          正在重建：{{ buildingCounts.pending }} 篇待切分 · {{ buildingCounts.processing }} 篇处理中，列表每 2 秒自动刷新
        </div>
      </div>
      <div class="ph-r">
        <div class="ssearch lg">
          <AppIcon name="i-search" />
          <input
            v-model="query"
            type="text"
            placeholder="搜索文档"
            aria-label="搜索文档"
            :disabled="detailLoading"
          />
        </div>
        <button
          type="button"
          class="btn"
          aria-label="打开回收站"
          :disabled="detailLoading"
          @click="openTrash"
        >
          <AppIcon name="i-trash" />
          <span>回收站</span>
          <span v-if="loaded && trashCount !== 0" class="cnt">{{ formatCount(trashCount) }}</span>
        </button>
        <button
          type="button"
          class="btn"
          title="查看当前索引配置"
          aria-label="查看当前索引配置"
          :disabled="detailLoading"
          @click="configOpen = true"
        >
          <AppIcon name="i-gear" />
          <span>检索参数</span>
        </button>
        <button
          type="button"
          class="btn"
          aria-label="打开命中测试"
          :disabled="detailLoading"
          @click="openSearch"
        >
          <AppIcon name="i-act" />
          <span>命中测试</span>
        </button>
        <button type="button" class="btn primary" :disabled="busy || detailLoading" @click="openUpload">
          <AppIcon name="i-plus" />
          <span>添加文档</span>
        </button>
        <button
          type="button"
          class="btn"
          :class="{ rebuilding: buildingCounts.total > 0 }"
          :disabled="busy || detailLoading || buildingCounts.total > 0"
          @click="rebuildAll"
        >
          <AppIcon name="i-sync" />
          <span>{{ buildingCounts.total > 0 ? '正在重建…' : '重建索引' }}</span>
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

    <Transition name="bulk">
      <div v-if="selectedIds.size > 0" class="bulk">
        <span class="cnt">已选 {{ selectedIds.size }} 项</span>
        <button
          type="button"
          class="btn sm"
          :disabled="busy || buildingCounts.total > 0"
          @click="rebuildSelected"
        >
          <AppIcon name="i-sync" />
          <span>批量重建</span>
        </button>
        <button type="button" class="btn sm danger" :disabled="busy" @click="bulkRemoving = true">
          <AppIcon name="i-trash" />
          <span>移入回收站</span>
        </button>
        <button type="button" class="linkbtn" @click="clearSelection">取消选择</button>
      </div>
    </Transition>

    <div v-if="detailFailed" class="loadwarn">
      <span>部分数据加载失败，展示内容可能不完整</span>
      <button type="button" @click="load()">重试</button>
    </div>

    <div v-if="detailLoading" class="loading-table" role="status" aria-live="polite">
      <div class="loading-copy">
        <b>正在加载文档</b>
        <span>正在读取真实统计与文档列表</span>
      </div>
      <div class="sk-table doc-table" aria-hidden="true">
        <div v-for="n in 8" :key="n" class="sk-row">
          <span class="skeleton sk-check"></span>
          <span class="skeleton sk-name"></span>
          <span class="skeleton sk-num"></span>
          <span class="skeleton sk-num"></span>
          <span class="skeleton sk-src"></span>
          <span class="skeleton sk-badge"></span>
          <span class="skeleton sk-date"></span>
          <span></span>
        </div>
      </div>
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
              <div class="src" role="cell" :title="entry.data.sourceLabel">{{ entry.data.sourceLabel }}</div>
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

    <div v-if="!detailLoading" class="dgrid">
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
          <h4>索引配置</h4>
          <span class="r">{{ indexVer }}</span>
        </div>
        <div class="cfg-list">
          <div v-for="item in configItems" :key="item.label">
            <span>{{ item.label }}</span>
            <b :title="item.value">{{ item.value }}</b>
          </div>
        </div>
        <p class="cfg-note">近 7 天命中统计暂未开放</p>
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
      <DialogContent class="max-h-[calc(100vh-48px)] w-[min(900px,calc(100vw-32px))] max-w-none gap-0 overflow-hidden rounded-r4 border-line bg-panel p-0 shadow-sh3 sm:max-w-[900px]">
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
        <div v-if="trashLoading" class="sk-trash" role="status" aria-live="polite">
          <div class="sk-status">
            <b>正在加载回收站…</b>
            <span>正在读取已删除文档</span>
          </div>
          <div v-for="n in 4" :key="n" class="sk-trash-row">
            <div class="min-w-0 flex-1">
              <span class="skeleton" style="width: 58%; height: 9px"></span>
              <span class="skeleton" style="width: 38%; height: 7px; margin-top: 8px"></span>
            </div>
            <span class="skeleton" style="width: 42px; height: 26px"></span>
          </div>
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

    <Transition name="sheet">
      <DocumentDetailSheet
        v-if="selectedDocument"
        :kb-id="kbId"
        :document="selectedDocument"
        :focus="sheetFocus ?? (!focusConsumed && selectedDocument.id === initialDocumentId ? focus : null)"
        @close="closeSheet"
        @delete="askDeleteFromSheet"
        @rebuild="rebuildFromSheet"
        @versions-changed="refreshAfterVersionChange"
      />
    </Transition>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type {
  KnowledgeDocumentSummary,
  KnowledgeSearchHit,
} from '@kore/share-type'
import type { ChunkFocus } from '@/types/knowledge'
import {
  fetchKbDetail,
  fetchKnowledgeBases,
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
import { useKbActions } from '@/composables/use-kb-actions'
import { useKbDocList } from '@/composables/use-kb-doc-list'
import { useKbSearch } from '@/composables/use-kb-search'
import { resolveBaseUrl } from '@/api/chat-transport'
import StatusBadge from './StatusBadge.vue'
import {
  formatCount,
  formatDateTime,
  statusTone,
  toDocTabs,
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
const selectedDocument = ref<KnowledgeDocumentSummary | null>(null)
const sheetFocus = ref<ChunkFocus | null>(null)
const selectedIds = ref(new Set<string>())
const configOpen = ref(false)
/** 深链 focus 只消费一次：关掉详情后从列表重开同一文档应回到顶部，而不是再弹上次的命中分块。 */
const focusConsumed = ref(false)

const {
  query,
  activeTab,
  filtered,
  virtualRows,
  containerProps,
  wrapperProps,
  docViewHeight,
  allSelected,
  partlySelected,
  toggleSelect,
  clearSelection,
  toggleSelectAll,
} = useKbDocList(documents, selectedIds)

function openDocument(id: string) {
  sheetFocus.value = null
  selectedDocument.value = documents.value.find((doc) => doc.id === id) ?? null
}

function closeSheet() {
  focusConsumed.value = true
  sheetFocus.value = null
  selectedDocument.value = null
}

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

/** 弹层里新建版本或回滚后，页头的版本徽标与检索参数也要跟着换，不能等下次进库。 */
function refreshAfterVersionChange() {
  void load()
}

function openHit(hit: KnowledgeSearchHit): void {
  sheetFocus.value = { chunkId: hit.chunkId, page: hit.page, section: hit.section }
  selectedDocument.value = documents.value.find((doc) => doc.id === hit.documentId) ?? null
}

const {
  busy,
  uploading,
  uploadFile,
  removingDoc,
  trashOpen,
  trashLoading,
  trashFailed,
  trashDocuments,
  bulkRemoving,
  openUpload,
  onFilePick,
  formatBytes,
  submitUpload,
  askDeleteDocument,
  askDeleteFromSheet,
  confirmDeleteDocument,
  openTrash,
  restore,
  rebuildDocument,
  rebuildAll,
  rebuildFromSheet,
  rebuildSelected,
  confirmBulkRemove,
} = useKbActions({
  kbId: props.kbId,
  stats,
  selectedIds,
  reload: () => load(),
  startWatch: startRebuildWatch,
  closeSheet,
})

const {
  searching,
  searchQuery,
  searchHits,
  searchDebug,
  searchSearched,
  searchBusy,
  searchNotice,
  searchRewrite,
  openSearch,
  clearSearch,
  runSearch,
  openHitDocument,
  scoreTone,
  scoreLabel,
  scoreText,
  bm25Text,
  matchLabel,
  dropLabel,
} = useKbSearch(props.kbId, documents, openHit)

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

<style scoped src="./knowledge-shared.css"></style>
<style scoped src="./KbDetailPanel.css"></style>
