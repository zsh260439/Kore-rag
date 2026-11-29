<template>
  <div
    :data-setting-field="field.key"
    class="flex min-w-0 flex-col gap-2 border-t border-line px-5 pb-[15px] pt-3.5"
    :class="[
      index % 2 === 0 ? 'border-r max-[980px]:border-r-0' : '',
      oddLast ? 'col-span-2 border-r-0 max-[980px]:col-span-1' : '',
    ]"
  >
    <div class="flex min-w-0 items-center gap-2">
      <span class="whitespace-nowrap text-[13px] font-medium text-ink">{{ field.label }}</span>
      <code
        class="min-w-0 truncate font-mono text-[10px] font-normal text-ink5"
        :title="field.key"
      >
        {{ field.key.split('.').pop() }}
      </code>
      <button
        v-if="field.type === 'bool'"
        type="button"
        role="switch"
        class="relative ml-auto h-[22px] w-[38px] flex-none rounded-full transition-colors"
        :class="value === true ? 'bg-accent' : 'bg-line2'"
        :aria-checked="value === true"
        :aria-label="field.label"
        @click="emit('toggle', field)"
      >
        <i
          class="absolute left-0.5 top-0.5 size-[18px] rounded-full bg-panel transition-transform"
          :class="value === true ? 'translate-x-4' : ''"
        />
      </button>
      <span
        v-if="overridden"
        class="ml-auto inline-flex items-center gap-1 whitespace-nowrap text-[10px] text-accent"
      >
        <i class="size-[5px] rounded-full bg-accent" />
        已覆盖 · 全局 {{ formatSettingValue(globalValue) }}
      </span>
    </div>

    <div v-if="field.type !== 'bool'" class="flex min-w-0 items-center gap-[7px]">
      <select
        v-if="field.type === 'select'"
        :data-setting-input="field.key"
        :value="value"
        class="h-[33px] w-full min-w-0 rounded-[7px] border border-line2 bg-panel px-2.5 text-[13.5px] text-ink outline-none focus:border-[rgba(23,107,117,0.6)] focus:shadow-[0_0_0_3px_rgba(23,107,117,0.1)]"
        @change="emit('update', field, ($event.target as HTMLSelectElement).value)"
      >
        <option v-for="option in field.options" :key="option" :value="option">
          {{ option }}
        </option>
      </select>
      <input
        v-else
        :data-setting-input="field.key"
        :type="field.type === 'text' ? 'text' : 'number'"
        :value="value"
        :placeholder="field.type === 'text' ? '本地环境默认' : undefined"
        :min="field.min"
        :max="field.max"
        :step="field.step ?? 1"
        class="h-[33px] w-full min-w-0 rounded-[7px] border border-line2 bg-panel px-2.5 text-[13.5px] tabular-nums text-ink outline-none [appearance:textfield] focus:border-[rgba(23,107,117,0.6)] focus:shadow-[0_0_0_3px_rgba(23,107,117,0.1)] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        @input="emit('update', field, ($event.target as HTMLInputElement).value)"
        @blur="emit('commit', field, ($event.target as HTMLInputElement).value)"
        @focus="field.type !== 'text' && ($event.target as HTMLInputElement).select()"
      />
      <span v-if="field.unit" class="flex-none text-[11px] text-ink4">{{ field.unit }}</span>
      <span
        v-if="field.type !== 'text' && field.type !== 'select'"
        class="flex flex-col justify-center gap-[2px]"
      >
        <button
          type="button"
          class="grid h-[15px] w-[22px] place-items-center rounded-[4px] border border-line2 bg-panel text-[11px] leading-none text-ink4 hover:text-ink"
          :aria-label="`增加 ${field.label}`"
          @click="emit('step', field, 1)"
        >
          +
        </button>
        <button
          type="button"
          class="grid h-[15px] w-[22px] place-items-center rounded-[4px] border border-line2 bg-panel text-[11px] leading-none text-ink4 hover:text-ink"
          :aria-label="`减少 ${field.label}`"
          @click="emit('step', field, -1)"
        >
          −
        </button>
      </span>
    </div>

    <p class="flex flex-wrap items-baseline gap-x-2 text-[11.5px] leading-[1.55] text-ink4">
      <span v-if="field.min !== undefined && field.max !== undefined">
        {{ field.min }}–{{ field.max }}{{ field.unit ? ` ${field.unit}` : '' }}
      </span>
      <span v-if="field.note">{{ field.note }}</span>
      <span class="text-ink5">· 默认 {{ formatSettingValue(field.defaultValue) }}</span>
      <span
        v-if="field.effect === 'pending'"
        class="rounded-[3px] bg-warnbg px-1 py-px text-[10px] text-warn-ink"
      >
        暂不生效
      </span>
    </p>
  </div>
</template>

<script setup lang="ts">
import type { RuntimeSettingField, RuntimeSettingValue } from '@kore/share-type'
import { formatSettingValue, type SettingsDraft } from './settings-model'

defineProps<{
  field: RuntimeSettingField
  value: SettingsDraft[string]
  index: number
  oddLast: boolean
  overridden: boolean
  globalValue: RuntimeSettingValue
}>()

const emit = defineEmits<{
  update: [field: RuntimeSettingField, raw: string]
  commit: [field: RuntimeSettingField, raw: string]
  step: [field: RuntimeSettingField, direction: 1 | -1]
  toggle: [field: RuntimeSettingField]
}>()
</script>
