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
          <span>{{ formatCount(stats?.documentCount ?? null) }}</span> 个文档 ·
          <span>{{ formatCount(stats?.chunkCount ?? null) }}</span> 个分块 · 索引
          <span>{{ indexVer }}</span>
        </div>
      </div>
      <div class="ph-r">
        <div class="ssearch lg">
          <AppIcon name="i-search" />
          <input v-model="query" type="text" placeholder="搜索文档" aria-label="搜索文档" />
        </div>
        <button type="button" class="btn">
          <AppIcon name="i-trash" />
          <span>回收站</span>
          <span class="cnt">0</span>
        </button>
        <button type="button" class="btn">
          <AppIcon name="i-gear" />
          <span>检索参数</span>
        </button>
        <button type="button" class="btn">
          <AppIcon name="i-act" />
          <span>命中测试</span>
        </button>
        <button type="button" class="btn primary">
          <AppIcon name="i-plus" />
          <span>添加文档</span>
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
        {{ tab.label }}<span>{{ tab.count }}</span>
      </button>
    </div>

    <div class="tblwrap">
      <table class="tbl">
        <thead>
          <tr>
            <th class="cb">
              <input type="checkbox" aria-label="全选" :checked="allChecked" @change="toggleAll" />
            </th>
            <th>文档</th>
            <th class="num">分块</th>
            <th class="num">字数</th>
            <th>来源</th>
            <th>状态</th>
            <th class="num">近 7 天命中</th>
            <th class="num">更新</th>
            <th class="acts2"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="doc in filtered" :key="doc.id" :class="{ sel: selected.has(doc.id) }">
            <td class="cb">
              <input
                type="checkbox"
                :checked="selected.has(doc.id)"
                :aria-label="`选择 ${doc.name}`"
                @change="toggleOne(doc.id)"
              />
            </td>
            <td>
              <div class="docn">
                <span class="ext" :class="extClass(doc.ext)">{{ extLabel(doc.ext) }}</span>
                <span class="nm">{{ doc.name }}</span>
              </div>
            </td>
            <td class="num">{{ doc.chunkCount.toLocaleString() }}</td>
            <td class="num"><span class="dash">—</span></td>
            <td class="src">—</td>
            <td>
              <span :class="badgeClass(doc.status)"><i class="b"></i>{{ doc.statusLabel }}</span>
            </td>
            <td class="num"><span class="dash">—</span></td>
            <td class="num">{{ doc.updatedLabel }}</td>
            <td class="acts2">
              <div class="rowact">
                <button type="button" class="abtn" data-tip="重建索引" aria-label="重建索引">
                  <AppIcon name="i-sync" />
                </button>
                <button type="button" class="abtn" data-tip="删除" aria-label="删除文档">
                  <AppIcon name="i-trash" />
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="loaded && filtered.length === 0" class="empty">
        <div class="ei"><AppIcon name="i-search" /></div>
        <b>没有匹配的文档</b>
        <p>换个关键词，或清除状态筛选</p>
      </div>
    </div>

    <div class="dgrid">
      <div class="dcard">
        <div class="dc-h">
          <h4>分块大小分布</h4>
          <span class="n">{{ formatCount(stats?.chunkCount ?? null) }} 块</span>
          <span class="r">平均 {{ avgChunks }} 块/文档</span>
        </div>
        <div class="empty panel-empty">
          <div class="ei"><AppIcon name="i-chart" /></div>
          <b>暂无分布数据</b>
          <p>分块大小分布需解析端口接入后提供</p>
        </div>
      </div>
      <div class="dcard">
        <div class="dc-h">
          <h4>近 7 天命中最多</h4>
          <span class="n">按引用次数</span>
          <span class="r">共 {{ formatCount(stats?.documentCount ?? null) }} 个文档</span>
        </div>
        <div class="wlist">
          <div class="wli"><span class="nm idle-text">还没有就绪的文档</span></div>
        </div>
        <div class="dc-h panel-dc-h">
          <h4>检索参数</h4>
          <span class="r">去设置改</span>
        </div>
        <div class="wlist">
          <div class="wli"><span class="nm idle-text">检索参数由设置模块统一管理</span></div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { KnowledgeBaseStats, KnowledgeDocumentSummary } from '@kore/share-type'
import { fetchKbDetail, fetchKnowledgeBases } from '@/api/knowledge'
import AppIcon from '@/components/ui/AppIcon.vue'
import {
  formatCount,
  matchesTab,
  statusTone,
  toDocRows,
  toDocTabs,
  type DocRowModel,
  type DocTabKey,
} from './kb-mappers'

const props = defineProps<{ kbId: string }>()
const emit = defineEmits<{ back: [] }>()

