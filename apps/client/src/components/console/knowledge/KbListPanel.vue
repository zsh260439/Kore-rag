<template>
  <section class="kb-page" aria-label="知识库列表">
    <div class="ph">
      <div>
        <h1>知识库</h1>
        <div class="ph-sub">{{ subtitle }}</div>
      </div>
      <div class="ph-r">
        <button type="button" class="btn primary" @click="openEditor(null)">
          <AppIcon name="i-plus" />
          <span>新建知识库</span>
        </button>
      </div>
    </div>

    <div class="funnel">
      <div v-for="card in cards" :key="card.key" class="fn">
        <div class="k">{{ card.label }}</div>
        <div class="v">
          {{ formatCount(card.value) }}<span class="u">{{ card.unit }}</span>
        </div>
      </div>
    </div>

    <div v-if="loaded && !loadFailed && statsFailed" class="loadwarn">
      <span>统计加载失败，概览与索引活动可能不完整</span>
      <button type="button" @click="loadAll()">重试</button>
    </div>

    <div v-if="loading" class="empty">
      <div class="ei"><AppIcon name="i-clock" /></div>
      <b>正在加载知识库</b>
      <p>正在读取真实知识库与统计</p>
    </div>

    <div v-else-if="rows.length > 0" class="kbgrid">
      <article
        v-for="row in rows"
        :key="row.id"
        class="kbc"
        role="button"
        tabindex="0"
        :aria-label="`打开 ${row.name}`"
        @click="emit('open', row.id)"
        @keydown.enter="emit('open', row.id)"
      >
        <div class="sts">
          <span v-if="row.status === 'processing'" class="dot r"></span>
          <span v-if="row.status === 'failed'" class="dot e"></span>
        </div>
        <div class="hd">
          <span class="kbic"><AppIcon name="i-kb" /></span>
          <h3>{{ row.name }}</h3>
        </div>
        <div class="desc" :class="{ muted: !row.description }">
          {{ row.description ?? '暂无描述' }}
        </div>
        <div class="kbmix">
          <i v-if="row.readyCount" class="ok" :style="{ flex: row.readyCount }"></i>
          <i v-if="row.processingCount" class="prog" :style="{ flex: row.processingCount }"></i>
          <i v-if="row.failedCount" class="err" :style="{ flex: row.failedCount }"></i>
          <i v-if="row.documentCount === 0" class="idle" style="flex: 1"></i>
        </div>
        <div class="stats">
          <span><b>{{ formatCount(row.documentCount) }}</b> 文档</span>
          <span><b>{{ formatCount(row.chunkCount) }}</b> 分块</span>
          <span>平均 <b>{{ formatCount(row.averageChunks) }}</b> 块/文档</span>
        </div>
        <div class="kbmeta">
          <span>更新 {{ row.updatedLabel }}</span>
          <i class="sep3"></i>
          <span class="r">{{ formatPercent(row.readyPercent) }} 就绪</span>
        </div>
        <div class="acts">
          <button
            type="button"
            class="abtn"
            title="编辑"
            aria-label="编辑知识库"
            :disabled="busy"
            @click.stop="openEditor(row)"
          >
            <AppIcon name="i-edit" />
          </button>
          <button
            type="button"
            class="abtn"
            title="删除"
            aria-label="删除知识库"
            :disabled="busy"
            @click.stop="askRemove(row)"
          >
            <AppIcon name="i-trash" />
          </button>
        </div>
      </article>
    </div>

    <div v-else-if="loadFailed" class="empty">
      <div class="ei"><AppIcon name="i-alert" /></div>
      <b>知识库加载失败</b>
      <p>无法读取知识库列表，请重试</p>
      <button type="button" class="btn sm" @click="loadAll()">重试</button>
    </div>

    <div v-else-if="loaded" class="empty">
      <div class="ei"><AppIcon name="i-kb" /></div>
      <b>暂无知识库</b>
      <p>创建知识库后可上传文档并建立索引</p>
    </div>

    <section class="subs" aria-label="索引活动">
      <div class="subs-h">
        <h3>索引活动</h3>
        <span class="note">最近 {{ activities.length }} 条 · 按创建时间倒序</span>
        <div class="r">
          <button type="button" class="btn sm" :disabled="busy || rows.length === 0" @click="rebuildAll">
            <AppIcon name="i-sync" />
            <span>全部重建</span>
          </button>
        </div>
      </div>
      <div v-if="activities.length > 0" class="act-list">
        <div class="act-h">
          <span>时间</span>
          <span>知识库</span>
          <span>索引版本</span>
          <span>分块</span>
          <span>结果</span>
        </div>
        <div v-for="activity in activities" :key="activity.id" class="act">
          <span class="tm">{{ activity.timeLabel }}</span>
          <span class="kb" :title="activity.kbName">{{ activity.kbName }}</span>
          <span class="nm">{{ activity.label }}</span>
          <span class="rs">{{ formatCount(activity.chunkCount) }} 块</span>
          <span class="st">
            <StatusBadge :tone="activity.tone" :label="activity.statusLabel" />
          </span>
        </div>
      </div>
      <div v-else-if="loaded && !loadFailed && !statsFailed && !loading" class="empty">
        <div class="ei"><AppIcon name="i-clock" /></div>
        <b>暂无索引活动</b>
        <p>文档索引构建与重建记录将显示在这里</p>
      </div>
    </section>

    <Dialog :open="editor !== null" @update:open="(open: boolean) => { if (!open) editor = null }">
      <DialogContent v-if="editor" class="w-[min(420px,calc(100vw-32px))] gap-0 rounded-r4 border-line bg-panel p-0 shadow-sh3">
        <DialogHeader class="gap-1 px-[18px] pb-3 pt-4">
          <DialogTitle class="text-[15px] font-semibold text-ink">
            {{ editor.mode === 'create' ? '新建知识库' : '编辑知识库' }}
          </DialogTitle>
          <DialogDescription class="text-[12px] text-ink4">
            {{ editor.mode === 'create' ? '创建后可登记文档并建立索引' : '可修改名称与描述' }}
          </DialogDescription>
        </DialogHeader>
        <div class="px-[18px] pb-4">
          <label class="mb-1.5 block text-[11.5px] text-ink3" for="kb-name">名称</label>
          <Input
            id="kb-name"
            v-model="editor.name"
            class="h-9 rounded-r2 border-line bg-panel text-[13px] shadow-none focus-visible:border-accent focus-visible:ring-accent/20"
            placeholder="知识库名称"
            @keydown.enter="submitEditor"
          />
          <label class="mb-1.5 mt-3 block text-[11.5px] text-ink3" for="kb-desc">
            描述<span class="ml-1 text-ink4">（选填，最多 500 字）</span>
          </label>
          <textarea
            id="kb-desc"
            v-model="editor.description"
            class="block h-[76px] w-full resize-none rounded-r2 border border-line bg-panel px-3 py-2 text-[13px] text-ink outline-none focus:border-accent"
            placeholder="这个知识库收录什么内容、给谁用"
            maxlength="500"
          ></textarea>
        </div>
        <DialogFooter class="gap-2 border-t border-line px-[18px] py-3">
          <Button variant="outline" size="sm" @click="editor = null">取消</Button>
          <Button
            variant="default"
            size="sm"
            :disabled="busy || !editor.name.trim() || editor.description.length > 500"
            @click="submitEditor"
          >
            {{ editor.mode === 'create' ? '创建' : '保存' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog :open="removing !== null" @update:open="(open: boolean) => { if (!open) removing = null }">
      <DialogContent v-if="removing" class="w-[min(400px,calc(100vw-32px))] gap-0 rounded-r4 border-line bg-panel p-0 shadow-sh3">
        <DialogHeader class="gap-1 px-[18px] pb-3 pt-4">
          <DialogTitle class="text-[15px] font-semibold text-ink">删除知识库</DialogTitle>
          <DialogDescription class="text-[12px] text-ink4">
            「{{ removing.name }}」将被软删除，其文档与索引记录不再出现在列表。
          </DialogDescription>
        </DialogHeader>
        <DialogFooter class="gap-2 border-t border-line px-[18px] py-3">
          <Button variant="outline" size="sm" @click="removing = null">取消</Button>
          <Button variant="destructive" size="sm" :disabled="busy" @click="confirmRemove">删除</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { ConsoleStats, KnowledgeBaseStats, KnowledgeBaseSummary } from '@kore/share-type'
import {
  buildKbIndex,
  createKnowledgeBase,
  deleteKnowledgeBase,
  fetchKbStats,
  fetchKnowledgeBases,
  updateKnowledgeBase,
} from '@/api/knowledge'
import { fetchConsoleStats } from '@/api/kb-stats'
import { readKnowledgeSnapshot, writeKnowledgeSnapshot } from '@/api/knowledge-cache'
import { resolveBaseUrl } from '@/api/chat-transport'
import AppIcon from '@/components/ui/AppIcon.vue'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useToast } from '@/composables/use-toast'
import StatusBadge from './StatusBadge.vue'
import {
  formatCount,
  indexBuildNotice,
  toIndexActivities,
  toKbRows,
  toOverviewCards,
  writeFailureNotice,
} from './kb-mappers'

const emit = defineEmits<{ open: [id: string] }>()
const { push } = useToast()

function formatPercent(value: number | null): string {
  return value === null ? '—' : `${value}%`
}

interface ListSnapshot {
  list: KnowledgeBaseSummary[]
  stats: ConsoleStats | null
  statsById: Partial<Record<string, KnowledgeBaseStats | null>>
}

const LIST_SNAPSHOT_KEY = `ui:kb-list|${resolveBaseUrl()}`
const restored = readKnowledgeSnapshot<ListSnapshot>(LIST_SNAPSHOT_KEY)
const list = ref<KnowledgeBaseSummary[]>(restored?.list ?? [])
const statsById = ref<Partial<Record<string, KnowledgeBaseStats | null>>>(restored?.statsById ?? {})
const stats = ref<ConsoleStats | null>(restored?.stats ?? null)
const loaded = ref(restored !== null)
const loadFailed = ref(false)
const statsFailed = ref(false)
const loading = ref(restored === null)
const busy = ref(false)

interface EditorState {
  mode: 'create' | 'edit'
  kbId: string | null
  name: string
  description: string
}

const editor = ref<EditorState | null>(null)
const removing = ref<{ id: string; name: string } | null>(null)

async function loadAll(options: { silent?: boolean } = {}) {
  if (!options.silent) loading.value = true
  const [listResult, statsResult] = await Promise.all([fetchKnowledgeBases(), fetchConsoleStats()])
  loadFailed.value = !listResult.ok
  statsFailed.value = !statsResult.ok || statsResult.stats === null
  list.value = listResult.knowledgeBases
  stats.value = statsResult.stats
  loaded.value = true

  const entries = await Promise.all(
    list.value.map(async (kb) => [kb.id, await fetchKbStats(kb.id)] as const),
  )
  statsById.value = Object.fromEntries(entries)
  if (entries.some(([, stats]) => stats === null)) statsFailed.value = true
  loading.value = false
  if (listResult.ok) {
    writeKnowledgeSnapshot(LIST_SNAPSHOT_KEY, {
      list: list.value,
      stats: stats.value,
      statsById: statsById.value,
    })
  }
}

// 已经渲染过同一路由就直接复用快照：不重新拉接口，也不再闪一次「正在加载」
onMounted(() => {
  if (restored === null) void loadAll()
})

function openEditor(row: { id: string; name: string; description: string | null } | null) {
  editor.value = row
    ? { mode: 'edit', kbId: row.id, name: row.name, description: row.description ?? '' }
    : { mode: 'create', kbId: null, name: '', description: '' }
}

async function submitEditor() {
  if (editor.value === null) return
  busy.value = true
  const description = editor.value.description.trim()
  const result = editor.value.kbId
    ? await updateKnowledgeBase(editor.value.kbId, { name: editor.value.name, description })
    : await createKnowledgeBase(editor.value.name, description)
  busy.value = false
  if (!result.ok) {
    push(writeFailureNotice(result))
    return
  }
  editor.value = null
  push('已保存知识库')
  await loadAll()
}

function askRemove(row: { id: string; name: string }) {
  removing.value = { id: row.id, name: row.name }
}

async function confirmRemove() {
  if (removing.value === null) return
  busy.value = true
  const result = await deleteKnowledgeBase(removing.value.id)
  busy.value = false
  if (!result.ok) {
    push(writeFailureNotice(result))
    return
  }
  removing.value = null
  push('已删除知识库')
  await loadAll()
}

async function rebuildAll() {
  busy.value = true
  push(`开始重建 ${list.value.length} 个知识库，完成后状态会自动更新`)
  // 串行触发，避免 KB 数量大时瞬间并发打满后端构建队列。
  const results = []
  for (const kb of list.value) {
    results.push(await buildKbIndex(kb.id))
  }
  busy.value = false
  const failed = results.filter((result) => !result.ok)
  const completed = results.filter((result) => result.ok)
  completed.forEach((result) => push(indexBuildNotice(result)))
  failed.forEach((result) => push(writeFailureNotice(result)))
  // 有任意一个 KB 构建成功（含 partial）就回读：成功库的新计数必须立刻可见，
  // 整库失败的 KB 保持旧状态，由失败提示说明。
  if (completed.length > 0) await loadAll()
}

const rows = computed(() => toKbRows(list.value, statsById.value))
const activities = computed(() => toIndexActivities(list.value, statsById.value))
const cards = computed(() => toOverviewCards(stats.value))

const subtitle = computed(() => {
  const kb = formatCount(stats.value?.knowledgeBaseCount)
  const doc = formatCount(stats.value?.documentCount)
  const chunk = formatCount(stats.value?.chunkCount)
  return `${kb} 个知识库 · ${doc} 个文档 · ${chunk} 个分块`
})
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

.btn.sm {
  height: 26px;
  padding: 0 9px;
  font-size: 12px;
  line-height: 18px;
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

.funnel {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin: 18px 0 20px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-r4);
  background: var(--color-panel);
  overflow: hidden;
}

.fn {
  padding: 13px 16px 14px;
  border-left: 1px solid var(--color-line);
  min-width: 0;
}

.fn:first-child {
  border-left: 0;
}

.fn .k {
  font-size: 10.5px;
  line-height: 15.75px;
  letter-spacing: 0.02em;
  color: var(--color-ink4);
  white-space: nowrap;
}

.fn .v {
  margin-top: 3px;
  font-family: var(--font-mono);
  font-size: 21px;
  font-weight: 600;
  line-height: 25.2px;
  letter-spacing: -0.02em;
  color: var(--color-ink);
  font-variant-numeric: tabular-nums;
}

.fn .u {
  margin-left: 4px;
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 10px;
  color: var(--color-ink4);
}

.kbgrid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(330px, 1fr));
  gap: 14px;
}

