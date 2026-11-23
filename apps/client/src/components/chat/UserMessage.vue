<script setup lang="ts">
import type { ThreadMessage } from '../../types/thread'

defineProps<{ message: ThreadMessage }>()
</script>

<template>
  <div class="group/msg relative">
    <div class="relative mx-auto w-full max-w-[824px] px-8 pt-0.5 pb-[22px]">
      <time class="absolute top-[11px] right-[calc(100%-16px)] font-mono text-[12px] font-medium tracking-[0.01em] text-ink4 tabular-nums">
        {{ message.at }}
      </time>

      <span class="absolute top-2.5 bottom-0 left-5 w-2" aria-hidden="true">
        <span class="absolute top-2.5 bottom-0 left-[3px] w-px bg-line" />
        <span class="absolute top-1.5 left-0 size-[7px] rounded-full border border-line3 bg-bg ring-4 ring-bg" />
      </span>

      <div class="w-full min-w-0">
        <div
          class="mt-1 max-w-[640px] rounded-r4 border border-line bg-sunk px-3.5 py-[11px] text-[14.5px] leading-[1.7] text-ink2 break-words whitespace-pre-wrap"
        >
          {{ message.text }}
        </div>
      </div>
    </div>
  </div>
</template>
