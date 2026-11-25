<template>
  <div class="proc">
    <Collapsible :open="bare || !collapsed" @update:open="onPanelOpen">
      <CollapsibleTrigger v-if="!bare" class="proc-sum" :aria-expanded="!collapsed">
        <AppIcon name="i-chev" class="chev" :class="{ open: !collapsed }" />
        <AppIcon name="i-spark" class="sic" />
        <span class="pl">{{ `思考过程 · ${steps.length} 步` }}</span>
        <span v-if="status === 'run'" class="dots live">
          <i v-for="d in 3" :key="d" />
        </span>
        <span class="pbar">
          <i
            v-for="(seg, index) in segments"
            :key="index"
            :data-kind="seg.kind"
            :style="{ width: `${seg.width}px` }"
            :title="seg.tip"
          />
        </span>
      </CollapsibleTrigger>

      <CollapsibleContent class="proc-body-box">
        <div class="pb-in">
          <ChainOfThought>
            <Collapsible
              v-for="step in steps"
              :key="step.id"
              :open="!!step.open"
              @update:open="step.open = $event"
            >
              <ChainOfThoughtStep :state="step.state" :class="[`state-${step.state}`, `type-${step.type}`]">
                <template #icon>
                  <AppIcon :name="step.icon" class="size-[13px]" />
                </template>

                <template #header>
                  <CollapsibleTrigger class="st-h" :aria-expanded="!!step.open">
                    <b>{{ step.title }}</b>
                    <span v-if="step.sub" class="st-q">{{ step.sub }}</span>
                    <span class="st-m">
                      <span v-if="step.state === 'run'" class="dots"><i v-for="d in 3" :key="d" /></span>
                      <span v-else>{{ formatMs(step.ms) }}</span>
                    </span>
                    <AppIcon name="i-chev" class="chev" :class="{ open: !!step.open }" />
                  </CollapsibleTrigger>
                </template>

                <CollapsibleContent class="st-b">
                  <div class="st-b-in">
                    <p v-if="step.text" class="st-in">{{ step.text }}</p>
                    <ChainOfThoughtResults v-if="step.payload.length">
                      <span v-for="row in step.payload" :key="row.label" class="tp-chip">
                        <span class="tp-k">{{ row.label }}</span>
                        <span class="tp-v">{{ row.value }}</span>
                      </span>
                    </ChainOfThoughtResults>
                  </div>
                </CollapsibleContent>
              </ChainOfThoughtStep>
            </Collapsible>
          </ChainOfThought>
        </div>
      </CollapsibleContent>
    </Collapsible>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { RunStatus } from '@kore/share-type'
import AppIcon from '../ui/AppIcon.vue'
import ChainOfThought from '../ui/chain-of-thought/ChainOfThought.vue'
import ChainOfThoughtResults from '../ui/chain-of-thought/ChainOfThoughtResults.vue'
import ChainOfThoughtStep from '../ui/chain-of-thought/ChainOfThoughtStep.vue'
import Collapsible from '../ui/collapsible/Collapsible.vue'
import CollapsibleContent from '../ui/collapsible/CollapsibleContent.vue'
import CollapsibleTrigger from '../ui/collapsible/CollapsibleTrigger.vue'
import { formatMs, procSegments, type ProcessStep } from '../../process/process-steps'

const props = defineProps<{ steps: ProcessStep[]; status: RunStatus }>()

const collapsed = ref(false)
const segments = computed(() => procSegments(props.steps))
const bare = computed(() => props.steps.length <= 1)

function onPanelOpen(open: boolean): void {
  if (!bare.value) collapsed.value = !open
}
</script>

