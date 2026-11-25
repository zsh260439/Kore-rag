<template>
  <ProcessSteps v-if="steps && steps.length > 0" :steps="steps" :status="status" />
  <ThoughtPlaceholder v-else-if="view === 'dots'" />
  <TemplateThought v-else-if="view === 'template'" :narrative="narrative" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { ProcessKind, RunStatus } from '@kore/share-type'
import { resolveProcessView } from '../../process/process-view'
import type { ProcessStep } from '../../process/process-steps'
import ProcessSteps from './ProcessSteps.vue'
import TemplateThought from './TemplateThought.vue'
import ThoughtPlaceholder from './ThoughtPlaceholder.vue'

const props = defineProps<{
  kind: ProcessKind
  status: RunStatus
  hasAnswerDelta: boolean
  narrative: string
  steps?: ProcessStep[]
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
