import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Meter } from './Meter'

const html = (tone: 'primary' | 'alert') => renderToStaticMarkup(createElement(Meter, { label: 'Độ căng dây', icon: createElement('i', { className: 'own-icon' }), value: 0.9, tone }))

describe('Meter', () => {
  it('mức thường: icon riêng, không có dấu nguy hiểm', () => {
    const h = html('primary')
    expect(h).toContain('own-icon')
    expect(h).not.toContain('meter--danger')
    expect(h).not.toContain('data-danger')
  })
  it('mức nguy hiểm không chỉ bằng màu: thêm lớp kẻ sọc và thay icon bằng dấu cảnh báo', () => {
    const h = html('alert')
    expect(h).toContain('meter meter--danger')
    expect(h).toContain('data-danger="on"')
    expect(h).not.toContain('own-icon')
    expect(h).toContain('<svg')
    expect(h).toContain('aria-valuenow="90"')
  })
})
