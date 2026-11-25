<template>
  <div class="relative min-h-0" :class="rootClass">
    <div ref="viewport" class="h-full overflow-y-auto scroll-fade-hide" @scroll="sync">
      <slot />
    </div>

    <div
      class="pointer-events-none absolute inset-x-0 top-0 transition-opacity duration-300"
      :class="canUp ? 'opacity-100' : 'opacity-0'"
      :style="{ height: `${size}px`, background: `linear-gradient(to bottom, ${color}, transparent)` }"
      aria-hidden="true"
    />
    <div
      class="pointer-events-none absolute inset-x-0 bottom-0 transition-opacity duration-300"
      :class="canDown ? 'opacity-100' : 'opacity-0'"
      :style="{ height: `${size}px`, background: `linear-gradient(to top, ${color}, transparent)` }"
      aria-hidden="true"
    />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

withDefaults(defineProps<{ color?: string; size?: number; rootClass?: string }>(), {
  color: 'var(--color-side)',
  size: 28
})

const viewport = ref<HTMLElement | null>(null)
const canUp = ref(false)
const canDown = ref(false)
let observer: ResizeObserver | null = null
let mutations: MutationObserver | null = null

function sync(): void {
  const node = viewport.value!
  canUp.value = node.scrollTop > 1
  canDown.value = node.scrollTop + node.clientHeight < node.scrollHeight - 1
}

onMounted(() => {
  sync()
  observer = new ResizeObserver(sync)
  observer.observe(viewport.value!)
  mutations = new MutationObserver(sync)
  mutations.observe(viewport.value!, { childList: true, subtree: true, characterData: true })
})

onBeforeUnmount(() => {
  observer?.disconnect()
  mutations?.disconnect()
})
</script>

<style scoped>
.scroll-fade-hide {
  scrollbar-width: none;
}
.scroll-fade-hide::-webkit-scrollbar {
  display: none;
}
</style>