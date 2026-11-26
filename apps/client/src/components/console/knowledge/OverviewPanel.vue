<template>
  <section class="flex flex-col gap-4">
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Card v-for="card in cards" :key="card.key" class="py-5">
        <CardContent class="flex flex-col gap-2 px-5">
          <CardDescription>{{ card.label }}</CardDescription>
          <CardTitle class="text-[22px] leading-none font-semibold tabular-nums text-foreground">
            {{ formatCount(card.value) }}
          </CardTitle>
        </CardContent>
      </Card>
    </div>
    <p class="text-[12.5px] text-muted-foreground">{{ subtitle }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { fetchConsoleStats, type ConsoleStats } from '@/api/kb-stats'
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card'
import { formatCount, formatGeneratedAt, toOverviewCards } from './kb-mappers'

const stats = ref<ConsoleStats | null>(null)

onMounted(async () => {
  const result = await fetchConsoleStats()
  stats.value = result.stats
})

const cards = computed(() => toOverviewCards(stats.value))
const subtitle = computed(() => formatGeneratedAt(stats.value?.generatedAt ?? null))
</script>
