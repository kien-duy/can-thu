import { describe, expect, it } from 'vitest'
import type { WeatherLook } from '../../game/crossSection'
import { isNightHour } from '../../sim/world'
import { artLook } from './look'

const KINDS: WeatherLook[] = ['sunny', 'cloudy', 'rain', 'storm', 'fog', 'flood']

describe('ảnh bìa chỗ câu theo giờ và thời tiết', () => {
  it('ngày nắng: 9h mặt trời cao, giữ màu gốc của tranh', () => {
    const l = artLook(9, 'sunny')
    expect(l).toMatchObject({ time: 'day', weather: 'fair', orb: 'sun', stars: false, rain: 0, lamps: false, sky: null, grade: null })
  })

  it('chiều tà 17h30: mặt trời thấp, nắng cam', () => {
    const l = artLook(17.5, 'sunny')
    expect(l).toMatchObject({ time: 'dusk', weather: 'fair', orb: 'low-sun', stars: false, lamps: false })
    expect(l.grade).not.toBeNull()
    expect(l.grade!.r[0] + l.grade!.r[1]).toBeGreaterThan(l.grade!.b[0] + l.grade!.b[1])
  })

  it('đêm 21h37 trời quang: trăng, sao, đèn, không có mặt trời', () => {
    const l = artLook(21, 'sunny')
    expect(l).toMatchObject({ time: 'night', weather: 'fair', orb: 'moon', stars: true, lamps: true, cloud: null })
  })

  it('mây, mưa, giông, sương: không thấy mặt trời; mưa và giông có vệt mưa, giông dày hơn', () => {
    expect(artLook(10, 'cloudy')).toMatchObject({ weather: 'cloudy', orb: 'none', rain: 0 })
    expect(artLook(10, 'fog')).toMatchObject({ weather: 'fog', orb: 'none', rain: 0, cloud: null })
    const rain = artLook(10, 'rain')
    const storm = artLook(10, 'storm')
    expect(rain).toMatchObject({ weather: 'rain', orb: 'none' })
    expect(storm.weather).toBe('rain')
    expect(rain.rain).toBeGreaterThan(0)
    expect(storm.rain).toBeGreaterThan(rain.rain)
    expect(rain.cloud).not.toBeNull()
  })

  it('đêm mưa: tối, không sao, vẫn thắp đèn', () => {
    expect(artLook(22, 'rain')).toMatchObject({ time: 'night', weather: 'rain', stars: false, lamps: true })
  })

  it('mốc đêm khớp isNightHour (cùng nguồn với thanh trạng thái và cảnh 3D); giờ ngoài 0–23 vẫn đúng', () => {
    for (let h = 0; h < 24; h++) for (const k of KINDS) expect(artLook(h, k).time === 'night', `${h}h ${k}`).toBe(isNightHour(h))
    expect(artLook(5, 'sunny').time).toBe('dusk')
    expect(artLook(7, 'sunny').time).toBe('day')
    expect(artLook(16, 'sunny').time).toBe('day')
    expect(artLook(17, 'sunny').time).toBe('dusk')
    expect(artLook(19, 'sunny').time).toBe('night')
    expect(artLook(-3, 'sunny')).toEqual(artLook(21, 'sunny'))
    expect(artLook(33, 'sunny')).toEqual(artLook(9, 'sunny'))
  })

  it('mặt trời chỉ có ban ngày, trăng chỉ có ban đêm', () => {
    for (let h = 0; h < 24; h++)
      for (const k of KINDS) {
        const l = artLook(h, k)
        if (l.orb === 'sun' || l.orb === 'low-sun') expect(l.time, `${h}h ${k}`).not.toBe('night')
        if (l.orb === 'moon' || l.stars) expect(l.time, `${h}h ${k}`).toBe('night')
      }
  })
})
