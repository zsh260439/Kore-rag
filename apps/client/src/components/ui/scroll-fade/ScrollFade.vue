<template>
  <div
    :class="cn('scroll-fade overflow-y-auto', rootClass)"
    :style="{ '--scroll-fade-size': `${size}px` } as Record<string, string>"
  >
    <slot />
  </div>
</template>

<script setup lang="ts">
import { cn } from '../../../lib/utils'

withDefaults(defineProps<{ size?: number; rootClass?: string }>(), { size: 32 })
</script>

<style scoped>
/* 对滚动内容本身做遮罩：边缘处 item 自行淡出，不依赖背景色，也不覆盖交互。 */
.scroll-fade {
  scrollbar-width: none;
  mask-image: linear-gradient(
    to bottom,
    transparent 0,
    #000 var(--scroll-fade-size),
    #000 calc(100% - var(--scroll-fade-size)),
    transparent 100%
  );
  -webkit-mask-image: linear-gradient(
    to bottom,
    transparent 0,
    #000 var(--scroll-fade-size),
    #000 calc(100% - var(--scroll-fade-size)),
    transparent 100%
  );
}
.scroll-fade::-webkit-scrollbar {
  display: none;
}
</style>