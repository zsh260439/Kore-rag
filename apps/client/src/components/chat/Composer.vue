<template>
  <div
    class="mx-auto w-full max-w-[760px] rounded-[16px] border border-line2 bg-panel shadow-composer focus-within:border-[rgb(23_107_117_/_0.45)] focus-within:ring-[3px] focus-within:ring-[rgb(23_107_117_/_0.07)]"
  >
    <textarea
      ref="box"
      :value="modelValue"
      rows="1"
      class="block max-h-[240px] min-h-[46px] w-full resize-none bg-transparent px-3.5 pt-3 text-[14px] leading-[1.6] placeholder:text-ink4 focus:outline-none [field-sizing:content]"
      placeholder="问点什么，或 @ 引用文档"
      aria-label="输入问题"
      @input="onInput"
      @keydown.enter.exact.prevent="submit"
    />

    <div class="flex items-center gap-2 px-2 pt-[7px] pb-2">
      <div class="flex min-w-0 flex-1 items-center">
        <button
          v-for="tool in tools"
          :key="tool.label"
          type="button"
          class="grid size-7 place-items-center rounded-r2 transition-colors"
          :class="tool.on ? 'bg-soft text-accent' : 'text-ink4 hover:bg-sunk hover:text-ink2'"
          :aria-label="tool.label"
          :aria-pressed="tool.on"
        >
          <AppIcon :name="tool.icon" class="size-[15px]" />
        </button>
      </div>

      <div class="flex items-center gap-1.5">
        <button
          v-if="running"
          type="button"
          class="grid size-[30px] place-items-center rounded-full bg-accent text-panel transition-colors hover:bg-accent2"
          aria-label="停止生成"
          @click="emit('stop')"
        >
          <AppIcon name="i-stop" class="size-[15px]" />
        </button>
        <button
          v-else
          type="button"
          class="grid size-[30px] place-items-center rounded-full bg-accent text-panel transition-colors hover:bg-accent2 disabled:bg-sunk disabled:text-ink4"
          aria-label="发送"
          :disabled="!canSend"
          @click="submit"
        >
          <AppIcon name="i-send" class="size-[15px]" />
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import AppIcon from '../ui/AppIcon.vue'

const props = defineProps<{ modelValue: string; running: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: string]; send: []; stop: [] }>()

const box = ref<HTMLTextAreaElement | null>(null)
const canSend = computed(() => props.modelValue.trim() !== '' && !props.running)

const tools = [
  { icon: 'i-attach', label: '添加附件', on: false },
  { icon: 'i-at', label: '引用文档', on: false },
  { icon: 'i-act', label: '深度思考', on: false },
  { icon: 'i-web', label: '联网检索', on: true },
  { icon: 'i-retry', label: '查询改写', on: false }
]

function onInput(event: Event) {
  emit('update:modelValue', (event.target as HTMLTextAreaElement).value)
}

function submit() {
  if (canSend.value) emit('send')
}

function focus() {
  box.value?.focus()
}

defineExpose({ focus })
</script>
