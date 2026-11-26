<template>
  <main class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
    <slot />
  </main>
</template>

<script setup lang="ts">
// 纯壳：基准（koreai-app.html）中 kb/trace/set/eval 视图均隐藏全局 pagehead，
// 页头、版心与滚动容器由各模块自持（trace 全幅 nopad、set max-1320、kb 限版心、eval 全屏独立壳）。
</script>
