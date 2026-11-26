<template>
  <section class="kb-page" aria-label="知识库列表">
    <div class="ph">
      <div>
        <h1>知识库</h1>
        <div class="ph-sub">{{ subtitle }}</div>
      </div>
      <div class="ph-r">
        <button type="button" class="btn primary">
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

    <div v-if="rows.length > 0" class="kbgrid">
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
        <div class="kbmix"><i class="idle" style="flex:1"></i></div>
        <div class="kbmeta">
          <span>更新 {{ row.updatedLabel }}</span>
          <i class="sep3"></i>
          <span class="r">{{ row.statusLabel }}</span>
        </div>
        <div class="acts">
          <button type="button" class="abtn" data-tip="编辑" aria-label="编辑知识库" @click.stop>
            <AppIcon name="i-edit" />
          </button>
          <button type="button" class="abtn" data-tip="删除" aria-label="删除知识库" @click.stop>
            <AppIcon name="i-trash" />
          </button>
        </div>
      </article>
    </div>

    <div v-else-if="loaded" class="empty">
      <div class="ei"><AppIcon name="i-kb" /></div>
      <b>暂无知识库</b>
      <p>创建知识库后可上传文档并建立索引</p>
    </div>

    <section class="subs" aria-label="索引活动">
      <div class="subs-h">
        <h3>索引活动</h3>
        <span class="note">最近 0 条 · 按更新时间倒序</span>
        <div class="r">
          <button type="button" class="btn sm">
            <AppIcon name="i-sync" />
            <span>全部重建</span>
          </button>
        </div>
      </div>
      <div class="empty">
        <div class="ei"><AppIcon name="i-clock" /></div>
        <b>暂无索引活动</b>
        <p>文档索引构建与重建记录将显示在这里</p>
      </div>
    </section>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { KnowledgeBaseSummary } from '@kore/share-type'
import { fetchKnowledgeBases } from '@/api/knowledge'
import { fetchConsoleStats, type ConsoleStats } from '@/api/kb-stats'
import AppIcon from '@/components/ui/AppIcon.vue'
import { formatCount, toKbRows, toOverviewCards } from './kb-mappers'

const emit = defineEmits<{ open: [id: string] }>()

const list = ref<KnowledgeBaseSummary[]>([])
const stats = ref<ConsoleStats | null>(null)
const loaded = ref(false)

onMounted(async () => {
  const [listResult, statsResult] = await Promise.all([fetchKnowledgeBases(), fetchConsoleStats()])
  list.value = listResult.knowledgeBases
  stats.value = statsResult.stats
  loaded.value = true
})

const rows = computed(() => toKbRows(list.value))
const cards = computed(() => toOverviewCards(stats.value))

const subtitle = computed(() => {
  const kb = formatCount(stats.value?.knowledgeBaseCount ?? null)
  const doc = formatCount(stats.value?.documentCount ?? null)
  const chunk = formatCount(stats.value?.chunkCount ?? null)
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
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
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

.kbmix i.idle {
  background: var(--color-line2);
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
}

.abtn svg {
  width: 15px;
  height: 15px;
}

.abtn:hover {
  background: var(--color-hover2);
  color: var(--color-ink);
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
