<script setup lang="ts">
import { computed, ref } from 'vue'
import AppIcon from '../ui/AppIcon.vue'

const props = defineProps<{ narrative: string; streaming: boolean }>()

const open = ref(false)
const lines = computed(() => props.narrative.split('\n').map((line) => line.trim()).filter(Boolean))
const simple = computed(() => lines.value.length <= 1)
const expanded = computed(() => simple.value || open.value)
</script>

<template>
  <div class="mb-3 mt-0.5">
    <button
      v-if="!simple"
      type="button"
      class="mb-0.5 -ml-[7px] inline-flex h-[27px] items-center gap-[7px] rounded-r2 px-[9px] pl-[7px] text-[12.5px] text-ink3 tabular-nums transition-colors hover:bg-hover hover:text-ink2"
      :aria-expanded="open"
      @click="open = !open"
    >
      <AppIcon name="i-chev" class="size-[11px] text-ink4 transition-transform" :class="expanded ? 'rotate-90' : ''" />
      <AppIcon name="i-spark" class="size-[13px] text-accent opacity-60" />
      <span>{{ expanded ? '收起过程' : `思考过程 · ${lines.length} 步` }}</span>
    </button>

    <div v-show="expanded" class="ml-[15px] pl-4 text-[13.5px] leading-[1.8] text-ink3">
      <p v-for="(line, index) in lines" :key="index" class="mb-1 last:mb-0">{{ line }}</p>
    </div>
  </div>
</template>