.kbc {
  position: relative;
  padding: 16px 18px 13px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-r4);
  background: var(--color-panel);
  box-shadow: var(--shadow-sh1);
  cursor: pointer;
  transition: border-color 0.2s, box-shadow 0.2s, transform 0.2s;
  overflow: hidden;
  animation: kb-card-in 0.42s cubic-bezier(0.25, 1, 0.5, 1) both;
}

.kbc:nth-child(2) {
  animation-delay: 0.04s;
}

.kbc:nth-child(3) {
  animation-delay: 0.08s;
}

.kbc:nth-child(4) {
  animation-delay: 0.12s;
}

.kbc:hover {
  border-color: var(--color-line2);
  box-shadow: var(--shadow-sh2);
  transform: translateY(-1px);
}

.sts {
  position: absolute;
  top: 18px;
  right: 16px;
  display: flex;
  gap: 5px;
}

.dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--color-ok);
}

.dot.r {
  background: var(--color-warn);
}

.dot.e {
  background: var(--color-err);
}

.hd {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  padding-right: 16px;
}

.kbic {
  display: grid;
  place-items: center;
  flex: none;
  width: 30px;
  height: 30px;
  border-radius: var(--radius-r2);
  background: var(--color-soft);
  color: var(--color-accent);
}

.kbic svg {
  width: 15px;
  height: 15px;
}

