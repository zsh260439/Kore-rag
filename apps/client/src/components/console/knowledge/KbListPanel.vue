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
          <span v-if="loading" class="skeleton sk-funnel"></span>
          <template v-else>{{ formatCount(card.value) }}<span class="u">{{ card.unit }}</span></template>
        </div>
      </div>
    </div>

    <div v-if="loaded && !loadFailed && statsFailed" class="loadwarn">
      <span>统计加载失败，概览与索引活动可能不完整</span>
      <button type="button" @click="loadAll()">重试</button>
    </div>

    <div v-if="loading" class="kb-loading" role="status" aria-live="polite">
      <div class="sk-status">
        <b>正在加载知识库</b>
        <span>正在读取真实知识库与统计</span>
      </div>
      <div class="kbgrid" aria-hidden="true">
        <div v-for="n in 2" :key="n" class="kbc sk-kbc">
          <div class="hd">
            <span class="skeleton sk-kbic"></span>
            <span class="skeleton sk-kbtitle"></span>
          </div>
          <span class="skeleton sk-kbdesc"></span>
          <span class="skeleton sk-kbbar"></span>
          <div class="sk-kbstats">
            <span class="skeleton"></span>
            <span class="skeleton"></span>
            <span class="skeleton"></span>
          </div>
          <div class="sk-kbmeta">
            <span class="skeleton"></span>
            <span class="skeleton"></span>
          </div>
        </div>
      </div>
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
        <span class="note">{{ loading ? '正在读取索引活动…' : `最近 ${activities.length} 条 · 按创建时间倒序` }}</span>
        <div class="r">
          <button
            type="button"
            class="btn sm"
            :disabled="busy || rebuilding || rows.length === 0"
            @click="rebuildAll"
          >
            <AppIcon name="i-sync" />
            <span>{{ rebuilding ? '正在重建…' : resumeCount > 0 ? `继续重建（${resumeCount}）` : '全部重建' }}</span>
          </button>
        </div>
      </div>
      <div v-if="rebuildProgress" class="rebuild-progress">{{ rebuildProgress }}</div>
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
      <div v-else-if="loading" class="act-list" aria-hidden="true">
        <div class="act-h">
          <span>时间</span>
          <span>知识库</span>
          <span>索引版本</span>
          <span>分块</span>
          <span>结果</span>
        </div>
        <div v-for="n in 3" :key="n" class="act sk-act">
          <span class="skeleton" style="width: 52px; height: 9px"></span>
          <span class="skeleton" style="width: 92px; height: 9px"></span>
          <span class="skeleton" style="width: 40px; height: 9px"></span>
          <span class="skeleton" style="width: 44px; height: 9px; justify-self: end"></span>
          <span class="skeleton" style="width: 52px; height: 18px; justify-self: end"></span>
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
import { computed, ref } from 'vue'
import { createKnowledgeBase, deleteKnowledgeBase, updateKnowledgeBase } from '@/api/knowledge'
import { useKbList } from '@/composables/use-kb-list'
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
  toIndexActivities,
  toKbRows,
  toOverviewCards,
  writeFailureNotice,
} from './kb-mappers'

const emit = defineEmits<{ open: [id: string] }>()
const { push } = useToast()
const {
  list,
  statsById,
  stats,
  loaded,
  loadFailed,
  statsFailed,
  loading,
  busy,
  rebuilding,
  rebuildProgress,
  resumeCount,
  loadAll,
  rebuildAll,
} = useKbList()

function formatPercent(value: number | null): string {
  return value === null ? '—' : `${value}%`
}

interface EditorState {
  mode: 'create' | 'edit'
  kbId: string | null
  name: string
  description: string
}

const editor = ref<EditorState | null>(null)
const removing = ref<{ id: string; name: string } | null>(null)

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

<style scoped src="./knowledge-shared.css"></style>
<style scoped src="./KbListPanel.css"></style>
