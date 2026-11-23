import { describe, expect, it } from 'vitest'
import { stripCitationMarkers } from './copy-text'

describe('COPY-TEXT 引用角标清理', () => {
  it('复制时去除 [[n]] 角标，保留正文', () => {
    expect(stripCitationMarkers('温度应保持在 2～8℃[[1]]，超出需记录[[2]]。')).toBe('温度应保持在 2～8℃，超出需记录。')
  })

  it('无角标时原样返回', () => {
    expect(stripCitationMarkers('普通回答')).toBe('普通回答')
  })

  it('不误删单个方括号或普通数字', () => {
    expect(stripCitationMarkers('范围 [2, 8] 与编号 12')).toBe('范围 [2, 8] 与编号 12')
  })
})