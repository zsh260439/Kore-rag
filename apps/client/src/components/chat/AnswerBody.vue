<script setup lang="ts">
import { computed } from 'vue'
import { bindRefPunctuation, tokenizeParagraph } from '../../utils/answer-tokens'

const props = defineProps<{ text: string }>()

const paragraphs = computed(() =>
  props.text.split('\n\n').map((item) => bindRefPunctuation(tokenizeParagraph(item.trim())))
)
</script>

<template>
  <div class="max-w-[70ch] text-[15.5px] leading-[1.85] tracking-[0.008em] text-ink2 break-words">
    <p v-for="(inline, index) in paragraphs" :key="index" class="mb-3.5 last:mb-0">
      <template v-for="(segment, at) in inline" :key="at">
        <strong v-if="segment.kind === 'strong'" class="font-semibold">{{ segment.text }}</strong>
        <span v-else-if="segment.kind === 'ref-punct'" class="whitespace-nowrap"><button
            type="button"
            class="inline-block min-w-[15px] rounded-[3px] bg-[#eef1f6] px-[3px] text-center align-[1.5px] text-[10px] leading-[15px] font-medium text-ink3 transition-colors hover:bg-[rgb(23_107_117_/_0.16)] hover:text-accent2"
            :aria-label="`引用 ${segment.n}`"
          >{{ segment.n }}</button>{{ segment.punct }}</span>
        <span v-else-if="segment.kind === 'text'">{{ segment.text }}</span>
      </template>
    </p>
  </div>
</template>
