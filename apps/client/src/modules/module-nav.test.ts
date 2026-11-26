import { describe, expect, it } from 'vitest'
import {
  backToList,
  initModuleNav,
  openDetail,
  selectSection,
  useModuleNav,
} from './module-nav'

type KbSection = 'overview' | 'kb'

describe('MODNAV-001 纯函数状态机', () => {
  it('初始进入指定 section，无详情', () => {
    expect(initModuleNav<KbSection>('overview')).toEqual({ section: 'overview', detailId: null })
  })

  it('切换 section 时清空已打开的详情', () => {
    const withDetail = openDetail(initModuleNav<KbSection>('overview'), 'kb', 'kb-1')

    const next = selectSection(withDetail, 'overview')

    expect(next).toEqual({ section: 'overview', detailId: null })
  })

  it('切到当前 section 时原样返回，不产生新对象', () => {
    const state = initModuleNav<KbSection>('kb')

    expect(selectSection(state, 'kb')).toBe(state)
  })

  it('打开详情同时记录 section 与 id', () => {
    expect(openDetail(initModuleNav<KbSection>('overview'), 'kb', 'kb-9')).toEqual({
      section: 'kb',
      detailId: 'kb-9',
    })
  })

  it('返回列表只清详情、保留 section；无详情时原样返回', () => {
    const withDetail = openDetail(initModuleNav<KbSection>('overview'), 'kb', 'kb-1')

    expect(backToList(withDetail)).toEqual({ section: 'kb', detailId: null })
    const plain = initModuleNav<KbSection>('kb')
    expect(backToList(plain)).toBe(plain)
  })
})

describe('MODNAV-002 响应式组合式封装', () => {
  it('go/open/back/reset 驱动只读 section 与 detailId', () => {
    const nav = useModuleNav<KbSection>('overview')

    expect(nav.section.value).toBe('overview')
    expect(nav.detailId.value).toBeNull()

    nav.open('kb', 'kb-3')
    expect(nav.section.value).toBe('kb')
    expect(nav.detailId.value).toBe('kb-3')

    nav.back()
    expect(nav.section.value).toBe('kb')
    expect(nav.detailId.value).toBeNull()

    nav.go('overview')
    expect(nav.section.value).toBe('overview')

    nav.open('kb', 'kb-5')
    nav.reset()
    expect(nav.section.value).toBe('overview')
    expect(nav.detailId.value).toBeNull()
  })
})
