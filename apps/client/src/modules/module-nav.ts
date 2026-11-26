import { computed, shallowRef } from 'vue'

/** 模块内部导航状态：当前 section + 钻取详情 id（列表 → 详情的跳转事实源）。 */
export interface ModuleNavState<TSection extends string> {
  section: TSection
  detailId: string | null
}

export function initModuleNav<TSection extends string>(section: TSection): ModuleNavState<TSection> {
  return { section, detailId: null }
}

/** 切换 section 互斥；离开当前 section 时关闭详情，避免跨 section 残留。 */
export function selectSection<TSection extends string>(
  state: ModuleNavState<TSection>,
  section: TSection,
): ModuleNavState<TSection> {
  if (state.section === section) return state
  return { section, detailId: null }
}

/** 钻取详情：记录目标 section 与真实 id。 */
export function openDetail<TSection extends string>(
  _state: ModuleNavState<TSection>,
  section: TSection,
  detailId: string,
): ModuleNavState<TSection> {
  return { section, detailId }
}

/** 返回列表：保留 section，只关闭详情。 */
export function backToList<TSection extends string>(
  state: ModuleNavState<TSection>,
): ModuleNavState<TSection> {
  if (state.detailId === null) return state
  return { ...state, detailId: null }
}

/** 模块内导航组合式：状态集中，页面只读取 section/detailId 并派发动作。 */
export function useModuleNav<TSection extends string>(initial: TSection) {
  // 状态机整体替换 state，浅响应即可，也避免 ref 对泛型 TSection 的 UnwrapRef 类型冲突。
  const state = shallowRef<ModuleNavState<TSection>>(initModuleNav(initial))

  const section = computed(() => state.value.section)
  const detailId = computed(() => state.value.detailId)

  function go(next: TSection) {
    state.value = selectSection(state.value, next)
  }

  function open(next: TSection, id: string) {
    state.value = openDetail(state.value, next, id)
  }

  function back() {
    state.value = backToList(state.value)
  }

  function reset() {
    state.value = initModuleNav(initial)
  }

  return { section, detailId, go, open, back, reset }
}
