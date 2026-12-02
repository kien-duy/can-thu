import { afterEach, describe, expect, it, vi } from 'vitest'
import { useCamView } from './cameraView'

const reduce = (on: boolean) =>
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: on && q.includes('reduce'), media: q }) as MediaQueryList)

afterEach(() => {
  vi.unstubAllGlobals()
  useCamView.setState({ mode: 'default', request: null })
})

describe('về góc câu', () => {
  it('bình thường thì lượn về (returning), cảnh 3D chuyển sang default khi tới nơi', () => {
    reduce(false)
    useCamView.getState().viewAngler()
    useCamView.getState().goBack()
    expect(useCamView.getState().mode).toBe('returning')
    expect(useCamView.getState().request?.kind).toBe('return')
  })

  it('giảm chuyển động thì về thẳng ngay lúc bấm, không chờ khung hình 3D', () => {
    reduce(true)
    useCamView.getState().viewAngler()
    useCamView.getState().goBack()
    expect(useCamView.getState().mode).toBe('default')
    expect(useCamView.getState().request?.kind).toBe('snap')
  })
})
