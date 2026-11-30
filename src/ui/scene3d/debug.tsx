/**
 * Lớp gỡ lỗi cảnh 3D, bật bằng ?debug=scene (Scene3D.tsx tải file này chỉ khi có cờ đó):
 * - viền vàng: từng mảnh đất trong terrain.ts, vẽ ở mặt đất của nó;
 * - vòng chân mỗi vật (audit.ts): xanh là đúng chỗ, đỏ là sai luật (lỗi in ra console);
 * - dải cam mờ: hành lang dây và phao.
 * Chỉ để dev soát cảnh, không cho người chơi thấy.
 */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { Quality } from '../../game/prefs'
import { auditScene } from './audit'
import { CORRIDOR, type Theme } from './layout'
import { landOf, outline, type SeatKind, WATER_Y } from './terrain'

const LIFT = 0.04 // nổi trên mặt đất / mặt nước một chút cho khỏi chập hình
const SEGS = 20

/** Gộp nhiều vòng tròn thành một LineSegments (một lệnh vẽ cho mỗi màu). */
function rings(list: { x: number; y: number; z: number; r: number }[], colour: string) {
  const pos: number[] = []
  for (const it of list) {
    const r = Math.max(0.08, it.r)
    for (let k = 0; k < SEGS; k++) {
      const a = (k / SEGS) * Math.PI * 2
      const b = ((k + 1) / SEGS) * Math.PI * 2
      pos.push(it.x + Math.cos(a) * r, it.y + LIFT, it.z + Math.sin(a) * r, it.x + Math.cos(b) * r, it.y + LIFT, it.z + Math.sin(b) * r)
    }
  }
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  // luôn vẽ đè lên trên (vòng dưới tán cây, dưới chân người vẫn thấy)
  const line = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: colour, depthTest: false, transparent: true }))
  line.renderOrder = 999
  return line
}

export default function SceneDebug({ theme, seat, quality }: { theme: Theme; seat: SeatKind; quality: Quality }) {
  const objects = useMemo(() => {
    const { items, violations, corridor } = auditScene(theme, seat, quality)
    const badSet = new Set(violations.map((v) => v.item))
    const ok = items.filter((it) => it.cls !== 'any' && !badSet.has(it))
    const bad = items.filter((it) => badSet.has(it))
    const out: THREE.Object3D[] = [rings(ok, '#22c55e'), rings(bad, '#ef4444')]
    for (const l of landOf(theme, seat)) {
      const pts = outline(l).map(([x, z]) => new THREE.Vector3(x, l.top + LIFT, z))
      const loop = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#facc15', depthTest: false, transparent: true }))
      loop.renderOrder = 998
      out.push(loop)
    }
    const band = new THREE.Mesh(
      new THREE.PlaneGeometry(CORRIDOR.half * 2, CORRIDOR.zNear - CORRIDOR.zFar).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.28, depthWrite: false, depthTest: false }),
    )
    band.renderOrder = 997
    band.position.set(CORRIDOR.x, WATER_Y + LIFT, (CORRIDOR.zNear + CORRIDOR.zFar) / 2)
    out.push(band)
    return { out, report: [...violations.map((v) => `[${v.rule}] ${v.message}`), ...corridor] }
  }, [theme, seat, quality])

  useEffect(() => {
    // log cho dev (chỉ khi bật ?debug=scene)
    if (objects.report.length) console.warn(`can-thu ?debug=scene: ${theme}/${seat}/${quality}: ${objects.report.length} scene placement problems\n${objects.report.join('\n')}`)
    else console.info(`can-thu ?debug=scene: ${theme}/${seat}/${quality}: no scene placement problems`)
    return () => {
      for (const o of objects.out) {
        const m = o as THREE.Mesh
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
  }, [objects, theme, seat, quality])

  return (
    <group>
      {objects.out.map((o) => (
        <primitive key={o.uuid} object={o} />
      ))}
    </group>
  )
}
