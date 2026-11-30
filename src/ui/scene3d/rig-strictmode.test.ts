/**
 * CharacterRig chịu được StrictMode của React (npm run dev): effect gắn → dọn thử (dispose) → gắn lại với đúng bản sao
 * đó. Trước đây sau lần dọn thử hoạt hình bị dừng hẳn, người chơi đứng ở tư thế gốc (đứng thẳng) cạnh ghế thay vì
 * ngồi; bản build (không StrictMode) thì bình thường nên e2e không bắt được.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { describe, expect, it } from 'vitest'
import { CHARACTER_MODELS } from './models'
import { PLAYER_SCALE, playerLook } from './people'
import { CharacterRig } from './rig'

async function load(url: string): Promise<GLTF> {
  const b = readFileSync(resolve(import.meta.dirname, '../../../public', url.slice(1)))
  return new Promise((ok, bad) => new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, '', ok, bad))
}

/** độ cao hông so với gót (đơn vị model): đứng ~1,1, ngồi ghế thấp thì thấp hẳn */
function hipY(rig: CharacterRig) {
  rig.root.updateMatrixWorld(true)
  const hips = rig.model.getObjectByName('Hips')!
  const p = new THREE.Vector3()
  hips.getWorldPosition(p)
  return p.y / rig.model.scale.y
}

const look = playerLook({ shirt: '#3a7ca5', hat: '#d9c98f', hatRim: '#a08850' })

describe('CharacterRig và StrictMode', () => {
  it('ngồi bình thường: hông hạ thấp', async () => {
    const rig = new CharacterRig(await load(CHARACTER_MODELS.male), look, 'fee_pond', PLAYER_SCALE)
    const standing = hipY(rig)
    rig.setMode('sit', true)
    rig.update(1 / 60)
    expect(hipY(rig)).toBeLessThan(standing * 0.7)
  })

  it('dọn thử rồi gắn lại (revive) vẫn ngồi, không về tư thế đứng', async () => {
    const rig = new CharacterRig(await load(CHARACTER_MODELS.male), look, 'fee_pond', PLAYER_SCALE)
    const standing = hipY(rig)
    rig.setMode('sit', true)
    rig.dispose() // StrictMode: effect dọn thử trước khung hình đầu
    rig.revive() // effect chạy lại
    rig.update(1 / 60)
    expect(rig.mode).toBe('sit')
    expect(hipY(rig)).toBeLessThan(standing * 0.7)
  })

  it('revive khi chưa dispose thì không làm gì', async () => {
    const rig = new CharacterRig(await load(CHARACTER_MODELS.male), look, 'fee_pond', PLAYER_SCALE)
    rig.setMode('sit', true)
    rig.revive()
    rig.update(1 / 60)
    expect(rig.mode).toBe('sit')
  })
})
