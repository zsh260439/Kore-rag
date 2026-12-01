<template>
  <ModuleShell>
    <Transition name="kb-swap" mode="out-in">
      <div :key="detailId ?? 'list'" class="kb-swap">
        <KbDetailPanel
          v-if="detailId"
          :kb-id="detailId"
          :initial-document-id="targetDocumentId"
          :focus="targetFocus"
          @back="onBack"
        />
        <KbListPanel v-else @open="onOpen" />
      </div>
    </Transition>
  </ModuleShell>
</template>

<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import ModuleShell from '@/components/console/ModuleShell.vue'
import { useModuleNav } from '@/modules/module-nav'
import type { ChunkFocus, KnowledgeOpenTarget } from '@/types/knowledge'
import KbDetailPanel from './KbDetailPanel.vue'
import KbListPanel from './KbListPanel.vue'

type KbSection = 'list' | 'docs'

const props = defineProps<{ openTarget?: KnowledgeOpenTarget | null }>()
const emit = defineEmits<{ openConsumed: [] }>()
const { detailId, open, back } = useModuleNav<KbSection>('list')
const targetDocumentId = ref<string | null>(null)
const targetFocus = ref<ChunkFocus | null>(null)

function onOpen(id: string) {
  targetDocumentId.value = null
  targetFocus.value = null
  open('docs', id)
}

function onBack() {
  targetDocumentId.value = null
  targetFocus.value = null
  back()
}

watch(
  () => props.openTarget,
  async (target) => {
    if (!target) return
    // 先清空再写入：同一篇文档再次深链时，值不变就触发不了详情层的 watcher
    targetDocumentId.value = null
    targetFocus.value = {
      chunkId: target.chunkId,
      page: target.page ?? null,
      section: target.section ?? null,
    }
    open('docs', target.kbId)
    await nextTick()
    targetDocumentId.value = target.documentId
    emit('openConsumed')
  },
  { immediate: true }
)
</script>

<style scoped>
.kb-swap {
  display: flex;
  flex: 1;
  min-height: 0;
  /* 只动透明度：任何 transform（含 identity）都会成为 fixed 弹层的包含块，把详情弹窗裁进本容器。 */
  transition: opacity 0.16s cubic-bezier(0.2, 0.7, 0.3, 1);
}

.kb-swap-enter-from,
.kb-swap-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .kb-swap,
  .kb-swap-enter-active,
  .kb-swap-leave-active {
    transition: none;
  }
}
</style>
