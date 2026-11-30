<template>
  <span :class="['badge', tone]"><i class="b"></i>{{ label }}</span>
</template>

<script setup lang="ts">
import type { StatusTone } from './kb-mappers'

defineProps<{
  tone: StatusTone
  label: string
}>()
</script>

<style scoped>
/* 唯一来源：对齐 v4 知识库页最终层叠的 .badge（koreai-app.html 446-452）。 */
.badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 20px;
  padding: 0 7px;
  border-radius: 10px;
  font-size: 11px;
  white-space: nowrap;
}

.badge .b {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
}

.badge.ok {
  background: var(--color-okbg);
  color: var(--color-ok);
}

.badge.prog {
  background: var(--color-soft);
  color: var(--color-accent2);
}

.badge.prog .b {
  animation: pulse 1.4s infinite;
}

@keyframes pulse {
  0%,
  100% {
    opacity: 1;
  }

  50% {
    opacity: 0.25;
  }
}

.badge.err {
  background: var(--color-errbg);
  color: var(--color-err);
}

/* 基准没有 idle 专属配色：待构建等中间态沿用中性灰，与 .badge 默认值一致。 */
.badge.idle {
  background: var(--color-sunk);
  color: var(--color-ink3);
}
</style>
