<template>
  <div class="group/msg relative">
    <div class="relative mx-auto w-full max-w-[824px] px-8 pt-0.5 pb-[22px]">
      <time class="absolute top-[11px] right-[calc(100%-16px)] font-mono text-[12px] font-medium tracking-[0.01em] text-ink4 tabular-nums">
        {{ at }}
      </time>

      <span class="absolute top-2.5 bottom-0 left-5 w-2" aria-hidden="true">
        <span class="absolute top-2.5 bottom-0 left-[3px] w-px bg-line" />
        <span
          class="absolute top-1.5 left-0 size-[7px] rounded-full ring-4 ring-bg"
          :class="tone === 'assistant' ? 'bg-accent' : 'border border-line3 bg-bg'"
        />
      </span>

      <div class="w-full min-w-0">
        <slot />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ at: string; tone: 'user' | 'assistant' }>()
</script>
