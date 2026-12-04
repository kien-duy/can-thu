import { describe, expect, it } from 'vitest'
import { type PipInput, pipCanAct, pipStatus, pipSupported, pipTone } from './pip'
import { DEFAULT_PREFS, parsePrefs } from './prefs'

const base: PipInput = { shiftOn: true, shiftOver: false, phase: 'ready', wait: undefined, hasBait: true }

describe('cửa sổ nổi: trạng thái hiển thị theo pha', () => {
  it('chờ quăng: sẵn sàng, hết mồi thì báo hết mồi', () => {
    expect(pipStatus(base)).toBe('ready')
    expect(pipStatus({ ...base, hasBait: false })).toBe('noBait')
    expect(pipStatus({ ...base, phase: 'charging' })).toBe('charging')
  })

  it('đang chờ phao: đứng yên, cá vờn (cả lúc phao trả về giữa hai đợt), GIẬT! đúng cửa sổ giật', () => {
    expect(pipStatus({ ...base, phase: 'sinking', wait: 'settling' })).toBe('sinking')
    expect(pipStatus({ ...base, phase: 'waiting', wait: 'quiet' })).toBe('quiet')
    expect(pipStatus({ ...base, phase: 'waiting', wait: 'nibbling' })).toBe('nibbling')
    expect(pipStatus({ ...base, phase: 'waiting', wait: 'after' })).toBe('nibbling')
    expect(pipStatus({ ...base, phase: 'waiting', wait: 'window' })).toBe('strike')
  })

  it('trận kéo, vớt, kết quả', () => {
    expect(pipStatus({ ...base, phase: 'fighting' })).toBe('fighting')
    expect(pipStatus({ ...base, phase: 'landable' })).toBe('landable')
    expect(pipStatus({ ...base, phase: 'result' })).toBe('result')
  })

  it('chưa vào ca, hết ca: phải về game; trận kéo dở lúc vừa hết giờ vẫn kéo tiếp được', () => {
    expect(pipStatus({ ...base, shiftOn: false })).toBe('noShift')
    expect(pipStatus({ ...base, shiftOver: true })).toBe('over')
    expect(pipCanAct('noShift')).toBe(false)
    expect(pipCanAct('over')).toBe(false)
    expect(pipCanAct('strike')).toBe(true)
    // store đợi xong trận kéo mới đặt shiftOver, nhưng session có thể đã đóng ở chỗ khác: vẫn cho kéo
    expect(pipStatus({ ...base, shiftOn: false, phase: 'fighting' })).toBe('fighting')
  })

  it('nền nổi bật: đỏ khi phải bấm ngay, cam khi có chuyện, còn lại bình thường', () => {
    expect(pipTone('strike')).toBe('alert')
    expect(pipTone('landable')).toBe('alert')
    expect(pipTone('nibbling')).toBe('warn')
    expect(pipTone('noBait')).toBe('warn')
    expect(pipTone('quiet')).toBe('calm')
    expect(pipTone('fighting')).toBe('calm')
  })

  it('ngoài trình duyệt (không có documentPictureInPicture) thì không hỗ trợ', () => {
    expect(pipSupported()).toBe(false)
  })
})

describe('cài đặt "Tự mở cửa sổ nổi"', () => {
  it('mặc định bật; bản lưu cũ chưa có thì bật; tắt thì giữ tắt', () => {
    expect(DEFAULT_PREFS.pipAuto).toBe(true)
    expect(parsePrefs({ quality: 'low' }).pipAuto).toBe(true)
    expect(parsePrefs({ pipAuto: false }).pipAuto).toBe(false)
    expect(parsePrefs({ pipAuto: 'no' }).pipAuto).toBe(true)
  })
})
