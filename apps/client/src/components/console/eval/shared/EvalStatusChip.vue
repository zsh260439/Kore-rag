<template>
  <span
    class="inline-flex h-[22px] items-center gap-[6px] whitespace-nowrap rounded-[3px] px-2 text-[12.5px]"
    :class="TONE[status]"
  >
    <i class="size-[5px] rounded-full bg-current" :class="{ 'animate-pulse': status === 'running' }" />
    {{ LABEL[status] }}
  </span>
</template>

<script setup lang="ts">
import type { EvalRunRow } from '@kore/share-type'

defineProps<{ status: EvalRunRow['status'] }>()

/** 基准 #kc-root .st 的四态：成功 / 运行中 / 失败 / 已停止。 */
const LABEL: Record<EvalRunRow['status'], string> = {
  ok: '成功',
  running: '运行中',
  err: '失败',
  stop: '已停止'
}

const TONE: Record<EvalRunRow['status'], string> = {
  ok: 'bg-okbg text-ok',
  running: 'bg-soft text-accent',
  err: 'bg-errbg text-err',
  stop: 'bg-sunk text-ink3'
}
</script>
