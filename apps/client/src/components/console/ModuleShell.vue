<template>
  <main class="flex min-h-0 min-w-0 flex-col">
    <section class="mx-auto w-full max-w-[1240px] flex-1 overflow-auto px-8 pt-6 pb-14">
      <header class="mb-5 flex items-end justify-between gap-5">
        <div>
          <h1 class="text-[24px] leading-[1.25] font-[650] tracking-[-0.018em] text-foreground">{{ title }}</h1>
          <div v-if="subtitle" class="mt-1.5 text-[12.5px] text-muted-foreground">{{ subtitle }}</div>
        </div>
        <slot name="actions" />
      </header>
      <slot />
    </section>
  </main>
</template>

<script setup lang="ts">
defineProps<{
  title: string
  subtitle?: string
}>()
</script>
