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
/* 唯一来源：取值按仓库实测基线 docs/evidence/baseline/knowledge.md:269/271/476/484，
   与 koreai-app.html 2851-2856 的 #kc-root 覆盖层一致（8px / 999px / 16.5px）。
   圆点大小按 v4 的特异度分层：基础 .badge .b 为 4px（ok/err），.badge.prog .b 覆盖为 5px。 */
.badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 20px;
  padding: 0 8px;
  border-radius: 999px;
  background: var(--color-sunk);
  color: var(--color-ink3);
  font-size: 11px;
  line-height: 16.5px;
  white-space: nowrap;
}

.badge .b {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: currentColor;
}

.badge.ok {
  background: var(--color-okbg);
  color: var(--color-ok);
}

.badge.prog {
  background: var(--color-soft);
  color: var(--color-accent);
}

.badge.prog .b {
  width: 5px;
  height: 5px;
  animation: pulse 1.8s ease infinite;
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

/* 基准没有 idle 专属规则：待构建等中间态直接落回 .badge 的中性灰默认值。 */
</style>
