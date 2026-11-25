import { toast } from 'vue-sonner'

/** 与 Demo 对齐的短提示时长：约 2.2s 自动消失，不抢焦点。 */
export const TOAST_DURATION_MS = 2200

/** 轻量提示入口：只做参数约定，队列与离场动画交给 vue-sonner。 */
export function useToast() {
  function push(text: string): void {
    toast(text, { duration: TOAST_DURATION_MS })
  }

  return { push }
}