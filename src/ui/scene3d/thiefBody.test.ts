/**
 * Thân kẻ trộm cá dựng bằng .map: mọi phần tử trong danh sách có key (React báo "Each child in a list should have a
 * unique key… Check the render method of `group`. It was passed a child from Body" ở npm run dev, issue #30).
 * Vẽ bằng react-dom/server: thẻ của three (mesh, boxGeometry) chỉ là thẻ lạ, đủ để React kiểm key.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Body } from './thiefBody'
import { THIEF_LOOKS } from './thieves'

afterEach(() => vi.restoreAllMocks())

describe('Body (kẻ trộm cá 3D)', () => {
  it.each(THIEF_LOOKS)('%s: không thiếu key trong danh sách', (kind) => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const parts = { legs: [], head: null, tail: null, wings: [], fish: null }
    renderToStaticMarkup(createElement(Body, { kind, parts, tint: { back: '#333333', belly: '#eeeeee', fin: '#777777' }, len: 1 }))
    const keyWarnings = err.mock.calls.map((c) => c.map(String).join(' ')).filter((m) => m.includes('"key"'))
    expect(keyWarnings).toEqual([])
  })
})