.hd h3 {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: 15px;
  font-weight: 650;
  line-height: 20.25px;
  letter-spacing: -0.005em;
  color: var(--color-ink);
}

.desc {
  margin-top: 7px;
  overflow: hidden;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--color-ink3);
}

.desc.muted {
  color: var(--color-ink4);
}

.kbmix {
  display: flex;
  gap: 2px;
  height: 2px;
  margin-top: 14px;
  overflow: hidden;
  border-radius: 2px;
  background: var(--color-line);
}

.kbmix i {
  height: 100%;
  border-radius: 2px;
}

.kbmix i.ok {
  background: var(--color-accent);
}

.kbmix i.prog {
  background: var(--color-accent);
  opacity: 0.45;
}

.kbmix i.err {
  background: var(--color-err);
}

.kbmix i.idle {
  background: var(--color-line2);
}

.stats {
  display: flex;
  gap: 14px;
  margin-top: 10px;
  font-size: 11.5px;
  line-height: 17.25px;
  color: var(--color-ink3);
  font-variant-numeric: tabular-nums;
}

.stats > span {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  padding-right: 12px;
  border-right: 1px solid var(--color-line);
  white-space: nowrap;
}

.stats > span:last-child {
  padding-right: 0;
  border-right: 0;
}

.stats b {
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  color: var(--color-ink2);
}

