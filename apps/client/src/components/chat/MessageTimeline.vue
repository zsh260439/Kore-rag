<template>
  <div class="relative flex min-h-0 flex-1">
    <div
      ref="box"
      class="min-h-0 min-w-0 flex-1 overflow-y-auto pt-1.5 pb-1 [mask-image:linear-gradient(180deg,#000_0,#000_calc(100%-26px),rgba(0,0,0,0.06)_100%)]"
      @scroll="onScroll"
      @wheel="onWheel"
      @touchstart="onTouchStart"
      @touchmove="onTouchMove"
      @keydown="onKeydown"
    >
      <template v-for="(message, index) in messages" :key="message.id">
        <UserMessage v-if="message.role === 'user'" :message="message" :last="index === messages.length - 1" />
        <AssistantMessage v-else :message="message" :last="index === messages.length - 1" />
      </template>
    </div>

    <button
      v-if="showJump()"
      type="button"
      class="absolute bottom-[128px] left-1/2 z-[6] flex h-[26px] -translate-x-1/2 items-center gap-[5px] rounded-full border border-line bg-panel px-[10px] text-[11.5px] text-ink3 shadow-sh2 transition-colors hover:border-line3 hover:text-ink2"
      aria-label="回到底部"
      @click="reattach"
    >
      回到底部
      <AppIcon name="i-chevdown" class="size-[12px]" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import type { ThreadMessage } from '../../types/thread'
import { useScrollFollow, type ScrollMetrics } from '../../composables/use-scroll-follow'
import AppIcon from '../ui/AppIcon.vue'
import AssistantMessage from './AssistantMessage.vue'
import UserMessage from './UserMessage.vue'

const props = defineProps<{ messages: ThreadMessage[] }>()

const box = ref<HTMLElement | null>(null)

function readMetrics(): ScrollMetrics {
  const node = box.value
  return {
    scrollTop: node?.scrollTop ?? 0,
    scrollHeight: node?.scrollHeight ?? 0,
    clientHeight: node?.clientHeight ?? 0
  }
}

function scrollToBottom(): void {
  const node = box.value
  if (node) node.scrollTop = node.scrollHeight
}

const { onScroll, stick, detach, reattach, showJump } = useScrollFollow({
  getMetrics: readMetrics,
  scrollToBottom
})

const lastText = computed(() => props.messages.at(-1)?.text ?? '')

watch(
  () => [props.messages.length, lastText.value],
  () => nextTick(stick)
)

onMounted(stick)

function onWheel(event: WheelEvent): void {
  if (event.deltaY < 0) detach()
}

let touchY = 0

function onTouchStart(event: TouchEvent): void {
  touchY = event.touches[0].clientY
}

function onTouchMove(event: TouchEvent): void {
  if (event.touches[0].clientY > touchY + 4) detach()
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'ArrowUp' || event.key === 'PageUp' || event.key === 'Home') detach()
}
</script>
