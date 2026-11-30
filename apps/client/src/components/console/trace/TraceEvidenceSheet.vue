<template>
  <Dialog :open="hit !== null" @update:open="(open: boolean) => { if (!open) emit('close') }">
    <DialogPortal>
      <DialogOverlay class="left-[56px] bg-[rgba(32,42,48,0.32)] backdrop-blur-[2px]" />
      <DialogContent
        v-if="hit"
        data-trace-evidence
        class="fixed left-[calc(50%+28px)] top-1/2 z-50 grid max-h-[min(84vh,900px)] w-[688px] max-w-[calc(100vw-72px)] -translate-x-1/2 -translate-y-1/2 grid-rows-[minmax(0,1fr)] gap-0 overflow-hidden rounded-t-[16px] border border-line bg-panel p-0 shadow-[0_40px_96px_-32px_rgba(16,24,40,0.4),0_10px_28px_-16px_rgba(16,24,40,0.22)] focus:outline-none"
      >
        <div class="flex h-full min-h-0 flex-col">
          <header class="flex flex-none items-start gap-3 border-b border-line px-5 pb-3 pt-4">
            <div class="min-w-0 flex-1">
              <DialogTitle class="text-[15px] font-[650] leading-[1.42] tracking-[-0.011em] text-ink">证据原文</DialogTitle>
              <DialogDescription class="mt-1 flex flex-wrap items-center gap-[7px] text-[11.5px] tabular-nums text-ink4">
                <span class="min-w-0 truncate text-ink3">{{ hit.doc }}</span>
                <span class="h-[9px] w-px bg-line2" />
                <span>第 {{ hit.page ?? PLACEHOLDER }} 页</span>
                <span class="h-[9px] w-px bg-line2" />
                <span class="font-mono tabular-nums">score {{ scoreText }}</span>
              </DialogDescription>
            </div>
            <DialogClose
              aria-label="关闭"
              class="flex size-6 flex-none items-center justify-center rounded-r2 text-ink3 transition-colors hover:bg-hover2 hover:text-ink"
            >
              <AppIcon name="i-x" class="size-4" />
            </DialogClose>
          </header>

          <div data-trace-evidence-body class="min-h-0 flex-1 overflow-auto px-5 py-[18px]">
            <div data-trace-evidence-locate class="mb-3.5">
              <div class="mb-1 text-[10px] text-ink4">定位</div>
              <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-ink2">
                <span>
                  p.<mark v-if="hit.page !== null" class="ev-hl">{{ hit.page }}</mark>
                  <template v-else>{{ PLACEHOLDER }}</template>
                </span>
                <span class="text-line3">·</span>
                <mark v-if="hit.section !== null" class="ev-hl">{{ hit.section }}</mark>
                <template v-else>{{ PLACEHOLDER }}</template>
                <span data-trace-evidence-chunk class="ml-auto rounded-[3px] bg-soft px-[5px] py-[1px] font-mono text-[10.5px] text-accent2">{{ hit.chunkId }}</span>
              </div>
              <div class="mt-1 break-all font-mono text-[10.5px] text-ink4">
                document
                <mark v-if="hit.documentId !== PLACEHOLDER" class="ev-hl">{{ hit.documentId }}</mark>
                <template v-else>{{ PLACEHOLDER }}</template>
                · revision
                <mark v-if="hit.revisionId !== PLACEHOLDER" class="ev-hl">{{ hit.revisionId }}</mark>
                <template v-else>{{ PLACEHOLDER }}</template>
              </div>
            </div>

            <div data-trace-evidence-text class="rounded-r2 border border-line bg-subhead px-3 py-2.5 text-[12.5px] leading-[1.75] text-ink2">
              <template v-if="hit.text === ''">{{ PLACEHOLDER }}</template>
              <template v-else>
                <template v-for="(segment, index) in textSegments" :key="index">
                  <mark v-if="segment.hit" class="ev-hl-text">{{ segment.text }}</mark>
                  <template v-else>{{ segment.text }}</template>
                </template>
              </template>
            </div>

            <div v-if="hit.matchedBy.length" class="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] text-ink4">
              <span>命中</span>
              <span v-for="item in hit.matchedBy" :key="item" class="rounded-[3px] bg-tag px-[5px] py-[1px] font-mono text-[10.5px]">{{ item }}</span>
            </div>
          </div>

          <footer class="flex flex-none items-center justify-end gap-2 border-t border-line bg-subhead px-5 py-3">
            <Button
              variant="outline"
              size="sm"
              class="text-[12.5px]"
              :disabled="hit.text === ''"
              @click="emit('copy', hit)"
            >
              <AppIcon name="i-copy" class="size-3" />
              复制片段
            </Button>
            <Button
              data-trace-open-document
              size="sm"
              class="text-[12.5px]"
              :disabled="!canOpen"
              :title="openTitle"
              @click="emit('openDocument', hit)"
            >
              在文档中打开
            </Button>
          </footer>
        </div>
      </DialogContent>
    </DialogPortal>
  </Dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { DialogContent, DialogPortal } from 'reka-ui'
import AppIcon from '@/components/ui/AppIcon.vue'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogDescription, DialogOverlay, DialogTitle } from '@/components/ui/dialog'
import { PLACEHOLDER, evidenceHighlightTerms, highlightSegments, type HitRowModel } from './trace-view'

const props = defineProps<{ hit: HitRowModel | null; canOpenDocument?: boolean }>()
const emit = defineEmits<{
  close: []
  copy: [hit: HitRowModel]
  openDocument: [hit: HitRowModel]
}>()

const scoreText = computed(() => {
  const row = props.hit
  if (row === null) return PLACEHOLDER
  return row.score === null ? PLACEHOLDER : row.score.toFixed(2)
})

const canOpen = computed(() => props.canOpenDocument === true && props.hit !== null && props.hit.documentId !== PLACEHOLDER)

/** 高亮只认这条命中真实带出的定位字段与正文数字事实，不做同义词推断。 */
const textSegments = computed(() => {
  const row = props.hit
  if (row === null) return []
  return highlightSegments(
    row.text,
    evidenceHighlightTerms(row.text, [row.section, row.page === null ? null : `第 ${row.page} 页`]),
  )
})

const openTitle = computed(() => {
  if (props.hit === null) return ''
  if (props.canOpenDocument !== true) return '文档入口由集成层接入后开放'
  return props.hit.documentId === PLACEHOLDER ? '该片段缺少文档定位信息' : '在知识库中打开并定位到该片段'
})
</script>

<style scoped>
/* 基准 koreai-app.html 的 .hl：只标确定性字段，不用第二套色值。 */
.ev-hl {
  border-radius: 2px;
  background: rgba(23, 107, 117, 0.12);
  box-shadow: 0 0 0 2px rgba(23, 107, 117, 0.06);
  padding: 0 1px;
  color: inherit;
}

/* 基准 .qbox mark：证据正文里的确定性事实用同一套黄色高亮。 */
.ev-hl-text {
  border-radius: 2px;
  background: rgba(255, 214, 102, 0.45);
  padding: 0 1px;
  color: inherit;
}
</style>