.kbmeta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  font-size: 10.5px;
  line-height: 15.75px;
  color: var(--color-ink4);
}

.kbmeta > span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sep3 {
  width: 1px;
  height: 9px;
  flex: none;
  background: var(--color-line2);
}

.kbmeta .r {
  margin-left: auto;
}

.acts {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  margin-top: 10px;
}

.abtn {
  display: grid;
  place-items: center;
  width: 28px;
  height: 26px;
  border-radius: var(--radius-r1);
  color: var(--color-ink4);
  opacity: 0;
  transition: opacity 0.16s, background 0.16s, color 0.16s;
}

.abtn svg {
  width: 15px;
  height: 15px;
}

.abtn:hover {
  background: var(--color-hover2);
  color: var(--color-ink);
}

.kbc:hover .abtn,
.kbc:focus-within .abtn {
  opacity: 1;
}

.abtn:disabled {
  cursor: not-allowed;
}

@keyframes kb-card-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

.subs {
  margin-top: 36px;
}

.subs-h {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  margin-bottom: 2px;
}

.subs-h h3 {
  font-size: 13px;
  font-weight: 650;
  color: var(--color-ink);
}

.note {
  font-family: var(--font-mono);
  font-size: 10.5px;
  line-height: 10.5px;
  color: var(--color-ink4);
}

