<template>
  <div class="proc" :class="{ bare: bare, folded: !bare && collapsed }">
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
          <Collapsible
            v-for="step in steps"
            :key="step.id"
            :open="!!step.open"
            class="step"
            :class="[`state-${step.state}`, `type-${step.type}`]"
            @update:open="step.open = $event"
          >
            <CollapsibleTrigger class="st-h" :aria-expanded="!!step.open">
              <AppIcon name="i-chev" class="chev" :class="{ open: !!step.open }" />
              <AppIcon :name="step.icon" class="sic" />
              <b>{{ step.title }}</b>
              <span v-if="step.sub" class="st-q">{{ step.sub }}</span>
              <span class="st-m">
                <span v-if="step.state === 'run'" class="dots"><i v-for="d in 3" :key="d" /></span>
                <span v-else>{{ formatMs(step.ms) }}</span>
              </span>
            </CollapsibleTrigger>
            <CollapsibleContent class="st-b">
              <div class="st-b-in">
                <p v-if="step.text" class="st-in">{{ step.text }}</p>
                <div v-if="step.payload.length" class="tool-p">
                  <div v-for="row in step.payload" :key="row.label" class="tp-r">
                    <span>{{ row.label }}</span>
                    <span>{{ row.value }}</span>
                  </div>
                </div>
              </div>
            </CollapsibleContent>
          </Collapsible>
        </div>
      </CollapsibleContent>
    </Collapsible>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { RunStatus } from '@kore/share-type'
import AppIcon from '../ui/AppIcon.vue'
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
  margin: 2px 0 8px;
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
.proc-sum .chev {
  width: 11px;
  height: 11px;
  color: var(--color-ink4);
  transition: transform 0.2s;
}
.proc-sum .chev.open {
  transform: rotate(90deg);
}
.proc-sum .sic {
  width: 13px;
  height: 13px;
  color: var(--color-accent);
  opacity: 0.62;
}
.proc-sum .pl {
  letter-spacing: 0.01em;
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
  transition: width 0.45s cubic-bezier(0.25, 1, 0.5, 1), opacity 0.16s;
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

/* 折叠/展开走 grid-rows + 透明度 + 轻微位移，避免"硬切" */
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
  padding: 3px 0 1px;
  opacity: 1;
  transform: none;
  transition: opacity 0.3s ease 0.06s, transform 0.42s cubic-bezier(0.22, 1, 0.36, 1);
}
.proc-body-box[data-state='closed'] > .pb-in {
  opacity: 0;
  transform: translateY(-4px);
  transition-delay: 0s;
}
.step {
  margin: 0 0 2px;
  animation: step-rise 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
}
@keyframes step-rise {
  0% {
    opacity: 0;
    transform: translateY(8px);
  }
  100% {
    opacity: 1;
    transform: none;
  }
}
.step:last-child {
  margin-bottom: 0;
}
.st-h {
  display: flex;
  align-items: center;
  gap: 9px;
  height: 31px;
  width: 100%;
  padding: 0 9px 0 8px;
  border-radius: 8px;
  text-align: left;
  transition: background 0.22s, color 0.22s;
}
.step.state-run .st-h {
  background: var(--color-hover2);
}
.st-h .sic {
  width: 13.5px;
  height: 13.5px;
  color: var(--color-ink4);
}
.step.state-run .st-h .sic {
  color: var(--color-accent);
  animation: sic-pulse 1.7s ease-in-out infinite;
}

@keyframes sic-pulse {
  0%,
  100% {
    opacity: 0.4;
    transform: scale(0.9);
  }
  50% {
    opacity: 1;
    transform: scale(1);
  }
}

/* 思考中：淡银光扫过字面，不改字重与占位（Demo wmshine 口径） */
.step.state-run.type-think .st-h b {
  background-image: linear-gradient(
    100deg,
    var(--color-ink2) 0%,
    var(--color-ink2) 44%,
    #a9b4b2 47%,
    #7d8a86 50%,
    #a9b4b2 53%,
    var(--color-ink2) 56%,
    var(--color-ink2) 100%
  );
  background-size: 280% 100%;
  background-repeat: no-repeat;
  background-clip: text;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  color: transparent;
  animation: wm-shine 2.6s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}

@keyframes wm-shine {
  0% {
    background-position: 100% 0;
  }
  58% {
    background-position: 0% 0;
  }
  100% {
    background-position: 0% 0;
  }
}
.st-h b {
  font-weight: 500;
  color: var(--color-ink2);
}
.step.state-done .st-h b {
  color: var(--color-ink4);
  font-weight: 450;
}
.step.state-done .st-h .sic {
  color: var(--color-ink4);
  opacity: 0.75;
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
  margin-left: 15px;
  padding-left: 16px;
  border-left: 1px solid var(--color-line2);
  max-width: min(100%, 615px);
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
  margin: 6px 0;
  padding: 9px 11px;
  border-radius: 8px;
  background: var(--color-hover2);
  font-size: 13px;
  line-height: 1.75;
  color: var(--color-ink3);
  white-space: pre-wrap;
}
.tool-p {
  margin: 6px 0;
  padding: 7px 11px;
  border-radius: 8px;
  background: var(--color-hover2);
}
.tp-r {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 2px 0;
  font-size: 12.5px;
}
.tp-r span:first-child {
  color: var(--color-ink4);
}
.tp-r span:last-child {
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
@media (prefers-reduced-motion: reduce) {
  .step,
  .step.state-run .st-h .sic,
  .step.state-run.type-think .st-h b,
  .dots i {
    animation: none;
  }
  .step.state-run.type-think .st-h b {
    background: none;
    -webkit-text-fill-color: currentColor;
    color: var(--color-ink2);
  }
  .proc-body-box,
  .pb-in,
  .st-b,
  .st-b-in,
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