<style scoped>
.proc {
  margin: 2px 0 10px;
}
.proc-sum {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 27px;
  padding: 0 9px 0 7px;
  margin-left: -7px;
  border-radius: 8px;
  color: var(--color-ink3);
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
  transition: background 0.18s, color 0.18s;
}
.proc-sum:hover {
  background: var(--color-tint);
  color: var(--color-ink2);
}
.chev {
  width: 11px;
  height: 11px;
  color: var(--color-ink4);
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}
.chev.open {
  transform: rotate(90deg);
}
.proc-sum .sic {
  width: 13px;
  height: 13px;
  color: var(--color-accent);
  opacity: 0.62;
}
.pbar {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.pbar i {
  height: 4px;
  border-radius: 1px;
  background: var(--color-ink4);
  opacity: 0.42;
  transition: width 0.45s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.16s;
}
.pbar i[data-kind='retrieve'] {
  background: var(--color-accent);
  opacity: 0.55;
}
.pbar i[data-kind='read'] {
  background: var(--color-accent);
  opacity: 0.3;
}
.pbar i[data-kind='wait'] {
  background: var(--color-line2);
  opacity: 1;
}

.proc-body-box {
  display: grid;
  grid-template-rows: 1fr;
  transition: grid-template-rows 0.42s cubic-bezier(0.22, 1, 0.36, 1);
}
.proc-body-box[data-state='closed'] {
  grid-template-rows: 0fr;
}
.proc-body-box > .pb-in {
  overflow: hidden;
}
.pb-in {
  padding: 6px 0 1px;
  opacity: 1;
  transition: opacity 0.3s ease 0.06s;
}
.proc-body-box[data-state='closed'] > .pb-in {
  opacity: 0;
  transition-delay: 0s;
}

.st-h {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 26px;
  text-align: left;
  border-radius: 6px;
  transition: color 0.2s;
}
.st-h b {
  font-weight: 500;
  font-size: 13px;
  color: var(--color-ink2);
}
.state-done .st-h b {
  color: var(--color-ink3);
  font-weight: 450;
}
.state-failed .st-h b {
  color: var(--color-err);
}
.st-q {
  color: var(--color-ink4);
  font-size: 12px;
}
.st-m {
  margin-left: auto;
  font-size: 12px;
  color: var(--color-ink4);
  font-variant-numeric: tabular-nums;
}
.state-run :deep(.cot-step) > span:first-of-type {
  border-color: var(--color-accent);
}

.st-b {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 0.4s cubic-bezier(0.22, 1, 0.36, 1);
}
.st-b[data-state='open'] {
  grid-template-rows: 1fr;
}
.st-b-in {
  overflow: hidden;
  opacity: 0;
  transform: translateY(-4px);
  transition: opacity 0.22s ease, transform 0.34s cubic-bezier(0.22, 1, 0.36, 1);
}
.st-b[data-state='open'] > .st-b-in {
  opacity: 1;
  transform: none;
  transition: opacity 0.3s ease 0.08s, transform 0.4s cubic-bezier(0.22, 1, 0.36, 1);
}
.st-in {
  margin: 6px 0 0;
  padding: 9px 11px;
  border-radius: 8px;
  background: var(--color-hover2);
  font-size: 13px;
  line-height: 1.75;
  color: var(--color-ink3);
  white-space: pre-wrap;
}
.tp-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border: 1px solid var(--color-line);
  border-radius: 999px;
  background: var(--color-panel);
  font-size: 11.5px;
}
.tp-k {
  color: var(--color-ink4);
}
.tp-v {
  color: var(--color-ink2);
  font-variant-numeric: tabular-nums;
}

.dots {
  display: inline-flex;
  gap: 3px;
}
.dots i {
  width: 3px;
  height: 3px;
  border-radius: 9999px;
  background: var(--color-ink4);
  animation: dotp 1.5s ease-in-out infinite;
}
.dots i:nth-child(2) {
  animation-delay: 200ms;
}
.dots i:nth-child(3) {
  animation-delay: 400ms;
}
@keyframes dotp {
  0%,
  100% {
    opacity: 0.25;
  }
  50% {
    opacity: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  .dots i {
    animation: none;
  }
  .proc-body-box,
  .pb-in,
  .st-b,
  .st-b-in,
  .chev,
  .pbar i {
    transition: none;
  }
  .pb-in,
  .st-b-in {
    opacity: 1;
    transform: none;
  }
}
</style>