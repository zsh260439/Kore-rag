<template>
  <div class="group/msg relative" :class="{ 'msg-row-last': last }">
    <div class="relative mx-auto w-full max-w-[824px] px-8 pt-0.5 pb-[26px]">
      <time class="absolute top-[11px] right-[calc(100%-16px)] font-mono text-[12px] font-medium tracking-[0.01em] text-ink4 tabular-nums">
        {{ at }}
      </time>

      <span class="absolute top-2.5 bottom-0 left-5 w-2" aria-hidden="true">
        <span v-if="!last" class="absolute top-2.5 bottom-0 left-[3px] w-px bg-line" />
        <span
          v-if="tone === 'user'"
          class="absolute top-1.5 left-0 size-[7px] rounded-full border border-line3 bg-bg ring-4 ring-bg"
        />
      </span>

      <div class="w-full min-w-0">
        <slot />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{ at: string; tone: 'user' | 'assistant'; last?: boolean }>(), { last: false })
</script>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .msg-row-last {
    animation: msg-in 180ms var(--ease-out-quint) both;
  }
}

@keyframes msg-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
</style>
