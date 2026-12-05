/* eslint-disable react-hooks/immutability -- R3F: gom ref các phần (chân, đầu, đuôi) vào parts để useFrame cử động */
/**
 * Hình khối của kẻ trộm cá (mèo, cò, gấu, gấu mèo, cá sấu): thân, đầu, đuôi, chân, cánh, con cá đang tha. Tách khỏi
 * thieves3d.tsx (không kéo theo store) để unit test vẽ được.
 */
import * as THREE from 'three'
import type { FishTint } from './fish'
import type { ThiefLook } from './thieves'

/** Một khối. `key`: khi dựng nhiều khối bằng .map */
export const box = (size: [number, number, number], colour: string, pos: [number, number, number] = [0, 0, 0], rot?: [number, number, number], key?: number) => (
  <mesh key={key} position={pos} rotation={rot}>
    <boxGeometry args={size} />
    <meshStandardMaterial color={colour} flatShading />
  </mesh>
)

/** Chân: nhóm xoay quanh hông (gốc ở đỉnh chân), để đung đưa khi đi. */
function Leg({ at, len, w, colour, legRef }: { at: [number, number, number]; len: number; w: number; colour: string; legRef: (g: THREE.Group | null) => void }) {
  return (
    <group position={at} ref={legRef}>
      {box([w, len, w], colour, [0, -len / 2, 0])}
    </group>
  )
}

export type Parts = { legs: THREE.Group[]; head: THREE.Group | null; tail: THREE.Group | null; wings: THREE.Group[]; fish: THREE.Group | null }