const stats = ref<KnowledgeBaseStats | null>(null)
const documents = ref<KnowledgeDocumentSummary[]>([])
const kbName = ref(props.kbId)
const loaded = ref(false)

const query = ref('')
const activeTab = ref<DocTabKey>('all')
const selected = ref<Set<string>>(new Set())

async function load() {
  const [detail, listResult] = await Promise.all([fetchKbDetail(props.kbId), fetchKnowledgeBases()])
  stats.value = detail.stats
  documents.value = detail.documents
  const matched = listResult.knowledgeBases.find((kb) => kb.id === props.kbId)
  kbName.value = matched?.name ?? props.kbId
  selected.value = new Set()
  loaded.value = true
}

watch(() => props.kbId, load, { immediate: true })

const tabs = computed(() => toDocTabs(stats.value))
const docRows = computed<DocRowModel[]>(() => toDocRows(documents.value))

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  return docRows.value.filter((doc) => {
    if (!matchesTab(doc, activeTab.value)) return false
    return !q || doc.name.toLowerCase().includes(q)
  })
})

const docCount = computed(() => stats.value?.documentCount ?? 0)
const chunkCount = computed(() => stats.value?.chunkCount ?? 0)
const indexVer = computed(() => formatCount(stats.value?.indexVersionCount ?? null))
const avgChunks = computed(() =>
  docCount.value ? Math.round(chunkCount.value / docCount.value) : 0,
)

const allChecked = filtered.value.length > 0 && filtered.value.every((doc) => selected.value.has(doc.id))

function toggleOne(id: string) {
  const next = new Set(selected.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selected.value = next
}

function toggleAll() {
  selected.value = allChecked ? new Set() : new Set(filtered.value.map((doc) => doc.id))
}

function extClass(ext: string): string {
  if (ext === 'md') return 'md'
  if (ext === 'pdf') return 'pdf'
  return ''
}

function extLabel(ext: string): string {
  return ext === '—' ? '—' : ext.toUpperCase()
}

function badgeClass(status: string): string {
  return `badge ${statusTone(status)}`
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

.ph-r {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  min-width: 0;
  padding-bottom: 2px;
}

.btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 31px;
  padding: 0 12px;
  border: 1px solid var(--color-line2);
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
  border: 1px solid var(--color-line);
  border-radius: 999px;
  background: var(--color-panel);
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
  overflow: auto;
  border: 1px solid var(--color-line);
  border-top: 0;
  border-radius: 0 0 var(--radius-r4) var(--radius-r4);
  background: var(--color-panel);
}

.tbl {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.tbl th {
  padding: 0 12px;
  height: 38px;
  border-bottom: 1px solid var(--color-line);
  background: var(--color-sunk);
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  text-align: left;
  white-space: nowrap;
  color: var(--color-ink4);
}

.tbl th.num {
  font-size: 12px;
  color: var(--color-ink3);
}

.tbl th.cb {
  width: 36px;
  padding-left: 12px;
  padding-right: 0;
}

.tbl td {
  padding: 0 12px;
  height: 48px;
  border-bottom: 1px solid var(--color-line);
  color: var(--color-ink2);
  vertical-align: middle;
}

.tbl tr:last-child td {
  border-bottom: 0;
}

.tbl tbody tr:hover {
  background: #f7f6f1;
}

.tbl tbody tr.sel {
  background: var(--color-soft);
}

.tbl td.num {
  text-align: right;
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1;
  color: var(--color-ink3);
  font-variant-numeric: tabular-nums;
}

.tbl td.cb {
  width: 36px;
  padding-left: 12px;
  padding-right: 0;
}

.tbl input[type='checkbox'] {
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

.badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 20px;
  padding: 0 8px;
  border-radius: 999px;
  background: var(--color-sunk);
  color: var(--color-ink3);
  font-size: 11px;
  line-height: 16.5px;
  white-space: nowrap;
}

.badge .b {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: currentColor;
}

.badge.ok {
  background: var(--color-okbg);
  color: var(--color-ok);
}

.badge.prog {
  background: var(--color-soft);
  color: var(--color-accent);
}

.badge.err {
  background: var(--color-errbg);
  color: var(--color-err);
}

.acts2 {
  width: 74px;
  text-align: right;
}

.rowact {
  display: flex;
  justify-content: flex-end;
  gap: 1px;
  opacity: 0;
  transition: opacity 0.16s;
}

tr:hover .rowact,
tr:focus-within .rowact {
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

.dgrid {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr);
  gap: 16px;
  margin-top: 16px;
}

.dcard {
  padding: 13px 15px 15px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-r2);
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
