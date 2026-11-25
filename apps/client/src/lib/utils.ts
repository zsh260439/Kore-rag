import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** shadcn-vue 约定的类名合并入口：后写类覆盖冲突，避免条件样式互相打架。 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}