.subs-h .r {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
}

.act-h,
.act {
  display: grid;
  /* 列宽对齐 koreai-app.html 1440×900 实测（64/124/自适应/86/92）。 */
  grid-template-columns: 64px 124px minmax(0, 1fr) 86px 92px;
  gap: 12px;
  align-items: center;
}

.act-h {
  padding: 0 2px 8px;
  border-bottom: 1px solid var(--color-line);
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 500;
  line-height: 1;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-ink4);
}

.act-h span:nth-child(4),
.act-h span:nth-child(5) {
  text-align: right;
}

.act {
  height: 41px;
  padding: 0 2px;
  border-top: 1px solid var(--color-line);
  font-size: 12.5px;
  color: var(--color-ink2);
  transition: background 0.16s;
}

.act:last-child {
  border-bottom: 1px solid var(--color-line);
}

.act:hover {
  background: #f7f6f1;
}

.act .tm {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--color-ink4);
  white-space: nowrap;
}

.act .kb {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11.5px;
  color: var(--color-ink3);
}

.act .nm {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
  color: var(--color-ink);
}

.act .rs {
  text-align: right;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--color-ink4);
}

.act .st {
  display: flex;
  justify-content: flex-end;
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

.empty {
  padding: 44px 16px;
  text-align: center;
  color: var(--color-ink3);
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
