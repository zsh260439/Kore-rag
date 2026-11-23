<script setup lang="ts">
import { computed } from 'vue'
import type { ProcessKind, RunStatus } from '@kore/share-type'
import { resolveProcessView } from '../../process/process-view'
import TemplateThought from './TemplateThought.vue'
import ThoughtPlaceholder from './ThoughtPlaceholder.vue'

const props = defineProps<{
  kind: ProcessKind
  status: RunStatus
  hasAnswerDelta: boolean
  narrative: string
}>()

const view = computed(() =>
  resolveProcessView({
    processKind: props.kind,
    status: props.status,
    hasAnswerDelta: props.hasAnswerDelta,
    narrativeText: props.narrative
  })
)
</script>

<template>
  <ThoughtPlaceholder v-if="view === 'dots'" />
  <TemplateThought v-else-if="view === 'template'" :narrative="narrative" :streaming="status === 'run'" />
</template>
