import { ref } from 'vue'

export interface ToastItem {
  id: number
  text: string
}

const AUTO_CLOSE_MS = 2200

/** 轻量 toast 队列：每条独立计时，约 2.2s 自动关闭，不抢焦点。 */
export function useToast() {
  const toasts = ref<ToastItem[]>([])
  let sequence = 0

  function push(text: string) {
    const id = (sequence += 1)
    toasts.value.push({ id, text })
    setTimeout(() => {
      toasts.value = toasts.value.filter((item) => item.id !== id)
    }, AUTO_CLOSE_MS)
  }

  return { toasts, push }
}