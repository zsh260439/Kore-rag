/**
 * 负责：链路详情的指标数字滚动动画与格式化。
 * 不负责：详情加载、轮询或模板渲染；由页面在详情更新后调用 startMetricMotion。
 * 被谁调用：TraceConsole。
 */
import { ref } from 'vue'
import { metricMotionOf, type MetricModel, type TraceDetailModel } from './trace-view'

const METRIC_DURATION = 480

export function useTraceMetrics() {
  const animatedMetrics = ref<Record<string, number>>({})
  const motionSignature = ref('')
  let motionRaf = 0
  let metricStart = 0

  function metricText(metric: MetricModel): string {
    const current = animatedMetrics.value[metric.key]
    if (current === undefined) return metric.value
    if (metric.format === 's2') return `${(current / 1000).toFixed(2)}s`
    if (metric.format === 'ms') return `${Math.round(current)}ms`
    if (metric.format === 'cite') return `${Math.round(current)} 处`
    if (metric.format === 'pair') return `${Math.round(current)} → ${metric.suffix}`
    return Math.round(current).toLocaleString('zh-CN')
  }

  function startMetricMotion(model: TraceDetailModel | null): void {
    cancelAnimationFrame(motionRaf)
    animatedMetrics.value = {}
    if (model === null) return
    const motions = model.metrics.map((metric) => ({ key: metric.key, motion: metricMotionOf(metric, model.status) }))
    const signature = `${model.runId}|${model.status}`
    if (motions.every((item) => item.motion === null) || signature === motionSignature.value) return
    motionSignature.value = signature
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    metricStart = performance.now()
    const frame = (now: number) => {
      const progress = Math.min(1, (now - metricStart) / METRIC_DURATION)
      const eased = 1 - (1 - progress) ** 3
      const next: Record<string, number> = {}
      for (const item of motions) {
        if (item.motion !== null) next[item.key] = item.motion.target * eased
      }
      animatedMetrics.value = next
      if (progress < 1) motionRaf = requestAnimationFrame(frame)
      else animatedMetrics.value = {}
    }
    motionRaf = requestAnimationFrame(frame)
  }

  function stopMetricMotion(): void {
    cancelAnimationFrame(motionRaf)
  }

  return { metricText, startMetricMotion, stopMetricMotion }
}
