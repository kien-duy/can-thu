/**
 * Quán nước ở bờ xa (bố cục ở scene3d/stall.ts): mái bạt và cột dựng bằng khối, ghế nhựa cùng hình ghế của người
 * câu (rig.ts), quầy, bánh mì, ngô, xô đá, bàn thấp, ly trà đá là model Kenney (kit.tsx PropGroups). Tối thì bóng
 * đèn dưới mái sáng lên như đèn ô dù. Ghế khách để sẵn; hàng xóm ra quán ngồi vào đó (people3d.tsx).
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { PropGroups } from './kit'
import type { Theme } from './layout'
import { sceneColour, STOOL_RED } from './people'
import { geometries, material } from './rig'
import { STALL_STOOL, type StallLayout, TARP, TARP_COLOUR } from './stall'

const STOOL_BLUE = '#2f6fa8'
/** chồng ghế: mỗi ghế cao hơn ghế dưới chừng này phần chiều cao ghế (ghế nhựa lồng vào nhau) */
const STACK_STEP = 0.32

export function Stall3D({ stall, theme, night }: { stall: StallLayout; theme: Theme; night: boolean }) {
  const tarp = useMemo(() => {
    const rise = TARP.back - TARP.front
    const len = Math.hypot(TARP.d, rise)
    // mặt bạt và diềm bạt rủ ở mép trước: một khối gộp, một lệnh vẽ
    const top = new THREE.BoxGeometry(TARP.w, 0.04, len)
    const valance = new THREE.BoxGeometry(TARP.w, 0.26, 0.03).translate(0, -0.13, len / 2)
    const geo = mergeGeometries([top.toNonIndexed(), valance.toNonIndexed()])!
    top.dispose()
    valance.dispose()
    return { geo, tilt: Math.atan2(rise, TARP.d), y: stall.y + (TARP.front + TARP.back) / 2 }
  }, [stall])
  useEffect(() => () => tarp.geo.dispose(), [tarp])
  const poleGeo = useMemo(() => new THREE.CylinderGeometry(TARP.pole, TARP.pole * 1.2, 1, 5).translate(0, 0.5, 0), [])
  const poles = useRef<THREE.InstancedMesh>(null)
  const stools = useRef<THREE.InstancedMesh>(null)
  const stoolItems = useMemo(() => {
    const out: { x: number; y: number; z: number; ry: number; colour: string }[] = stall.seats.map((s, i) => ({ x: s.stool[0], y: stall.y, z: s.stool[1], ry: s.ry, colour: i % 2 ? STOOL_BLUE : STOOL_RED }))
    for (let k = 0; k < stall.stack.n; k++) out.push({ x: stall.stack.x, y: stall.y + k * STALL_STOOL.h * STACK_STEP, z: stall.stack.z, ry: 0.1 * k, colour: k === 1 ? STOOL_BLUE : STOOL_RED })
    return out
  }, [stall])
  useLayoutEffect(() => {
    const o = new THREE.Object3D()
    const p = poles.current
    if (p) {
      stall.poles.forEach(([x, z], i) => {
        o.position.set(x, stall.y, z)
        o.rotation.set(0, 0, 0)
        // cột sau cao hơn cột trước: mái dốc về phía hồ
        o.scale.set(1, z < stall.cz ? TARP.back : TARP.front, 1)
        o.updateMatrix()
        p.setMatrixAt(i, o.matrix)
      })
      p.instanceMatrix.needsUpdate = true
      p.computeBoundingSphere()
    }
    const s = stools.current
    if (s) {
      const c = new THREE.Color()
      stoolItems.forEach((it, i) => {
        o.position.set(it.x, it.y, it.z)
        o.rotation.set(0, it.ry, 0)
        o.scale.set(STALL_STOOL.w, STALL_STOOL.h, STALL_STOOL.d)
        o.updateMatrix()
        s.setMatrixAt(i, o.matrix)
        s.setColorAt(i, c.set(sceneColour(it.colour, theme)))
      })
      s.instanceMatrix.needsUpdate = true
      if (s.instanceColor) s.instanceColor.needsUpdate = true
      s.computeBoundingSphere()
    }
  }, [stall, stoolItems, theme])
  const tarpColour = sceneColour(TARP_COLOUR[theme], theme)
  return (
    <group>
      <instancedMesh ref={poles} args={[poleGeo, material(sceneColour('#8a8a84', theme)), stall.poles.length]} />
      {/* mái bạt dốc từ sau ra trước, diềm bạt rủ ở mép trước */}
      <mesh geometry={tarp.geo} position={[stall.cx, tarp.y, stall.cz]} rotation={[tarp.tilt, 0, 0]} castShadow>
        <meshStandardMaterial color={tarpColour} flatShading side={THREE.DoubleSide} />
      </mesh>
      <instancedMesh ref={stools} args={[geometries().stool, material('#ffffff'), stoolItems.length]} castShadow />
      <PropGroups items={stall.props} theme={theme} />
      <mesh position={stall.bulb}>
        <sphereGeometry args={[0.1, 8, 6]} />
        <meshStandardMaterial color="#f4e8b0" emissive="#ffd27a" emissiveIntensity={night ? 3 : 0.15} />
      </mesh>
    </group>
  )
}