/** Thân từng loài (đầu hướng +z, gốc ở chỗ chân chạm đất). */
export function Body({ kind, parts, tint, len }: { kind: ThiefLook; parts: Parts; tint: FishTint; len: number }) {
  const leg = (i: number) => (g: THREE.Group | null) => {
    if (g) parts.legs[i] = g
  }
  const head = (g: THREE.Group | null) => void (parts.head = g)
  const tail = (g: THREE.Group | null) => void (parts.tail = g)
  const fish = (g: THREE.Group | null) => void (parts.fish = g)
  const wing = (i: number) => (g: THREE.Group | null) => {
    if (g) parts.wings[i] = g
  }
  // con cá đang tha: khối cá nằm ngang trong miệng (tay), màu lưng, bụng, vây đúng loài bị lấy (fish.ts)
  const fishMesh = (at: [number, number, number], s: number) => {
    const k = s * len
    return (
      <group ref={fish} position={at} visible={false}>
        {box([0.2 * k, 0.045 * k, 0.05 * k], tint.back, [0, 0.022 * k, 0])}
        {box([0.19 * k, 0.04 * k, 0.048 * k], tint.belly, [0, -0.02 * k, 0])}
        {box([0.05 * k, 0.03 * k, 0.052 * k], tint.back, [0.08 * k, 0.012 * k, 0])}
        {box([0.06 * k, 0.1 * k, 0.02 * k], tint.fin, [-0.12 * k, 0, 0])}
        {box([0.06 * k, 0.025 * k, 0.015 * k], tint.fin, [0, 0.055 * k, 0])}
        {box([0.012 * k, 0.012 * k, 0.054 * k], '#111111', [0.075 * k, 0.025 * k, 0])}
      </group>
    )
  }
  switch (kind) {
    case 'meo': {
      const fur = '#9a7b55'
      return (
        <>
          {box([0.17, 0.15, 0.4], fur, [0, 0.24, 0])}
          {/* sọc mướp */}
          {box([0.175, 0.02, 0.05], '#5e4a33', [0, 0.32, 0.05])}
          {box([0.175, 0.02, 0.05], '#5e4a33', [0, 0.32, -0.08])}
          <group ref={head} position={[0, 0.34, 0.22]}>
            {box([0.15, 0.13, 0.13], fur)}
            {box([0.04, 0.06, 0.03], fur, [-0.05, 0.09, 0], [0, 0, 0.2])}
            {box([0.04, 0.06, 0.03], fur, [0.05, 0.09, 0], [0, 0, -0.2])}
            {box([0.03, 0.02, 0.01], '#e8d25a', [-0.035, 0.02, 0.066])}
            {box([0.03, 0.02, 0.01], '#e8d25a', [0.035, 0.02, 0.066])}
          </group>
          <group ref={tail} position={[0, 0.3, -0.2]}>
            {box([0.035, 0.035, 0.3], fur, [0, 0.1, -0.12], [0.8, 0, 0])}
          </group>
          {(
            [
              [-0.06, 0.17, 0.14],
              [0.06, 0.17, 0.14],
              [-0.06, 0.17, -0.14],
              [0.06, 0.17, -0.14],
            ] as [number, number, number][]
          ).map((at, i) => (
            <Leg key={i} at={at} len={0.17} w={0.04} colour={fur} legRef={leg(i)} />
          ))}
          {fishMesh([0, 0.3, 0.32], 1)}
        </>
      )
    }
    case 'gau': {
      const fur = '#3d2b1f'
      return (
        <>
          {box([0.7, 0.62, 1.25], fur, [0, 0.75, 0])}
          {/* gù vai: gấu cao nhất ở vai, mông thấp */}
          {box([0.66, 0.3, 0.55], fur, [0, 1.05, 0.3])}
          <group ref={head} position={[0, 0.95, 0.75]}>
            {box([0.42, 0.38, 0.36], fur)}
            {box([0.2, 0.15, 0.16], '#6b4c34', [0, -0.06, 0.24])}
            {box([0.07, 0.05, 0.03], '#111111', [0, -0.02, 0.33])}
            {box([0.1, 0.1, 0.06], fur, [-0.17, 0.22, -0.04])}
            {box([0.1, 0.1, 0.06], fur, [0.17, 0.22, -0.04])}
            {box([0.04, 0.04, 0.01], '#111111', [-0.1, 0.06, 0.18])}
            {box([0.04, 0.04, 0.01], '#111111', [0.1, 0.06, 0.18])}
          </group>
          {(
            [
              [-0.22, 0.5, 0.42],
              [0.22, 0.5, 0.42],
              [-0.22, 0.5, -0.42],
              [0.22, 0.5, -0.42],
            ] as [number, number, number][]
          ).map((at, i) => (
            <Leg key={i} at={at} len={0.5} w={0.2} colour={fur} legRef={leg(i)} />
          ))}
          {fishMesh([0, 0.82, 1.1], 2)}
        </>
      )
    }
    case 'gau_meo': {
      // gấu mèo: thân xám, mặt nạ đen viền trắng, đuôi xù khoanh đen xám, đi bằng bốn chân, cầm cá bằng hai tay
      const fur = '#7c7c76'
      return (
        <>
          {box([0.26, 0.22, 0.46], fur, [0, 0.3, 0])}
          <group ref={head} position={[0, 0.4, 0.27]}>
            {box([0.2, 0.17, 0.16], fur)}
            {box([0.21, 0.06, 0.02], '#161616', [0, 0.01, 0.08])}
            {box([0.07, 0.03, 0.02], '#f2f2ee', [-0.06, 0.06, 0.081])}
            {box([0.07, 0.03, 0.02], '#f2f2ee', [0.06, 0.06, 0.081])}
            {box([0.08, 0.07, 0.08], '#e9e7df', [0, -0.04, 0.11])}
            {box([0.03, 0.025, 0.02], '#111111', [0, -0.02, 0.16])}
            {box([0.05, 0.06, 0.03], fur, [-0.07, 0.11, -0.02])}
            {box([0.05, 0.06, 0.03], fur, [0.07, 0.11, -0.02])}
          </group>
          <group ref={tail} position={[0, 0.34, -0.23]}>
            {[0, 1, 2, 3, 4].map((k) => box([0.09, 0.09, 0.07], k % 2 ? '#1d1d1b' : '#a5a59e', [0, 0.02 + k * 0.025, -0.04 - k * 0.065], undefined, k))}
          </group>
          {(
            [
              [-0.08, 0.2, 0.16],
              [0.08, 0.2, 0.16],
              [-0.08, 0.2, -0.16],
              [0.08, 0.2, -0.16],
            ] as [number, number, number][]
          ).map((at, i) => (
            <Leg key={i} at={at} len={0.2} w={0.05} colour="#3a3a36" legRef={leg(i)} />
          ))}
          {fishMesh([0, 0.28, 0.36], 1.2)}
        </>
      )
    }
    case 'ca_sau': {
      // cá sấu caiman: thân dài thấp, vảy lưng gồ thành hàng, mõm dài, mắt vàng nhô; gốc ở sau đầu, thân đuôi về -z
      const hide = '#4c553a'
      const ridge = '#39412b'
      const belly = '#8a8460'
      return (
        <>
          {box([0.38, 0.15, 0.82], hide, [0, 0.1, -0.5])}
          {box([0.3, 0.04, 0.78], belly, [0, 0.03, -0.5])}
          {[-0.18, -0.36, -0.54, -0.72].map((z) => (
            <group key={z}>
              {box([0.05, 0.05, 0.08], ridge, [-0.08, 0.2, z])}
              {box([0.05, 0.05, 0.08], ridge, [0.08, 0.2, z])}
            </group>
          ))}
          <group ref={head} position={[0, 0.12, -0.06]}>
            {box([0.26, 0.12, 0.2], hide, [0, 0, 0.04])}
            {box([0.17, 0.07, 0.34], hide, [0, -0.02, 0.3])}
            {box([0.16, 0.03, 0.32], belly, [0, -0.065, 0.29])}
            {box([0.04, 0.02, 0.02], '#2a2e20', [0, 0.02, 0.46])}
            {box([0.06, 0.06, 0.06], ridge, [-0.08, 0.075, 0.04])}
            {box([0.06, 0.06, 0.06], ridge, [0.08, 0.075, 0.04])}
            {box([0.02, 0.025, 0.01], '#d8b84a', [-0.08, 0.085, 0.075])}
            {box([0.02, 0.025, 0.01], '#d8b84a', [0.08, 0.085, 0.075])}
            {fishMesh([0, -0.03, 0.4], 1.1)}
          </group>
          <group ref={tail} position={[0, 0.09, -0.9]}>
            {box([0.22, 0.11, 0.34], hide, [0, 0, -0.16])}
            {box([0.15, 0.09, 0.34], hide, [0, -0.01, -0.48])}
            {box([0.08, 0.07, 0.3], hide, [0, -0.02, -0.78])}
            {[-0.1, -0.3, -0.5, -0.7].map((z) => box([0.04, 0.06, 0.07], ridge, [0, 0.06, z], undefined, z))}
          </group>
          {(
            [
              [-0.21, 0.08, -0.22],
              [0.21, 0.08, -0.22],
              [-0.21, 0.08, -0.76],
              [0.21, 0.08, -0.76],
            ] as [number, number, number][]
          ).map((at, i) => (
            <Leg key={i} at={at} len={0.08} w={0.08} colour={hide} legRef={leg(i)} />
          ))}
        </>
      )
    }
    case 'co': {
      return (
        <group position={[0, 0.62, 0]}>
          {box([0.15, 0.15, 0.45], '#f4f4f4')}
          <group ref={head} position={[0, 0.05, 0.2]}>
            {box([0.05, 0.3, 0.05], '#f4f4f4', [0, 0.14, 0.03], [0.25, 0, 0])}
            {box([0.07, 0.07, 0.11], '#f4f4f4', [0, 0.29, 0.08])}
            {box([0.025, 0.025, 0.17], '#d9a42b', [0, 0.28, 0.2])}
            {fishMesh([0, 0.27, 0.3], 0.8)}
          </group>
          {[-1, 1].map((s, i) => (
            <group key={s} ref={wing(i)} position={[s * 0.07, 0.04, 0]}>
              {box([0.5, 0.02, 0.22], '#ffffff', [s * 0.25, 0, 0])}
            </group>
          ))}
          {[-0.04, 0.04].map((x, i) => (
            <Leg key={x} at={[x, -0.07, -0.02]} len={0.55} w={0.018} colour="#2c2a24" legRef={leg(i)} />
          ))}
        </group>
      )
    }
  }
}
