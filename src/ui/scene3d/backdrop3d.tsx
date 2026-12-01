/* eslint-disable react-hooks/immutability -- R3F: cập nhật đối tượng three trong useFrame là cách dùng chuẩn */
/**
 * Trời và phông xa của cảnh 3D: vòm trời chuyển màu theo giờ, thời tiết (đi theo camera), mặt đất nối dài tới chân
 * trời, phông xa gộp một mesh, mây trôi chậm, dây điện. Bố cục ở scene3d/backdrop.ts (hàm thuần, có test), dựng hình
 * ở scene3d/backdropMesh.ts. Thêm 3–5 lệnh vẽ: vòm trời (thay cho Sky của drei), mặt đất, phông xa, mây, dây điện.
 */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { prefersReducedMotion } from '../../game/cameraView'
import type { Quality } from '../../game/prefs'
import { backdropOf, DOME_R, type SkyPalette } from './backdrop'
import { backdropGeometry, backdropMaterial, backdropUniforms, cloudGeometry, domeMaterial, domeUniforms, sheetGeometry, wireGeometry } from './backdropMesh'
import type { Theme } from './layout'

/** Mây trôi: vòng quanh trục đứng, một vòng ~40 phút. */
const CLOUD_DRIFT = 0.0026

type Props = { theme: Theme; quality: Quality; palette: SkyPalette; sunDir: readonly [number, number, number]; ground: string; bank: string }

/** Gán bảng màu trời vào uniform của phông xa (mây dùng chung, nhân thêm màu mây). */
function applyPalette(u: ReturnType<typeof backdropUniforms>, p: SkyPalette, sunDir: Props['sunDir'], tint: string) {
  u.uSunDir.value.set(...sunDir).normalize()
  u.uSun.value.set(p.sunColour).multiplyScalar(p.sunI)
  u.uAmb.value.set(p.zenith).lerp(new THREE.Color('#ffffff'), 0.6).multiplyScalar(p.ambI)
  u.uFog.value.set(p.horizon)
  u.uFogNear.value = p.fogNear
  u.uFogFar.value = p.fogFar
  u.uTint.value.set(tint)
}

export function SkyAndBackdrop({ theme, quality, palette, sunDir, ground, bank }: Props) {
  const bd = useMemo(() => backdropOf(theme, quality), [theme, quality])
  const geo = useMemo(() => backdropGeometry(bd), [bd])
  const clouds = useMemo(() => (bd.clouds.length ? cloudGeometry(bd.clouds) : null), [bd])
  const sheet = useMemo(() => sheetGeometry(bd.hole, ground, bank), [bd, ground, bank])
  const wires = useMemo(() => wireGeometry(bd.wires), [bd])
  const u = useMemo(() => backdropUniforms(), [])
  const cu = useMemo(() => backdropUniforms(), [])
  const du = useMemo(() => domeUniforms(), [])
  const mat = useMemo(() => backdropMaterial(u), [u])
  const cloudMat = useMemo(() => backdropMaterial(cu), [cu])
  const dome = useMemo(() => domeMaterial(du), [du])
  useEffect(
    () => () => {
      for (const g of [geo, clouds, sheet, wires]) g?.dispose()
    },
    [geo, clouds, sheet, wires],
  )
  useEffect(() => () => [mat, cloudMat, dome].forEach((m) => m.dispose()), [mat, cloudMat, dome])

  useEffect(() => {
    applyPalette(u, palette, sunDir, '#ffffff')
    applyPalette(cu, palette, sunDir, palette.cloud)
    // mây cao: gần như không bị sương "nâng" (mây là phần của trời)
    cu.uFogFar.value = Math.max(palette.fogFar * 1.6, 220)
    du.uZenith.value.set(palette.zenith)
    du.uHorizon.value.set(palette.horizon)
    du.uGlow.value.set(palette.glow)
    du.uGlowAmt.value = palette.glowAmt
    du.uSunDir.value.set(...sunDir).normalize()
  }, [u, cu, du, palette, sunDir])

  const domeRef = useRef<THREE.Mesh>(null)
  const cloudRef = useRef<THREE.Mesh>(null)
  const still = useMemo(() => prefersReducedMotion(), [])
  useFrame(({ camera }, dt) => {
    // vòm trời theo camera (phông xa nằm trong group của hồ: đổi vị trí camera về hệ của group)
    const d = domeRef.current
    if (d) {
      d.position.copy(camera.position)
      d.parent?.worldToLocal(d.position)
    }
    if (cloudRef.current && !still) cloudRef.current.rotation.y += dt * CLOUD_DRIFT
  })
  return (
    <>
      <mesh ref={domeRef} material={dome} renderOrder={-1} frustumCulled={false}>
        <sphereGeometry args={[DOME_R, 32, 16]} />
      </mesh>
      <mesh geometry={sheet}>
        <meshStandardMaterial vertexColors flatShading side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={2} />
      </mesh>
      <mesh geometry={geo} material={mat} frustumCulled={false} />
      {clouds && <mesh ref={cloudRef} geometry={clouds} material={cloudMat} frustumCulled={false} />}
      {wires && (
        <lineSegments geometry={wires} frustumCulled={false}>
          <lineBasicMaterial color={palette.phase === 'night' ? '#0d1418' : '#3a3a38'} />
        </lineSegments>
      )}
    </>
  )
}
