/* eslint-disable react-hooks/immutability -- R3F: cập nhật đối tượng three trong useFrame là cách dùng chuẩn */
/**
 * Cảnh 3D low-poly (M3): mỗi địa điểm một cảnh riêng, nước bằng shader, trời theo giờ thật,
 * sinh vật ghé qua, camera tự lại gần phao khi cá rỉa. Cây cỏ, đá, sen súng dùng model CC0 của Kenney; trâu, nai,
 * hàng xóm và thân người chơi (góc rộng) dùng model có hoạt hình của Quaternius (scene3d/kit.tsx, scene3d/people3d.tsx,
 * nguồn ghi trong ASSETS.md); cần, dây, phao, ô dù, cầu tre, thú nhỏ vẫn dựng bằng khối. Model tải hỏng thì nhóm đó
 * quay về hình khối cũ bên dưới.
 */
import { Stars } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { lazy, type ReactNode, type RefObject, Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Line2 } from 'three/examples/jsm/lines/Line2.js'
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { type Creature, CREATURES, locationOf, type Npc, type Seat } from '../content'
import { anglerPreset, approach, clampOrbit, dragOrbit, fovFor, type Orbit, orbitAllowed, orbitFrom, orbitLook, orbitPosition, settled, type Vec3, wideView, zoomOrbit } from '../game/camera'
import { prefersReducedMotion, useCamView } from '../game/cameraView'
import { cosmeticOf, DEFAULT_LOOK, lookOf } from '../game/cosmetics'
import { useSeatWalk } from '../game/seatWalk'
import { npcCatchesBetween, npcPlaces } from '../game/neighbours'
import { chumSpotsOf } from '../game/chum'
import { chumLevels, snackNow } from '../game/player'
import { floatPose } from '../game/pose'
import { type Quality, SNACK_MS, useGame, worldClock } from '../game/store'
import { type ChumMode, chumThrowM } from '../sim/chum'
import { isSurging } from '../sim/fight'
import { floatSpotM, type GameState, waitStatus } from '../sim/game'
import { createRng } from '../sim/rng'
import { seatOf } from '../sim/seat'
import { localHour } from '../sim/world'
import { weatherLook, type WeatherLook } from '../game/crossSection'
import { riverReaches, skyPalette, type SkyPalette } from './scene3d/backdrop'
import { SkyAndBackdrop } from './scene3d/backdrop3d'
import { Jetty, JungleExtras, Rain3D, RiverLife3D } from './scene3d/amazon3d'
import { FLOOD_RISE } from '../game/riverLife'
import { reachGeometry } from './scene3d/backdropMesh'
import { CAST_FLIGHT_MS, castFlight, FIGHT_FISH_M, fightFish, fightHeading, FLOAT_X, SEAT_EYE, SEAT_ZOOM, seatLook } from './scene3d/cast'
import { rodLook, type RodLook, shownRodId, TWIG_LEAVES } from './scene3d/rodLook'
import { LandedFish3D, LIFT } from './scene3d/fish3d'
import { liftedFish } from './scene3d/fish'
import { AnimalModel, type AnimalAction, isAnimal, ModelBoundary, ModelGroups, ModelSet, PropGroups } from './scene3d/kit'
import { allSeatModels, BRIDGE, CULVERT, ICE_BOX, type Placement, PLAYER_UMBRELLA, playerSeatProps, sceneryModels, STAKE_H, STAKE_Y, STAKES, type Theme, umbrellasOf } from './scene3d/layout'
import type { ModelId, PropId } from './scene3d/models'
import { sceneColour } from './scene3d/people'
import { NpcCharacter, PlayerAngler, VICTORY_MS } from './scene3d/people3d'
import { APPLIED, SeatWalkDirector, watchSeatChanges, WALK_RT, WhileSeated } from './scene3d/seatWalk3d'
import { THIEF_EYE, THIEF_LOOK_AT, thiefCamera } from './scene3d/thieves'
import { CaimanTake3D, Ducks3D, HookedCaiman3D, type HookedCaimanAt, type TakeAt, Thieves3D } from './scene3d/thieves3d'
import { type PropPlacement, SNACK_MODEL, stallFor, stallLayout, stallPose } from './scene3d/stall'
import { Stall3D } from './scene3d/stall3d'
import { FAR_BANK_Y, type Land, LAND_BOTTOM, lakeLand, lakeSurfaceAt, NEAR_BANK_Y, type Pose, type SeatKind, seatKindsOf, seatPose, type Surface, visitorAnchor, WATER_Y } from './scene3d/terrain'
import { fireflyAt, FLYER_SCALE, flyerPose, FROG_PAD, isFlyer, MONKEY_SCALE, visitorPose } from './scene3d/visitors'
import { npcTarget } from './scene3d/walkways'
import { addRing, CHUM_BED_BALLS, CHUM_FLIGHT_S, type ChumBall, chumBallAt, chumBalls, chumBubbleEvery, chumCloud, fightRing, RING_SLOTS, type RingSource, ringUniforms, SHORE_BOX, SHORE_MAX, shoreField, WATER_LEVEL, WATER_TIERS, windOf } from './scene3d/water'

/**
 * ?debug=scene: vẽ viền đất, vòng chân mỗi vật (xanh: đúng chỗ, đỏ: sai theo scene3d/audit.ts) và hành lang dây,
 * phao. Chỉ để dev soát cảnh; không bật thì không tải file, không thêm hình nào, không tốn gì.
 */
const DEBUG_SCENE = typeof location !== 'undefined' && new URLSearchParams(location.search).get('debug') === 'scene'
const SceneDebug = lazy(() => import('./scene3d/debug'))

const SEG = 0.06 // m mỗi nấc, phóng to so với thật để nhìn rõ từ bờ

const THEME = {
  fee_pond: { deep: '#1f5a6b', shallow: '#3f8a8f', ground: '#6f8f4e', fog: '#dfe9ee' },
  river: { deep: '#2f5a5a', shallow: '#5f8a7a', ground: '#6b8f45', fog: '#e6ead8' },
  mountain: { deep: '#123c52', shallow: '#2f6f86', ground: '#3f6b3a', fog: '#cfdbe0' },
  // hồ sen: nước nông, xanh rêu ngả nâu; bờ cỏ tươi
  lotus: { deep: '#2a5a4e', shallow: '#5f8a66', ground: '#6a9048', fog: '#e2ebe0' },
  // moong đá: nước sâu, xanh đen; bờ đá xám
  quarry: { deep: '#0c2a36', shallow: '#1f5260', ground: '#6f7268', fog: '#d6dcdc' },
  // Sông Amazon: nước nâu đục phù sa; bờ rừng mưa xanh sẫm
  amazon: { deep: '#3a2e1c', shallow: '#7a6040', ground: '#4f6a34', fog: '#d8dccb' },
} as const

/** Mưa lũ: nước còn đục, vàng nâu hơn (dâng cao, xem WATER_LEVEL). */
const FLOOD_WATER = { deep: '#4a3820', shallow: '#8e7048' } as const

const isNight = (h: number) => h < 5 || h >= 19

function sunPosition(hour: number): [number, number, number] {
  const a = ((hour - 6) / 12) * Math.PI // 6h mọc, 18h lặn
  return [Math.cos(a) * 100, Math.sin(a) * 60, -80]
}

// ---------------------------------------------------------------- nước

/**
 * Vòng gợn đang loang trên mặt nước (scene3d/water.ts): phao và cá thả vòng vào đây, Water đọc mỗi khung hình.
 * Thời gian theo đồng hồ khung hình của R3F (clock.elapsedTime), cùng đồng hồ mọi useFrame dùng.
 */
const WATER_RINGS = { list: [] as RingSource[], slots: RING_SLOTS }
function dropRing(x: number, z: number, at: number, strength: number) {
  WATER_RINGS.list = addRing(WATER_RINGS.list, WATER_RINGS.slots, { x, z, at, strength })
}

const SHORE_W = 256
const SHORE_H = 112
const shoreCache = new Map<string, THREE.DataTexture>()
/** Bảng khoảng cách tới bờ (hệ hồ) thành texture (tính một lần cho mỗi địa điểm; giữ lại cho lần vào sau). */
function shoreTexture(theme: Theme) {
  const key = theme
  let t = shoreCache.get(key)
  if (!t) {
    t = new THREE.DataTexture(shoreField(theme, SHORE_W, SHORE_H), SHORE_W, SHORE_H, THREE.RedFormat, THREE.UnsignedByteType)
    t.magFilter = t.minFilter = THREE.LinearFilter
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
    t.needsUpdate = true
    shoreCache.set(key, t)
  }
  return t
}

const waterVert = /* glsl */ `
  uniform float uTime;
  uniform float uFlow;
  varying vec3 vWorld;
  varying vec2 vGrad;
  void main() {
    vec3 p = position;
    float a = p.x * 0.35 + uTime * 0.9 + p.y * 0.2;
    float b = p.y * 0.6 - uTime * (1.3 + uFlow);
    p.z += sin(a) * 0.05 + sin(b) * 0.03;
    // độ dốc sóng lớn theo x, z của thế giới (mặt phẳng xoay -90° quanh x: z thế giới = -y của hình)
    vGrad = vec2(cos(a) * 0.0175, -(cos(a) * 0.01 + cos(b) * 0.018));
    vec4 world = modelMatrix * vec4(p, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`
/**
 * Mặt nước: màu nước theo độ sâu, phản chiếu trời theo pháp tuyến đã gợn (Fresnel), ánh mặt trời (đêm: ánh trăng)
 * lấp lánh trên gợn. Gợn nhỏ là WAVES lớp sóng hướng theo gió, tắt dần ở xa (khỏi nhiễu răng cưa), mạnh yếu theo
 * vệt gió trôi chậm; vòng gợn quanh phao từ uRings; viền bọt sát bờ và bóng hàng cây bờ xa từ bảng uShore.
 * Chỉ dùng GLSL ES 1.0 (vòng lặp số lần cố định, không đạo hàm màn hình).
 */
const waterFrag = /* glsl */ `
  uniform float uTime;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uSky;
  uniform vec3 uZenith;
  uniform vec3 uSunDir;
  uniform vec3 uSunCol;
  uniform vec3 uMoonDir;
  uniform float uNight;
  uniform float uGlint;
  uniform vec2 uWindDir;
  uniform float uWind;
  uniform float uCalm;
  uniform float uDrift;
  uniform float uFlowX;
  uniform vec2 uFlowDir;
  uniform vec4 uViewToLake;
  uniform vec4 uRings[RINGS];
  uniform sampler2D uShore;
  uniform vec4 uShoreBox;
  uniform vec4 uChum;
  uniform vec4 uChumCol;
  varying vec3 vWorld;
  varying vec2 vGrad;

  float hash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }

  void main() {
    vec2 p = vWorld.xz;
    vec3 toCam = cameraPosition - vWorld;
    float dist = length(toCam);
    vec3 v = toCam / dist;
    vec2 flow = uFlowDir * (uFlowX * uTime);

    // bờ: khoảng cách tới mép nước (bảng ở hệ hồ; ngoài bảng thì coi như giữa hồ)
    vec2 pl = vec2(uViewToLake.x * p.x + uViewToLake.y * p.y, -uViewToLake.y * p.x + uViewToLake.x * p.y) + uViewToLake.zw;
    vec2 suv = (pl - uShoreBox.xy) * uShoreBox.zw;
    float ds = ${SHORE_MAX.toFixed(1)};
    if (suv.x > 0.0 && suv.x < 1.0 && suv.y > 0.0 && suv.y < 1.0) ds = texture2D(uShore, suv).r * ${SHORE_MAX.toFixed(1)};

    // vệt gió: chỗ lặng phẳng lì, chỗ gió gợn lăn tăn; trôi chậm theo gió (sông: theo cả dòng); sát bờ kín gió hơn
    vec2 wp = p - uWindDir * (uDrift * uTime) - flow;
#ifdef WARP
    float w = noise(wp * 0.05) * 0.65 + noise(wp * 0.13 + 7.3) * 0.35;
#else
    float w = noise(wp * 0.06); // mức thấp: một lớp nhiễu cho vệt gió
#endif
    float gust = smoothstep(uCalm - 0.1, uCalm + 0.2, w);
    float strength = uWind * mix(0.12, 1.0, gust) * mix(0.45, 1.0, smoothstep(0.0, 3.0, ds));

    // gợn nhỏ: WAVES lớp sóng hướng quanh hướng gió, mỗi lớp ngắn hơn, thấp hơn; lớp nào quá nhỏ so với điểm ảnh
    // ở khoảng cách này thì tắt (độ dốc mất đi được dồn vào "lost" để vệt nắng loè rộng ra thay cho gợn)
    vec2 q = p - flow;
    float warp = 0.0;
#ifdef WARP
    warp = noise(q * 0.4 + vec2(uTime * 0.07, 0.0)) * 5.0;
#endif
    vec2 g = vec2(0.0);
    float lost = 0.0;
    float k = 2.6;
    float s = 0.17;
    for (int i = 0; i < WAVES; i++) {
      float fi = float(i);
      float off = sin(fi * 2.4 + 0.7) * 1.1;
      vec2 dir = vec2(uWindDir.x * cos(off) - uWindDir.y * sin(off), uWindDir.x * sin(off) + uWindDir.y * cos(off));
      float fade = clamp(2.0 - k * dist * dist / 1100.0, 0.0, 1.0);
      float ph = dot(dir, q) * k - uTime * sqrt(9.81 * k) * 0.6 + warp * (0.5 + fi * 0.3) + fi * 1.7;
      g += dir * (cos(ph) * s * strength * fade);
      lost += s * strength * (1.0 - fade);
      k *= 1.7;
      s *= 0.8;
    }

    // vòng gợn quanh phao: vài ngấn sóng quanh bán kính r.z, độ dốc r.w
    float ringLight = 0.0;
    for (int i = 0; i < RINGS; i++) {
      vec4 r = uRings[i];
      if (r.w > 0.0) {
        vec2 dv = p - r.xy;
        float d = length(dv) + 0.0001;
        float x = d - r.z;
        float env = exp(-x * x * 14.0);
        float c = cos(x * 22.0);
        g += dv / d * (r.w * env * c);
        ringLight += r.w * env * max(c, 0.0);
      }
    }

    vec3 n = normalize(vec3(-(vGrad.x + g.x), 1.0, -(vGrad.y + g.y)));
    float ndv = clamp(dot(n, v), 0.0, 1.0);
    float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
    vec3 rd = reflect(-v, n);

    // bóng cây bờ xa (và doi đất): vệt nước sẫm sát bờ, rõ nhất ở bờ xa có hàng cây
    float shade = (1.0 - smoothstep(0.4, 4.5, ds)) * mix(0.3, 1.0, smoothstep(-14.0, -24.0, p.y));
    float depthMix = smoothstep(-2.0, -40.0, p.y);
    vec3 body = mix(uShallow, uDeep, depthMix) * (1.0 - shade * 0.3);
    // ổ mồi vừa xả: nước quanh đó đục màu cám, mép loang không đều
    // ổ đáy (uChum): vệt rộng, nhạt; cột sương (uChumCol): vệt hẹp, đậm
    float murk = 0.0;
    if (uChum.w > 0.0) murk = uChum.w * (1.0 - smoothstep(uChum.z * 0.3, uChum.z, length((p - uChum.xy) * vec2(1.0, 1.4))));
    if (uChumCol.w > 0.0) murk = max(murk, uChumCol.w * (1.0 - smoothstep(uChumCol.z * 0.2, uChumCol.z, length((p - uChumCol.xy) * vec2(1.0, 1.4)))));
    if (murk > 0.0) {
#ifdef WARP
      murk *= 0.65 + 0.35 * noise(p * 1.7 + vec2(uTime * 0.04, 0.0));
#endif
      body = mix(body, vec3(0.2, 0.17, 0.08), murk * 0.6);
    }
    // sườn gợn quay về phía người nhìn sáng hơn, sườn khuất tối hơn: gần bờ (nhìn chúc xuống, ít phản chiếu) vẫn thấy gợn
    body *= 1.0 + clamp(dot(-g, normalize(v.xz + vec2(0.0001))) * 2.0, -0.18, 0.18);
    vec3 sky = mix(uSky, uZenith, smoothstep(0.03, 0.6, rd.y));
    sky = mix(sky, body * 0.75, shade * 0.55);
    vec3 col = mix(body, sky, min(fres * 1.1, 0.88));
    // nước đục cũng làm mờ ánh phản chiếu (nhìn xa vẫn thấy vệt ổ)
    col = mix(col, vec3(0.24, 0.21, 0.11) * mix(1.0, 0.5, uNight), murk * 0.3);

    // nắng (đêm: trăng) lấp lánh: mặt gợn như vô số mảnh gương nhỏ, mỗi ô chừng 9 cm một mảnh nghiêng ngẫu nhiên;
    // mảnh nào đúng góc thì loé một chấm nhỏ, mờ vào rồi tắt dần (không nháy), nên dọc đường phản chiếu mặt trời
    // là một dải chấm sáng chứ không phải một đốm tròn. Ở xa ô nhỏ hơn điểm ảnh: thay bằng quầng loè theo độ nhám.
    // Sát chân người câu thì tắt (đốm to ngay sau nút bấm trông như lỗi vẽ); cường độ có trần, không trắng loá.
    float rough = clamp(lost * 4.0, 0.0, 1.0);
    vec2 gc = q * 11.0;
    vec2 gi = floor(gc);
    vec2 gf = fract(gc) - 0.5;
    float gph = uTime * 1.3 + hash(gi + 5.7);
    float seed = floor(gph);
    vec2 jit = vec2(hash(gi + seed * 0.37), hash(gi.yx + 3.1 + seed * 0.37)) - 0.5;
    vec3 nf = normalize(n + vec3(jit.x, 0.0, jit.y) * 0.3);
    float glitMask = exp(-dot(gf, gf) * 36.0) * sin(3.14159 * fract(gph)) * (1.0 - smoothstep(9.0, 18.0, dist));
    float near = smoothstep(1.5, 4.5, dist);
    vec3 h = normalize(uSunDir + v);
    float sun = pow(max(dot(nf, h), 0.0), 700.0) * glitMask * 2.5
      + pow(max(dot(n, h), 0.0), mix(700.0, 140.0, rough)) * rough * 1.2
      + pow(max(dot(n, h), 0.0), 60.0) * 0.04;
    col += uSunCol * min(sun * near, 0.9) * uGlint * (1.0 - uNight);
    vec3 hm = normalize(uMoonDir + v);
    float moon = pow(max(dot(nf, hm), 0.0), 600.0) * glitMask * 1.6
      + pow(max(dot(n, hm), 0.0), mix(600.0, 120.0, rough)) * rough * 1.0
      + pow(max(dot(n, hm), 0.0), 40.0) * 0.03;
    col += vec3(0.75, 0.82, 1.0) * min(moon * near, 0.6) * uNight;

    col += vec3(ringLight * 0.16);

    // viền bọt sáng sát bờ (lăn tăn theo thời gian)
    float foam = 1.0 - smoothstep(0.05, 0.55, ds);
#ifdef WARP
    foam *= 0.55 + 0.45 * noise(p * 2.7 + vec2(uTime * 0.25, -uTime * 0.18));
#endif
    col = mix(col, mix(vec3(0.85, 0.9, 0.88), vec3(0.3, 0.37, 0.4), uNight), foam * 0.45);

    col *= mix(1.0, 0.7, uNight); // đêm: tối đi nhưng còn phân biệt được nước với bờ, phao, cần
    gl_FragColor = vec4(col, 1.0);
  }
`

const MOON_LIGHT_DIR = new THREE.Vector3(-40, 60, -80).normalize()

/**
 * Mặt nước, dựng trong hệ hồ (nằm trong group của hồ, xem LakeWorld). Shader tính trong hệ nhìn (camera, phao, gợn);
 * bảng bờ tra theo hệ hồ qua uViewToLake, dòng sông chảy theo hướng thật của sông dù ngồi bờ nào.
 */
function Water({ theme, hour, quality, palette, weather, seat }: { theme: Theme; hour: number; quality: Quality; palette: SkyPalette; weather: WeatherLook; seat: SeatKind }) {
  const t = useMemo(() => (weather === 'flood' ? { ...THEME[theme], ...FLOOD_WATER } : THEME[theme]), [theme, weather])
  const tier = WATER_TIERS[quality]
  const night = isNight(hour)
  const shore = useMemo(() => shoreTexture(theme), [theme])
  const pose = seatPose(theme, seat)
  const uniforms = useMemo(() => {
    const wind = windOf(theme, weather)
    return {
      uTime: { value: 0 },
      uFlow: { value: theme === 'river' || theme === 'amazon' ? (weather === 'flood' ? 1.8 : 1) : 0 },
      uDeep: { value: new THREE.Color(t.deep) },
      uShallow: { value: new THREE.Color(t.shallow) },
      // mặt nước phản chiếu chân trời (cùng màu sương, scene3d/backdrop.ts) và đỉnh trời khi gợn nghiêng lên
      uSky: { value: new THREE.Color(night ? '#7090a2' : palette.horizon) },
      uZenith: { value: new THREE.Color(night ? '#2a4058' : palette.zenith) },
      uSunDir: { value: new THREE.Vector3(...sunPosition(hour)).normalize() },
      uSunCol: { value: new THREE.Color(palette.sunColour) },
      uMoonDir: { value: MOON_LIGHT_DIR },
      uNight: { value: night ? 1 : 0 },
      // trời âm u: không thấy mặt trời, chỉ còn chút ánh; giảm chuyển động: bớt lấp lánh
      uGlint: { value: (weather === 'sunny' ? 1 : 0.18) * (prefersReducedMotion() ? 0.5 : 1) },
      uWindDir: { value: new THREE.Vector2(...wind.dir) },
      uWind: { value: wind.strength },
      uCalm: { value: wind.calm },
      uDrift: { value: wind.drift },
      uFlowX: { value: wind.flow },
      // sông chảy về +x của hệ hồ: đổi sang hệ nhìn
      uFlowDir: { value: new THREE.Vector2(Math.cos(pose.ry), Math.sin(pose.ry)) },
      uViewToLake: { value: new THREE.Vector4(Math.cos(pose.ry), Math.sin(pose.ry), pose.x, pose.z) },
      uRings: { value: Array.from({ length: tier.rings }, () => new THREE.Vector4()) },
      uShore: { value: shore },
      uChum: { value: CHUM_PATCH },
      uChumCol: { value: CHUM_COL_PATCH },
      uShoreBox: { value: new THREE.Vector4(SHORE_BOX.x0, SHORE_BOX.z0, 1 / (SHORE_BOX.x1 - SHORE_BOX.x0), 1 / (SHORE_BOX.z1 - SHORE_BOX.z0)) },
    }
  }, [t, theme, hour, night, palette, weather, tier, shore, pose])
  const defines = useMemo(() => ({ WAVES: tier.waves, RINGS: tier.rings, ...(tier.warp ? { WARP: 1 } : {}) }), [tier])
  const ringBuf = useMemo(() => new Float32Array(tier.rings * 4), [tier])
  useEffect(() => {
    WATER_RINGS.slots = tier.rings
  }, [tier])
  // bến sông: sông chảy tiếp ra ngoài khu chơi, uốn đi hai phía (cùng shader, ít đỉnh)
  const reach = useMemo(() => reachGeometry(riverReaches(theme)), [theme])
  useEffect(() => () => reach?.dispose(), [reach])
  const slow = useMemo(() => (prefersReducedMotion() ? 0.35 : 1), [])
  useFrame(({ clock }) => {
    // giảm chuyển động: nước vẫn gợn nhưng chậm hẳn
    uniforms.uTime.value = clock.elapsedTime * slow
    ringUniforms(WATER_RINGS.list, clock.elapsedTime, ringBuf)
    uniforms.uRings.value.forEach((r, i) => r.fromArray(ringBuf, i * 4))
  })
  const mat = <shaderMaterial key={quality} vertexShader={waterVert} fragmentShader={waterFrag} uniforms={uniforms} defines={defines} />
  // mưa lũ: cả mặt nước dâng lên (WATER_LEVEL), vẫn thấp hơn mặt bờ
  const rise = weather === 'flood' ? FLOOD_RISE : 0
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, rise, -25]}>
        <planeGeometry args={[160, 70, tier.segs, tier.segs / 2]} />
        {mat}
      </mesh>
      {reach && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, rise, 0]} geometry={reach}>
          <shaderMaterial key={quality} vertexShader={waterVert} fragmentShader={waterFrag} uniforms={uniforms} defines={defines} />
        </mesh>
      )}
    </>
  )
}

// ---------------------------------------------------------------- cảnh vật theo địa điểm

/** Cây dựng bằng khối: chỉ còn dùng khi model không tải được. */
function Tree({ x, y = 0.4, z, h, kind, colour }: { x: number; y?: number; z: number; h: number; kind: 'cone' | 'round' | 'bamboo'; colour: string }) {
  if (kind === 'bamboo') {
    return (
      <group position={[x, y, z]}>
        {[-0.3, 0, 0.35, 0.15].map((dx, i) => (
          <mesh key={i} position={[dx, h / 2, (i % 2) * 0.3]} rotation={[0, 0, dx * 0.15]}>
            <cylinderGeometry args={[0.06, 0.08, h, 5]} />
            <meshStandardMaterial color={i % 2 ? '#7fa04a' : '#6b8f3a'} flatShading />
          </mesh>
        ))}
        <mesh position={[0, h, 0]}>
          <dodecahedronGeometry args={[h * 0.25, 0]} />
          <meshStandardMaterial color="#5f8a3a" flatShading />
        </mesh>
      </group>
    )
  }
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, h * 0.2, 0]}>
        <cylinderGeometry args={[0.12, 0.18, h * 0.4, 5]} />
        <meshStandardMaterial color="#5b4630" flatShading />
      </mesh>
      <mesh position={[0, h * 0.6, 0]}>
        {kind === 'cone' ? <coneGeometry args={[h * 0.28, h * 0.8, 7]} /> : <icosahedronGeometry args={[h * 0.32, 0]} />}
        <meshStandardMaterial color={colour} flatShading />
      </mesh>
    </group>
  )
}

/** Hình khối thay cho một nhóm model không tải được (giống cảnh cũ: cây khối, đĩa sen, cọng lau); đá, cỏ thì bỏ. */
function primitiveFor(id: ModelId, items: Placement[]): ReactNode {
  if (id.startsWith('tree_') || id.startsWith('crops_bamboo')) {
    const kind = id.startsWith('crops_bamboo') ? 'bamboo' : id.startsWith('tree_pine') ? 'cone' : 'round'
    return items.map((p, i) => <Tree key={i} x={p.x} y={p.y} z={p.z} h={p.h} kind={kind} colour={i % 3 ? '#3F6B3A' : '#507d3f'} />)
  }
  if (id === 'lily_large' || id === 'lily_small') {
    return items.map((p, i) => (
      <group key={i} position={[p.x, 0.03, p.z]}>
        <mesh rotation={[-Math.PI / 2, 0, p.ry]}>
          <circleGeometry args={[id === 'lily_large' ? 0.6 : 0.4, 7]} />
          <meshStandardMaterial color="#4f8a46" side={THREE.DoubleSide} flatShading />
        </mesh>
        {id === 'lily_large' && (
          <mesh position={[0.1, 0.18, 0]}>
            <coneGeometry args={[0.12, 0.25, 6]} />
            <meshStandardMaterial color="#e89ab0" flatShading />
          </mesh>
        )}
      </group>
    ))
  }
  if (id === 'plant_flatTall') {
    return items.map((p, i) => (
      <mesh key={i} position={[p.x, p.h / 2, p.z]} rotation={[0.1, 0, (i % 5) * 0.06 - 0.12]}>
        <cylinderGeometry args={[0.01, 0.02, p.h, 3]} />
        <meshStandardMaterial color="#8a9a4a" />
      </mesh>
    ))
  }
  return null
}

/** Màu khối đất theo kiểu mặt đất (scene3d/terrain.ts). */
function surfaceColour(theme: Theme, s: Surface) {
  if (s === 'paved') return '#9a968c' // bờ đắp lát đá của hồ dịch vụ
  if (s === 'rock') return theme === 'quarry' ? '#7c7c74' : '#5f6b58' // bờ đá lẫn cỏ của hồ núi; đá xám trơ của moong
  return THEME[theme].ground
}

/** Một mảnh đất: hình chữ nhật thành khối hộp, đa giác thì đùn lên từ đáy tới mặt đất. */
function LandBlock({ land, colour }: { land: Land; colour: string }) {
  const geo = useMemo(() => {
    const h = land.top - LAND_BOTTOM
    if (land.kind === 'rect') return new THREE.BoxGeometry(land.x1 - land.x0, h, land.z1 - land.z0).translate((land.x0 + land.x1) / 2, h / 2, (land.z0 + land.z1) / 2)
    // hình vẽ trên mặt phẳng (x, -z), đùn theo trục z rồi xoay nằm xuống: (x, y, z) → (x, z, -y)
    const shape = new THREE.Shape(land.pts.map(([x, z]) => new THREE.Vector2(x, -z)))
    return new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2)
  }, [land])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <mesh geometry={geo} position={[0, LAND_BOTTOM, 0]} receiveShadow>
      <meshStandardMaterial color={colour} flatShading />
    </mesh>
  )
}

/** Đất của cảnh (hệ hồ): dựng đúng từ mô tả trong scene3d/terrain.ts (bài kiểm tra cảnh đọc cùng mô tả đó). */
function Ground({ theme }: { theme: Theme }) {
  return (
    <>
      {lakeLand(theme).map((l) => (
        <LandBlock key={l.id} land={l} colour={surfaceColour(theme, l.surface)} />
      ))}
    </>
  )
}

const SEAT_PROPS = playerSeatProps()
function seatPropFallback(id: PropId): ReactNode {
  if (id !== 'box') return null
  return (
    <mesh position={[ICE_BOX.x, NEAR_BANK_Y + ICE_BOX.h / 2, ICE_BOX.z]} castShadow>
      <boxGeometry args={[ICE_BOX.w, ICE_BOX.h, ICE_BOX.d]} />
      <meshStandardMaterial color="#e4e8e2" />
    </mesh>
  )
}

/** Đồ cạnh ghế người chơi (hệ nhìn): thùng xốp đựng đá và xô mồi (model Kenney); tải hỏng thì thùng về khối hộp cũ, xô thì bỏ. */
function PlayerSeatProps({ theme }: { theme: Theme }) {
  return <PropGroups items={SEAT_PROPS} theme={theme} fallback={seatPropFallback} />
}

/** Ô dù mặc định của người chơi (không dùng đồ trang trí "Ô"): xanh ngọc như ô của hàng xóm, viền trắng. */
const UMBRELLA_DEFAULT = { colour: '#2f7a8a', stripe: '#eef3f3' } as const

/**
 * Ô dù cắm cạnh ghế người chơi (hệ nhìn, PLAYER_UMBRELLA trong layout.ts): cán, tán nón mở, viền và chóp màu sọc,
 * nghiêng nhẹ về phía ghế. Dựng bằng khối như ô của hàng xóm; màu theo đồ trang trí "Ô" nếu đang dùng.
 */
function PlayerUmbrella({ theme }: { theme: Theme }) {
  const colour = useGame((s) => lookOf(s.player, s.tryOn).shade?.colour) ?? UMBRELLA_DEFAULT.colour
  const stripe = useGame((s) => lookOf(s.player, s.tryOn).shade?.stripe) ?? UMBRELLA_DEFAULT.stripe
  const u = PLAYER_UMBRELLA
  return (
    <group position={[u.x, NEAR_BANK_Y, u.z]} rotation={[0, 0, -u.tilt]}>
      <mesh position={[0, u.h / 2, 0]}>
        <cylinderGeometry args={[0.022, 0.022, u.h, 5]} />
        <meshStandardMaterial color="#4a4038" />
      </mesh>
      <mesh position={[0, u.h - 0.05, 0]}>
        <coneGeometry args={[u.r, 0.45, 8]} />
        <meshStandardMaterial color={sceneColour(colour, theme)} flatShading />
      </mesh>
      <mesh position={[0, u.h - 0.27, 0]} rotation={[Math.PI / 2, 0, Math.PI / 8]}>
        <torusGeometry args={[u.r * 0.98, 0.03, 4, 8]} />
        <meshStandardMaterial color={sceneColour(stripe, theme)} flatShading />
      </mesh>
      <mesh position={[0, u.h + 0.2, 0]}>
        <sphereGeometry args={[0.05, 6, 4]} />
        <meshStandardMaterial color={sceneColour(stripe, theme)} />
      </mesh>
    </group>
  )
}

/** Vật đặt theo hệ nhìn của một chỗ ngồi, vẽ trong hệ hồ (group đặt đúng chỗ ngồi đó). */
function AtPose({ pose, children }: { pose: Pose; children: ReactNode }) {
  return (
    <group position={[pose.x, 0, pose.z]} rotation={[0, pose.ry, 0]}>
      {children}
    </group>
  )
}

/** Cảnh vật quanh hồ (hệ hồ): đất, cây cỏ đá (scene3d/layout.ts), ô dù, đồ của mọi chỗ ngồi; núi xa, phông xa ở scene3d/backdrop.ts. */
function Scenery({ theme, quality, night }: { theme: Theme; quality: Quality; night: boolean }) {
  const umbrellas = useMemo(() => umbrellasOf(theme), [theme])
  const models = useMemo(() => sceneryModels(theme, quality), [theme, quality])
  return (
    <>
      <Ground theme={theme} />
      <ModelGroups items={models} theme={theme} fallback={primitiveFor} />
      {umbrellas.map((p, i) => (
        <group key={`u${i}`} position={[p.x, FAR_BANK_Y, p.z]}>
          <mesh position={[0, 1, 0]}>
            <cylinderGeometry args={[0.03, 0.03, 2, 4]} />
            <meshStandardMaterial color="#444" />
          </mesh>
          <mesh position={[0, 2, 0]}>
            <coneGeometry args={[1.1, 0.5, 8]} />
            <meshStandardMaterial color={['#2f7a8a', '#C2410C', '#3F6B3A', '#d9a441'][i % 4]} flatShading />
          </mesh>
          <mesh position={[0.6, 1.6, 0]}>
            <sphereGeometry args={[0.12, 8, 6]} />
            <meshStandardMaterial color="#d23a2a" emissive="#ff6a3a" emissiveIntensity={night ? 1.5 : 0} />
          </mesh>
        </group>
      ))}
      {theme === 'river' && (
        <AtPose pose={seatPose(theme, 'open')}>
          <group position={[BRIDGE.x, BRIDGE.y, BRIDGE.z]}>
            {Array.from({ length: BRIDGE.planks }, (_, i) => (
              <mesh key={i} position={[0, 0, -i * BRIDGE.step]}>
                <boxGeometry args={[BRIDGE.w, 0.12, BRIDGE.d]} />
                <meshStandardMaterial color="#7a5b3a" flatShading />
              </mesh>
            ))}
          </group>
        </AtPose>
      )}
    </>
  )
}

// ---------------------------------------------------------------- phao, cần, dây, gợn nước

/** Ngọn cần trong thế giới, RodAndLine ghi mỗi khung hình: phao bay ra từ đây lúc quăng. */
const ROD_TIP = new THREE.Vector3(0.4, 2.4, -0.8)
const tipArr = (): [number, number, number] => [ROD_TIP.x, ROD_TIP.y, ROD_TIP.z]

/**
 * Chỗ đầu dây buộc vào phao (đỉnh phao) lúc này: phao bay theo đường vồng từ ngọn cần tới chỗ rơi ngay sau khi quăng
 * (scene3d/cast.ts), rồi nằm trên mặt nước như floatPose. Phao và dây cùng đọc hàm này nên luôn khớp nhau.
 */
function floatTop(game: GameState, now: number, out: THREE.Vector3) {
  const pose = floatPose(game, now)
  out.set(FLOAT_X, (2 - pose.sink) * SEG + 0.02 + WATER_LEVEL.y, -(game.cast?.distanceM ?? 7))
  let airborne = false
  if (pose.visible && game.cast) {
    const f = castFlight(tipArr(), [out.x, out.y, out.z], now - game.cast.at)
    if (f.airborne) {
      out.set(...f.pos)
      airborne = true
    }
  }
  return { pose, airborne }
}

/** Nấc phao có que phát sáng (đếm từ đỉnh): ban đêm sáng hẳn lên như phao đêm gắn que dạ quang. */
const GLOW_SEGS = 3

function Float({ night }: { night: boolean }) {
  const group = useRef<THREE.Group>(null)
  const ring = useRef<THREE.Mesh>(null)
  const splash = useRef<THREE.Mesh>(null)
  const glow = useRef<THREE.Sprite>(null)
  const last = useRef({ off: 0, ringAt: -10, splashAt: -10, airborne: false })
  const top = useMemo(() => new THREE.Vector3(), [])
  // đồ trang trí "Màu phao": chỉ đổi màu nấc
  const skin = useGame((s) => lookOf(s.player, s.tryOn).floatId)
  const colours = cosmeticOf(skin)?.colours ?? DEFAULT_LOOK.floatColours
  const glowTex = useMemo(() => glowTexture(), [])
  useEffect(() => () => glowTex.dispose(), [glowTex])
  useFrame(({ clock }) => {
    const { game, now } = useGame.getState()
    const g = group.current
    if (!g) return
    const { pose, airborne } = floatTop(game, now, top)
    g.visible = pose.visible
    const d = game.cast?.distanceM ?? 7
    // đỉnh phao ở chỗ buộc dây; thân phao 10 nấc treo bên dưới
    g.position.set(top.x, top.y - 0.02 - 10 * SEG, top.z)
    g.rotation.z = airborne ? 0 : pose.tilt
    const el = clock.elapsedTime
    // phao vừa chạm nước: bắn bọt và nổi gợn
    if (last.current.airborne && !airborne && pose.visible) {
      last.current.splashAt = el
      last.current.ringAt = el
      dropRing(FLOAT_X, -d, el, 1) // vòng gợn trên mặt nước (shader nước)
    }
    last.current.airborne = airborne
    // phao động mạnh (cá rỉa, cá cắn) thì nổi một vòng gợn nước
    if (pose.visible && !airborne && Math.abs(pose.sink - last.current.off) > 0.08 && el - last.current.ringAt > 0.6) {
      last.current.ringAt = el
      dropRing(FLOAT_X, -d, el, 0.55)
    }
    last.current.off = pose.sink
    const r = ring.current
    if (r) {
      const age = el - last.current.ringAt
      r.visible = pose.visible && !airborne && age < 1.2
      r.position.set(FLOAT_X, 0.02 + WATER_LEVEL.y, -d)
      r.scale.setScalar(0.4 + age * 1.8)
      ;(r.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.6 - age * 0.5)
    }
    const sp = splash.current
    if (sp) {
      const age = el - last.current.splashAt
      sp.visible = pose.visible && age < 0.5
      sp.position.set(FLOAT_X, 0.04 + WATER_LEVEL.y, -d)
      sp.scale.setScalar(0.7 + age * 2.4)
      ;(sp.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.85 * (1 - age / 0.5))
    }
    const gl = glow.current
    if (gl) {
      // quầng sáng quanh đỉnh phao ban đêm (đứng yên trên mặt nước, cả lúc bay)
      gl.visible = night && pose.visible
      gl.position.set(top.x, top.y - GLOW_SEGS * SEG * 0.5, top.z)
    }
  })
  return (
    <>
      <group ref={group}>
        {Array.from({ length: 10 }, (_, i) => {
          const lit = night && i < GLOW_SEGS
          return (
            <mesh key={i} position={[0, (9.5 - i) * SEG, 0]}>
              <cylinderGeometry args={[lit ? 0.022 : 0.018, lit ? 0.022 : 0.018, SEG * 0.92, 8]} />
              <meshStandardMaterial color={colours[i % colours.length]} emissive={lit || i < 2 ? colours[i % colours.length] : '#000000'} emissiveIntensity={lit ? 2.2 : 0.25} toneMapped={!lit} />
            </mesh>
          )
        })}
      </group>
      <sprite ref={glow} scale={[0.5, 0.5, 1]} visible={false}>
        <spriteMaterial map={glowTex} color="#fff1b8" transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0.75} />
      </sprite>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.18, 0.22, 24]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.5} />
      </mesh>
      <mesh ref={splash} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <circleGeometry args={[0.3, 16]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.8} depthWrite={false} />
      </mesh>
    </>
  )
}

/** Vệt sáng tròn mờ dần ra mép (quầng phao đêm, đèn lồng). */
function glowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const ctx = c.getContext('2d')
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.35, 'rgba(255,255,255,0.45)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/**
 * Cần tay 3 khúc, gốc ở tay người ngồi câu (xoay quanh gốc, không quanh giữa cần). Dài, nghiêng, cong sẵn theo cần
 * đang vẽ (scene3d/rodLook.ts): cần mua 3 × 1,2 m; cành tre ngắn, cong, có lá, cầm một tay.
 */
/** dòng cần sang một bên: góc xoay quanh gốc (rad) */
const ROD_STEER_TILT = 0.32
/**
 * Khúc ngọn gãy rũ xuống theo dây, chúi về phía hồ (góc tuyệt đối so với phương thẳng đứng) và lệch sang phải:
 * từ chỗ ngồi, rũ thẳng hay lệch trái thì khúc ngọn nằm chồng lên khúc gốc trên màn hình, không ai thấy gãy.
 */
const BROKEN_TIP_HANG = -2.2
const BROKEN_TIP_SWING = -0.6
const LINE_POINTS = 16

/**
 * Ban đêm cần sẫm màu chìm vào nước tối thành một nét đen: đổi sang màu tre khô sáng, tự sáng nhẹ (như ánh đèn lồng
 * hắt lên), để vẫn đọc được dáng cần mà không làm cảnh đêm sáng như ngày.
 */
function RodPiece({ i, night, look }: { i: number; night: boolean; look: RodLook }) {
  const colour = look.twig
    ? night
      ? '#c4bd7a'
      : i === 2
        ? '#7f8c3c'
        : '#6f7434'
    : night
      ? i === 2
        ? '#c9a46a'
        : '#b8925a'
      : i === 2
        ? '#4a3826'
        : '#5b4630'
  const L = look.piece
  return (
    <>
      <mesh position={[0, L / 2, 0]}>
        <cylinderGeometry args={[look.radii[i + 1], look.radii[i], L, 6]} />
        <meshStandardMaterial color={colour} emissive={night ? (look.twig ? '#4a4a22' : '#6a4a22') : '#000000'} emissiveIntensity={night ? 0.6 : 0} />
      </mesh>
      {look.twig && (
        // mắt tre: gờ nhỏ ở giữa khúc (chỗ nối khúc đã là một mắt)
        <mesh position={[0, L * 0.5, 0]}>
          <cylinderGeometry args={[look.radii[i]! * 1.15, look.radii[i]! * 1.15, 0.018, 6]} />
          <meshStandardMaterial color={night ? '#a8a060' : '#5d6129'} emissive={night ? '#4a4a22' : '#000000'} emissiveIntensity={night ? 0.6 : 0} />
        </mesh>
      )}
      {look.twig && i > 0 && <TwigLeaves piece={i as 1 | 2} look={look} night={night} />}
    </>
  )
}

/** Lá tre: thuôn dài, nhọn hai đầu, gốc lá ở (0, 0), chĩa theo +y. */
const LEAF_SHAPE = (() => {
  const sh = new THREE.Shape()
  sh.moveTo(0, 0)
  sh.quadraticCurveTo(0.022, 0.35, 0, 1)
  sh.quadraticCurveTo(-0.022, 0.35, 0, 0)
  return sh
})()

/** Vài chiếc lá trên khúc giữa và khúc ngọn của cành tre (scene3d/rodLook.ts TWIG_LEAVES). */
function TwigLeaves({ piece, look, night }: { piece: 1 | 2; look: RodLook; night: boolean }) {
  return (
    <>
      {TWIG_LEAVES.filter((l) => l.piece === piece).map((l, k) => (
        <group key={k} position={[0, look.piece * l.at, 0]} rotation={[0, l.around, 0]}>
          {/* chĩa ra một bên rồi rủ xuống về phía ngọn */}
          <mesh rotation={[0, 0, -l.tilt]} scale={[l.len * 4.5, l.len, 1]}>
            <shapeGeometry args={[LEAF_SHAPE]} />
            <meshStandardMaterial color={night ? '#8fa860' : '#5f8f2e'} side={THREE.DoubleSide} emissive={night ? '#2c3a18' : '#000000'} emissiveIntensity={night ? 0.6 : 0} />
          </mesh>
        </group>
      ))}
    </>
  )
}

/** dằm tre sáng màu ở vết gãy (cả khúc gốc lẫn khúc ngọn) */
function Splinters() {
  return (
    <>
      {[-0.006, 0.005, 0].map((dx, i) => (
        <mesh key={i} position={[dx, 0.03 + i * 0.01, dx * 0.5]} rotation={[0, 0, dx * 20]}>
          <coneGeometry args={[0.008, 0.07 + i * 0.03, 4]} />
          <meshStandardMaterial color="#e8d3a2" flatShading />
        </mesh>
      ))}
    </>
  )
}

/** Cá đang dính câu: RodAndLine ghi chỗ đầu dây (miệng cá) mỗi khung hình, FightFish3D vẽ bóng cá ở đó. */
const HOOKED = { active: false, mouth: new THREE.Vector3(), fishDir: 0 as -1 | 0 | 1, surging: false, calm: false, caiman: false }
/** Mắc phải cá sấu (fight.hookedCaiman): vẽ khối cá sấu ở đầu dây thay cho bóng cá (scene3d/thieves3d.tsx). */
const HOOKED_CAIMAN: HookedCaimanAt = { active: false, x: 0, z: 0 }
/** Cá sấu đớp mồi cá sống: chỗ phao (đầu dây) lúc phao còn trên nước (scene3d/thieves3d.tsx CaimanTake3D). */
const TAKE_AT: TakeAt = { x: 0, z: -7 }

/** rootRef: gốc cần (để người câu ở góc rộng đặt tay lên cần); chỉ đọc, không đổi cách cần chạy. */
function RodAndLine({ rootRef, night }: { rootRef: RefObject<THREE.Group | null>; night: boolean }) {
  const line = useMemo(() => {
    const geo = new LineGeometry()
    geo.setPositions(new Array(LINE_POINTS * 3).fill(0))
    // dây mặc định vàng huỳnh quang (nổi trên cả trời sáng lẫn nước xanh); đồ trang trí "Màu dây" đổi màu, đổi trong useFrame
    const l = new Line2(geo, new LineMaterial({ color: lookOf(useGame.getState().player, useGame.getState().tryOn).line3d, linewidth: 2, transparent: true, opacity: 0.9 }))
    l.frustumCulled = false // điểm dây đổi mỗi khung hình, khối bao không cập nhật
    return l
  }, [])
  const root = rootRef
  // cành tre hay cần mua (đổi khi lắp cần khác; từ lúc quăng tới hết lượt là cần đã quăng, kể cả khi vừa gãy)
  const look = rodLook(useGame((s) => shownRodId(s.game.phase, s.game.cast?.rodId, s.player.equipped.rod)))
  const piece0 = useRef<THREE.Group>(null)
  const piece1 = useRef<THREE.Group>(null)
  const piece2 = useRef<THREE.Group>(null)
  const tipAnchor = useRef<THREE.Object3D>(null)
  const splinter = useRef<THREE.Group>(null)
  const tipSplinter = useRef<THREE.Group>(null)
  const wake = useRef<THREE.Group>(null)
  const wakeRing = useRef<THREE.Mesh>(null)
  // vị trí ngang của đầu dây và độ nghiêng cần, trượt dần về đích cho mượt
  const lineX = useRef(0)
  const rodTilt = useRef(0)
  const brokenFold = useRef(0)
  /** cần nhấc lên thêm lúc vớt cá (rad), trượt dần */
  const landedLift = useRef(0)
  /** cần ngả ra sau lúc gồng quăng, thả nút thì vụt về trước (trượt nhanh, không giật) */
  const castCharge = useRef(0)
  /** chỗ cá lúc cuối trận: cần gãy thì dây chùng từ khúc ngọn rũ về đó */
  const lastFish = useRef(new THREE.Vector3(0.2, 0, -7))
  const tmp = useMemo(() => ({ start: new THREE.Vector3(), p: new THREE.Vector3() }), [])
  const lineColour = useRef('')
  const lastFightRing = useRef(-10)
  useFrame(({ clock }, delta) => {
    const { game, now, player, tryOn } = useGame.getState()
    const rl = rodLook(shownRodId(game.phase, game.cast?.rodId, player.equipped.rod))
    const colour = lookOf(player, tryOn).line3d
    if (colour !== lineColour.current) {
      lineColour.current = colour
      ;(line.material as LineMaterial).color.set(colour)
    }
    const fighting = (game.phase === 'fighting' || game.phase === 'landable') && !!game.fight
    const broken = game.phase === 'result' && game.result?.kind === 'rod_broke'
    // cá đã lên bờ: nhấc cá khỏi nước, treo dưới ngọn cần (scene3d/fish.ts); lúc này lời báo kết quả cũng đã nói cá gì
    const landed = game.phase === 'result' && game.result?.kind === 'landed' ? game.result.fish : null
    const tension = fighting ? Math.min(1.2, game.fight?.tension ?? 0) : 0
    const k = Math.min(1, delta * 6)

    // ---- cần: nhấc theo độ căng, cong dần về phía cá, xoay quanh gốc khi dòng
    let sideBend = 0
    let end: THREE.Vector3
    if (fighting && game.fight) {
      const f = game.fight
      // cá chạy về phía nào thì đầu dây kéo về phía đó; ghì thẳng thì chỉ đung đưa nhẹ
      const reach = Math.min(1, f.distanceM / 6)
      const goal = f.fishDir * 2.4 * reach + Math.sin(clock.elapsedTime * 1.3) * 0.25 * reach
      lineX.current += (goal - lineX.current) * Math.min(1, delta * 2.5)
      end = tmp.p.set(lineX.current, -0.05, -f.distanceM)
      lastFish.current.copy(end)
      sideBend = -(lineX.current / Math.max(2, f.distanceM)) * tension * 0.4
    } else if (broken || landed) {
      end = tmp.p.copy(lastFish.current)
    } else {
      // phao (đang bay hoặc đã nằm trên mặt nước): cùng chỗ với Float
      end = tmp.p
      floatTop(game, now, end)
      lineX.current = end.x
      if (game.phase === 'waiting' || game.phase === 'sinking') {
        TAKE_AT.x = end.x
        TAKE_AT.z = end.z
      }
    }
    HOOKED.active = fighting
    HOOKED.caiman = fighting && !!game.fight?.hookedCaiman
    HOOKED_CAIMAN.active = HOOKED.caiman
    if (fighting && game.fight) {
      HOOKED_CAIMAN.x = end.x
      HOOKED_CAIMAN.z = end.z
      HOOKED.mouth.copy(end)
      HOOKED.fishDir = game.fight.fishDir
      HOOKED.surging = isSurging(game.fight)
      HOOKED.calm = game.phase === 'landable'
    }
    const r = root.current
    if (r) {
      landedLift.current += ((landed ? 0.06 : 0) - landedLift.current) * k
      const lift = tension * 0.35 + landedLift.current
      const charge = game.phase === 'charging' && game.chargeStartedAt ? Math.min(1, (now - game.chargeStartedAt) / 1200) * 0.6 : 0
      castCharge.current += (charge - castCharge.current) * Math.min(1, delta * (charge > castCharge.current ? 30 : 9))
      r.rotation.x = rl.pitch + lift + castCharge.current
      const side = fighting && game.fight ? game.fight.rodSide : 0
      rodTilt.current += (-side * ROD_STEER_TILT - rodTilt.current) * k
      r.rotation.z = rl.roll + rodTilt.current
      // cá kéo thì ngọn cong xuống và về phía cá; khúc gốc nằm trong tay nên không cong, khúc ngọn cong nhiều nhất
      const curve = broken ? 0 : tension * 0.14
      ;[piece1.current, broken ? null : piece2.current].forEach((pc, i) => {
        if (!pc) return
        pc.rotation.x = rl.bow[i]! - curve * (0.6 + i * 0.6)
        pc.rotation.z = sideBend * (0.6 + i * 0.6)
      })
      // gãy cần: khúc ngọn gập ở chỗ nối, rũ xuống theo dây; vết gãy lộ lõi sáng màu
      const top = piece2.current
      if (top) {
        if (broken) {
          brokenFold.current = Math.min(1, brokenFold.current + delta * 3)
          const above = r.rotation.x + (piece1.current?.rotation.x ?? 0)
          const hang = BROKEN_TIP_HANG - above + Math.sin(clock.elapsedTime * 1.7) * 0.06
          // rơi nhanh dần như bị bẻ gập
          top.rotation.x = hang * brokenFold.current * brokenFold.current
          top.rotation.z = BROKEN_TIP_SWING * brokenFold.current
          // tuột khỏi chỗ gãy một chút: hai khúc không còn liền nhau
          top.position.set(0.035 * brokenFold.current, rl.piece - 0.06 * brokenFold.current, 0)
        } else {
          brokenFold.current = 0
          top.position.set(0, rl.piece, 0)
        }
      }
      if (splinter.current) splinter.current.visible = broken
      if (tipSplinter.current) tipSplinter.current.visible = broken
      // ngọn cần cho phao bay ra lúc quăng (Float đọc ở khung hình sau)
      if (tipAnchor.current) {
        r.updateMatrixWorld(true)
        tipAnchor.current.getWorldPosition(ROD_TIP)
      }
    }

    // ---- cá vớt lên: miệng cá theo đường nhấc từ chỗ cá cuối trận lên dưới ngọn cần; đầu dây ở miệng cá
    LIFT.active = !!landed
    if (landed && tipAnchor.current) {
      root.current?.updateMatrixWorld(true)
      tipAnchor.current.getWorldPosition(tmp.start)
      const f = lastFish.current
      const pose = liftedFish([f.x, Math.max(0, f.y), f.z], [tmp.start.x, tmp.start.y, tmp.start.z], Math.max(0, now - landed.caughtAt))
      LIFT.mouth.set(...pose.mouth)
      LIFT.swing = pose.swing
      LIFT.flop = pose.flop
      end = tmp.p.copy(LIFT.mouth)
    }

    // ---- dây: từ đúng ngọn cần tới phao hoặc chỗ cá, võng khi chùng; gãy cần thì chùng hẳn từ khúc ngọn rũ
    line.visible = game.phase !== 'ready' && game.phase !== 'charging' && (broken || !(game.phase === 'result' && game.result?.kind !== 'landed'))
    if (line.visible && tipAnchor.current) {
      root.current?.updateMatrixWorld(true)
      tipAnchor.current.getWorldPosition(tmp.start)
      const flying = game.phase === 'sinking' && !!game.cast && now - game.cast.at < CAST_FLIGHT_MS
      const sag = broken ? 0.9 : landed ? 0.02 : fighting ? 0.4 * Math.max(0, 1 - tension) : flying ? 0.05 : 0.25
      const arr = (line.geometry.attributes.instanceStart as THREE.InterleavedBufferAttribute).data.array as Float32Array
      for (let i = 0; i < LINE_POINTS; i++) {
        const u = i / (LINE_POINTS - 1)
        const x = tmp.start.x + (end.x - tmp.start.x) * u
        const y = tmp.start.y + (end.y - tmp.start.y) * u - sag * 4 * u * (1 - u)
        const z = tmp.start.z + (end.z - tmp.start.z) * u
        // LineGeometry lưu theo từng đoạn: [điểm đầu, điểm cuối] nối tiếp
        if (i < LINE_POINTS - 1) arr.set([x, y, z], i * 6)
        if (i > 0) arr.set([x, y, z], (i - 1) * 6 + 3)
      }
      ;(line.geometry.attributes.instanceStart as THREE.InterleavedBufferAttribute).data.needsUpdate = true
    }

    // ---- chỗ cá vùng vẫy: vệt bọt và vòng gợn chạy theo đầu dây
    const w = wake.current
    if (w) {
      w.visible = fighting
      if (fighting) {
        w.position.set(end.x, 0.09, end.z)
        // cá quẫy: thả vòng gợn lên mặt nước theo nhịp (vùng chạy thì dồn dập hơn)
        const fr = fightRing(HOOKED.surging && !HOOKED.calm)
        if (clock.elapsedTime - lastFightRing.current > fr.every) {
          lastFightRing.current = clock.elapsedTime
          dropRing(end.x, end.z, clock.elapsedTime, fr.strength)
        }
        const t = (clock.elapsedTime * 1.4) % 1
        if (wakeRing.current) {
          wakeRing.current.scale.setScalar(0.4 + t * 1.4)
          ;(wakeRing.current.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - t)
        }
      }
    }
  })
  return (
    <>
      <primitive object={line} />
      {/* userData.grip: quãng tay phải nắm trên cần (people3d.tsx PlayerRig) */}
      <group ref={root} position={look.butt} rotation={[look.pitch, 0, look.roll]} userData={{ grip: look.grip }}>
        <group ref={piece0}>
          <RodPiece i={0} night={night} look={look} />
          <group ref={piece1} position={[0, look.piece, 0]}>
            <RodPiece i={1} night={night} look={look} />
            <group ref={splinter} position={[0, look.piece, 0]} visible={false}>
              <Splinters />
            </group>
            <group ref={piece2} position={[0, look.piece, 0]}>
              <RodPiece i={2} night={night} look={look} />
              <group ref={tipSplinter} rotation={[Math.PI, 0, 0]} visible={false}>
                <Splinters />
              </group>
              <object3D ref={tipAnchor} position={[0, look.piece, 0]} />
            </group>
          </group>
        </group>
      </group>
      <group ref={wake} visible={false}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.3, 16]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.4} depthWrite={false} />
        </mesh>
        <mesh ref={wakeRing} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.38, 0.46, 28]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.6} />
        </mesh>
      </group>
    </>
  )
}

/** Bóng cá trên nền trong suốt, mõm ở mép dưới ảnh (đặt nằm trên mặt nước thì mõm quay về +z), viền mờ. */
function fishShadowTexture() {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 160
  const ctx = c.getContext('2d')
  if (ctx) {
    ctx.filter = 'blur(5px)' // trình duyệt không hỗ trợ thì viền sắc, vẫn dùng được
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.ellipse(32, 98, 17, 50, 0, 0, Math.PI * 2) // thân
    ctx.fill()
    ctx.beginPath() // đuôi chẻ ở mép trên
    ctx.moveTo(32, 54)
    ctx.lineTo(12, 14)
    ctx.lineTo(32, 30)
    ctx.lineTo(52, 14)
    ctx.closePath()
    ctx.fill()
  }
  return new THREE.CanvasTexture(c)
}

/**
 * Cá đang kéo: một bóng cá mờ ngay dưới mặt nước ở cuối dây, đầu quay theo hướng cá chạy, quẫy đuôi, kèm vệt bọt
 * sau đuôi (dài hơn lúc cá vùng chạy). Mọi loài cùng một bóng, cùng một cỡ (scene3d/cast.ts): không lộ loài, cân nặng.
 * Ban ngày bóng sẫm trên nước sáng; ban đêm nước tối nên bóng là ánh lưng cá bạc mờ dưới trăng.
 */
function FightFish3D({ night }: { night: boolean }) {
  const group = useRef<THREE.Group>(null)
  const body = useRef<THREE.Mesh>(null)
  const fin = useRef<THREE.Mesh>(null)
  const finRise = useRef(0)
  const foam = useRef<(THREE.Mesh | null)[]>([])
  const heading = useRef(0)
  const tex = useMemo(() => fishShadowTexture(), [])
  useEffect(() => () => tex.dispose(), [tex])
  useFrame(({ clock }, delta) => {
    const g = group.current
    if (!g) return
    g.visible = HOOKED.active
    if (!HOOKED.active) return
    // quay đầu từ từ (cá không xoay ngoắt một khung hình)
    const goal = fightHeading(HOOKED.fishDir, HOOKED.surging)
    let diff = goal - heading.current
    diff = Math.atan2(Math.sin(diff), Math.cos(diff))
    heading.current += diff * Math.min(1, delta * 3)
    const surging = HOOKED.surging && !HOOKED.calm
    const f = fightFish([HOOKED.mouth.x, 0, HOOKED.mouth.z], heading.current, surging, clock.elapsedTime)
    const b = body.current
    if (b) {
      // mắc phải cá sấu: thấy cả con cá sấu (HookedCaiman3D), không vẽ bóng cá; vệt bọt vẫn còn
      b.visible = !HOOKED.caiman
      b.position.set(f.body[0], 0.085, f.body[2])
      // quay quanh trục đứng theo hướng đầu (kèm quẫy), rồi nằm xuống mặt nước
      YAW.y = heading.current + (HOOKED.calm ? f.wiggle * 0.3 : f.wiggle)
      b.quaternion.setFromEuler(YAW).multiply(FLAT)
    }
    // vây lưng rẽ nước: nhìn từ bờ (góc thấp) bóng dưới nước bị dẹt thành một vệt, vây đứng thì vẫn thấy rõ.
    // Vùng chạy thì cá lên sát mặt nước, vây nhô cao; bị dắt thì chỉ chớm khỏi mặt nước; đuối hẳn thì nổi hẳn.
    const fm = fin.current
    if (fm) {
      fm.visible = !HOOKED.caiman
      const goal = HOOKED.calm ? 1 : surging ? 1 : 0.55
      finRise.current += (goal - finRise.current) * Math.min(1, delta * 4)
      fm.position.set(f.body[0], -0.04 + finRise.current * 0.08 + Math.sin(clock.elapsedTime * 5) * 0.012, f.body[2])
      // mũi vây (+x của hình) theo hướng đầu cá
      fm.rotation.set(0, heading.current - Math.PI / 2, 0)
      fm.scale.setScalar(0.6 + finRise.current * 0.4)
    }
    foam.current.forEach((m, i) => {
      if (!m) return
      const p = f.foam[i]
      m.visible = !!p
      if (!p) return
      m.position.set(p.pos[0], 0.1, p.pos[2])
      m.scale.setScalar(p.scale)
      ;(m.material as THREE.MeshBasicMaterial).opacity = p.opacity
    })
  })
  return (
    <group ref={group} visible={false}>
      {/* vẽ sau vệt bọt ở đầu dây (RodAndLine) để bọt trắng không che mất bóng */}
      <mesh ref={body} renderOrder={3}>
        <planeGeometry args={[FIGHT_FISH_M * 0.42, FIGHT_FISH_M]} />
        <meshBasicMaterial map={tex} color={night ? '#b8cdd4' : '#0b2328'} transparent opacity={night ? 0.45 : 0.72} depthWrite={false} />
      </mesh>
      <mesh ref={fin}>
        <shapeGeometry args={[FIN_SHAPE]} />
        <meshBasicMaterial color={night ? '#8fa2ab' : '#1d2b2e'} side={THREE.DoubleSide} />
      </mesh>
      {Array.from({ length: 5 }, (_, i) => (
        <mesh
          key={i}
          ref={(m) => {
            foam.current[i] = m
          }}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={2}
        >
          <circleGeometry args={[1, 10]} />
          <meshBasicMaterial color="#f4f8f6" transparent opacity={0.5} depthWrite={false} />
        </mesh>
      ))}
    </group>
  )
}
const FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0))
const YAW = new THREE.Euler()
/** Vây lưng chung cho mọi loài (tam giác ngả về phía đuôi), gốc vây ở y = 0, mũi trước ở x = +0.12. */
const FIN_SHAPE = new THREE.Shape([new THREE.Vector2(0.12, 0), new THREE.Vector2(-0.02, 0.14), new THREE.Vector2(-0.14, 0)])

// ---------------------------------------------------------------- sinh vật ghé qua

type Look = { size: [number, number, number]; colour: string; wings?: [number, number]; wingColour?: string }
const LOOKS: Record<Exclude<Creature['visual'], 'firefly'>, Look> = {
  butterfly: { size: [0.02, 0.02, 0.08], colour: '#333333', wings: [0.12, 0.1], wingColour: '#F2C94C' },
  dragonfly: { size: [0.02, 0.02, 0.18], colour: '#c2410c', wings: [0.16, 0.04], wingColour: '#dfe9ee' },
  bird: { size: [0.15, 0.15, 0.5], colour: '#f4f4f4', wings: [0.6, 0.2], wingColour: '#ffffff' },
  kingfisher: { size: [0.08, 0.08, 0.2], colour: '#1f7fb5', wings: [0.18, 0.08], wingColour: '#2a9fd6' },
  duck: { size: [0.25, 0.2, 0.45], colour: '#6b5a3a' },
  buffalo: { size: [1.0, 0.9, 2.0], colour: '#3a3a3a' },
  deer: { size: [0.5, 0.7, 1.2], colour: '#8a5a32' },
  monkey: { size: [0.3, 0.55, 0.3], colour: '#8a6a44' }, // khỉ ngồi (MonkeyBody), vẽ to MONKEY_SCALE lần: ở bờ xa, cách ~30 m
  frog: { size: [0.12, 0.08, 0.15], colour: '#74b043' },
}

/** Cánh bướm (bên trái, gốc cánh ở thân): cánh trước nhọn chĩa về phía đầu, cánh sau tròn; mặt phẳng x–y, quay nằm ngang khi vẽ. */
const WING_PTS: [number, number][] = [
  [0, -0.01],
  [0.06, -0.07],
  [0.12, -0.06],
  [0.11, 0],
  [0.06, 0.02],
  [0.09, 0.06],
  [0.05, 0.08],
  [0, 0.04],
]
const BUTTERFLY_WING = {
  [1]: new THREE.Shape(WING_PTS.map(([x, y]) => new THREE.Vector2(x, y))),
  [-1]: new THREE.Shape(WING_PTS.map(([x, y]) => new THREE.Vector2(-x, y))),
}

/** Tốc độ vỗ cánh (rad/giây) của từng con bay: chuồn chuồn rung nhanh nhất, cò vỗ chậm. */
const FLAP_SPEED: Partial<Record<Creature['visual'], number>> = { butterfly: 16, dragonfly: 40, kingfisher: 24, bird: 5 }

/**
 * Mỗi kiểu sinh vật một quỹ đạo theo tiến độ lượt ghé (0..1), ở scene3d/visitors.ts: con bay lượn quanh cần, phao,
 * chỗ nước nông trước mặt; thú ra mép bờ xa trước mặt; ếch ra lá sen. Lúc đứng lại đều nằm trong khung hình góc ngồi
 * câu (visitors.test.ts). Con nhỏ vẽ to hơn thật một chút (FLYER_SCALE) để nhìn thấy được.
 */
function Visitor({ creature, startedAt, untilMs }: { creature: Creature; startedAt: number; untilMs: number }) {
  const g = useRef<THREE.Group>(null)
  /** trâu, nai bằng model: đang đi hay đứng ăn (AnimalModel đọc để đổi hoạt hình) */
  const action = useRef<AnimalAction>('Walk')
  const usingModel = useRef(false)
  const wingL = useRef<THREE.Group>(null)
  const wingR = useRef<THREE.Group>(null)
  const neck = useRef<THREE.Group>(null)
  const legs = useRef<THREE.Group>(null)
  /** vòng gợn quanh chân cò đang lội */
  const ring = useRef<THREE.Mesh>(null)
  const v = creature.visual
  useFrame(({ clock }) => {
    const p = Math.min(1, (Date.now() - startedAt) / untilMs)
    const el = clock.elapsedTime
    const grp = g.current
    if (!grp) return
    const { game, cfg } = useGame.getState()
    const floatZ = game.cast ? -game.cast.distanceM : seatLook(cfg.location.castDistanceM)[2]
    if (isFlyer(v)) {
      const pose = flyerPose(v, p, el, floatZ)
      grp.position.set(pose.x, pose.y, pose.z)
      grp.rotation.set(pose.pitch, pose.ry, 0, 'YXZ')
      const flap = pose.flap * Math.sin(el * (FLAP_SPEED[v] ?? 18)) * 0.9
      for (const [w, sign] of [
        [wingL.current, 1],
        [wingR.current, -1],
      ] as const) {
        if (!w) continue
        w.rotation.z = sign * flap
        w.scale.x = pose.flap > 0 ? 1 : 0.35 // đứng thì cánh xếp sát thân
      }
      if (neck.current) neck.current.rotation.x = pose.dip * 1.2 // cò cúi mổ
      if (legs.current) legs.current.rotation.x = pose.flap > 0 ? 1.3 : 0 // bay thì chân duỗi ra sau
      if (ring.current) {
        ring.current.visible = pose.flap === 0
        ring.current.position.set(pose.x, WATER_Y + 0.01, pose.z)
        ring.current.scale.setScalar(1 + (el % 2) * 0.4)
      }
      return
    }
    if (v === 'firefly') {
      grp.children.forEach((c, i) => {
        const f = fireflyAt(i, el)
        c.position.set(f.x, f.y, f.z)
        ;((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = f.glow
      })
      return
    }
    // thú có chân, vịt, ếch: đường đi ở scene3d/visitors.ts (bài kiểm tra cảnh lấy mẫu đúng đường này); trâu, nai,
    // khỉ neo vào mép bờ thật bên kia trước mặt chỗ đang ngồi (terrain.ts visitorAnchor)
    const st = useGame.getState()
    const seatKind = st.session ? seatOf(locationOf(st.session.locationId), st.player.seats[st.session.locationId]).kind : 'open'
    const pose = visitorPose(v, p, visitorAnchor(cfg.location.theme, seatKind))
    if (isAnimal(v) && usingModel.current) {
      // model có chân: đầu model hướng +z, quay theo hướng đi
      grp.position.set(pose.x, pose.y, pose.z)
      grp.rotation.set(0, pose.ry, 0)
      action.current = pose.action
    } else {
      // hình khối: tâm khối ở nửa chiều cao trên chỗ chân chạm (vịt nổi sẵn trên mặt nước)
      if (v === 'monkey') {
        // khỉ: gốc hình ở chỗ chân chạm; chạy thì chúi người ra trước, nhảy lóc cóc; ngồi thì thẳng lưng, ngó quanh
        const running = pose.action === 'Walk'
        grp.position.set(pose.x, pose.y + (running ? Math.abs(Math.sin(el * 9)) * 0.12 : 0), pose.z)
        grp.rotation.set(running ? 0.55 : 0, p > 0.8 ? Math.PI : 0, 0, 'YXZ') // chạy vào thì quay lưng lại
        if (neck.current) neck.current.rotation.y = running ? 0 : Math.sin(el * 0.8) * 0.7
        return
      }
      const lift = v === 'duck' ? 0 : (LOOKS[v].size[1] / 2) * (v === 'frog' ? FLYER_SCALE.frog : 1)
      grp.position.set(pose.x, pose.y + lift, pose.z)
      grp.rotation.set(v !== 'duck' && v !== 'frog' && pose.action === 'Eating' ? 0.25 : 0, v === 'frog' ? pose.ry : 0, 0) // cúi xuống uống nước
    }
  })
  if (v === 'firefly') {
    return (
      <group ref={g}>
        {Array.from({ length: 24 }, (_, i) => (
          <mesh key={i}>
            <sphereGeometry args={[0.05, 6, 4]} />
            <meshBasicMaterial color="#e8ff7a" transparent opacity={0.8} />
          </mesh>
        ))}
      </group>
    )
  }
  const b = LOOKS[v]
  const scale = isFlyer(v) || v === 'frog' ? FLYER_SCALE[v] : 1
  const wing = (ref: typeof wingL, side: 1 | -1) =>
    b.wings && (
      // cánh nằm ngang hai bên thân, xoay quanh trục thân (z) để vỗ
      <group ref={ref}>
        <mesh position={v === 'butterfly' ? [0, 0, 0] : [(side * b.wings[0]) / 2, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          {v === 'butterfly' ? <shapeGeometry args={[BUTTERFLY_WING[side]]} /> : <planeGeometry args={b.wings} />}
          <meshStandardMaterial color={b.wingColour} side={THREE.DoubleSide} transparent opacity={v === 'dragonfly' ? 0.6 : 0.9} />
        </mesh>
      </group>
    )
  const body = v === 'monkey' ? (
    <MonkeyBody head={neck} colour={b.colour} />
  ) : (
    <group scale={scale}>
      <mesh>
        <boxGeometry args={b.size} />
        <meshStandardMaterial color={b.colour} flatShading />
      </mesh>
      {(v === 'buffalo' || v === 'deer') && (
        <mesh position={[0, b.size[1] * 0.3, -b.size[2] * 0.6]}>
          <boxGeometry args={[b.size[0] * 0.6, b.size[1] * 0.6, b.size[2] * 0.35]} />
          <meshStandardMaterial color={b.colour} flatShading />
        </mesh>
      )}
      {v === 'bird' && (
        <>
          {/* cò: cổ dài, mỏ vàng (đầu hướng +z), chân đen dài lội nước */}
          <group ref={neck} position={[0, 0.05, 0.2]}>
            <mesh position={[0, 0.14, 0.03]} rotation={[0.25, 0, 0]}>
              <boxGeometry args={[0.05, 0.3, 0.05]} />
              <meshStandardMaterial color="#f4f4f4" flatShading />
            </mesh>
            <mesh position={[0, 0.29, 0.08]}>
              <boxGeometry args={[0.07, 0.07, 0.11]} />
              <meshStandardMaterial color="#f4f4f4" flatShading />
            </mesh>
            <mesh position={[0, 0.28, 0.2]}>
              <boxGeometry args={[0.025, 0.025, 0.15]} />
              <meshStandardMaterial color="#d9a42b" flatShading />
            </mesh>
          </group>
          <group ref={legs} position={[0, -0.07, -0.02]}>
            {[-0.04, 0.04].map((x) => (
              <mesh key={x} position={[x, -0.27, 0]}>
                <boxGeometry args={[0.018, 0.55, 0.018]} />
                <meshStandardMaterial color="#2c2a24" />
              </mesh>
            ))}
          </group>
        </>
      )}
      {v === 'kingfisher' && (
        <>
          <mesh position={[0, 0.03, 0.12]}>
            <boxGeometry args={[0.07, 0.07, 0.07]} />
            <meshStandardMaterial color="#1f7fb5" flatShading />
          </mesh>
          <mesh position={[0, 0.02, 0.2]}>
            <boxGeometry args={[0.02, 0.02, 0.09]} />
            <meshStandardMaterial color="#1a1a1a" />
          </mesh>
          <mesh position={[0, -0.03, 0.02]}>
            <boxGeometry args={[0.07, 0.03, 0.14]} />
            <meshStandardMaterial color="#e8823a" flatShading />
          </mesh>
        </>
      )}
      {wing(wingL, 1)}
      {wing(wingR, -1)}
    </group>
  )
  if (isAnimal(v)) {
    // model trâu/nai; tải hỏng thì về khối hộp cũ
    return (
      <group ref={g}>
        <ModelBoundary fallback={body}>
          <Suspense fallback={null}>
            <AnimalModel kind={v} action={action} usingModelRef={usingModel} fallback={body} />
          </Suspense>
        </ModelBoundary>
      </group>
    )
  }
  return (
    <>
      <group ref={g}>{body}</group>
      {v === 'bird' && (
        <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={2}>
          <ringGeometry args={[0.1, 0.13, 20]} />
          <meshBasicMaterial color="#eef3e6" transparent opacity={0.5} depthWrite={false} />
        </mesh>
      )}
      {v === 'frog' && (
        // lá sen ếch ra ngồi (khuyết một góc như lá sen súng)
        <mesh position={FROG_PAD} rotation={[-Math.PI / 2, 0, 0.6]}>
          <circleGeometry args={[0.32, 16, 0.35, Math.PI * 2 - 0.5]} />
          <meshStandardMaterial color="#2f6a33" side={THREE.DoubleSide} />
        </mesh>
      )}
    </>
  )
}

/**
 * Khỉ bằng hình khối (chưa có model khỉ): ngồi xổm, lưng hơi khom, mặt hồng nhạt nhìn về phía người câu (+z), hai tay
 * chống trước, đuôi dài cong lên sau lưng. Gốc ở chỗ chân chạm; cỡ khỉ thật (~0,55 m lúc ngồi) nhân MONKEY_SCALE.
 */
function MonkeyBody({ head, colour }: { head: RefObject<THREE.Group | null>; colour: string }) {
  const fur = <meshStandardMaterial color={colour} flatShading />
  const pale = <meshStandardMaterial color="#c9a27a" flatShading />
  const box = (size: [number, number, number], pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], mat = fur) => (
    <mesh position={pos} rotation={rot}>
      <boxGeometry args={size} />
      {mat}
    </mesh>
  )
  return (
    <group scale={MONKEY_SCALE}>
      {box([0.26, 0.28, 0.2], [0, 0.24, -0.02], [-0.18, 0, 0])}
      {box([0.16, 0.12, 0.05], [0, 0.22, 0.09], [-0.18, 0, 0], pale)}
      {/* hai đùi gập trước bụng, hai tay chống xuống giữa hai gối */}
      {box([0.09, 0.1, 0.2], [-0.085, 0.06, 0.05])}
      {box([0.09, 0.1, 0.2], [0.085, 0.06, 0.05])}
      {box([0.055, 0.22, 0.055], [-0.1, 0.13, 0.12], [0.25, 0, 0.12])}
      {box([0.055, 0.22, 0.055], [0.1, 0.13, 0.12], [0.25, 0, -0.12])}
      {/* đuôi: ba khúc từ mông vòng ra sau rồi cong lên */}
      {box([0.045, 0.045, 0.16], [0, 0.08, -0.17], [0.3, 0, 0])}
      {box([0.04, 0.16, 0.04], [0, 0.17, -0.26], [-0.25, 0, 0])}
      {box([0.035, 0.035, 0.1], [0, 0.26, -0.23], [-0.6, 0, 0])}
      <group ref={head} position={[0, 0.43, 0.01]}>
        {box([0.17, 0.15, 0.15], [0, 0, 0])}
        {box([0.11, 0.09, 0.03], [0, -0.01, 0.08], [0, 0, 0], pale)}
        {box([0.04, 0.05, 0.03], [-0.1, 0.01, 0], [0, 0, 0], pale)}
        {box([0.04, 0.05, 0.03], [0.1, 0.01, 0], [0, 0, 0], pale)}
        {/* mắt */}
        {box([0.022, 0.016, 0.01], [-0.03, 0.01, 0.096], [0, 0, 0], <meshStandardMaterial color="#2a1c12" />)}
        {box([0.022, 0.016, 0.01], [0.03, 0.01, 0.096], [0, 0, 0], <meshStandardMaterial color="#2a1c12" />)}
      </group>
    </group>
  )
}

// ---------------------------------------------------------------- chỗ ngồi, hàng xóm, món ở quán

/**
 * Nét riêng của mọi chỗ ngồi quanh hồ (hệ hồ): tán cây che, bãi lau, cống, cọc tre; ngồi chỗ này vẫn thấy nét của
 * chỗ khác bên kia hồ. Cây và lau là model (theo địa điểm: cây sanh, bụi tre, thông); cống và cọc tre dựng bằng khối,
 * mỗi chỗ trong hệ nhìn của chính nó (AtPose).
 */
function SeatProps({ theme }: { theme: Theme }) {
  const items = useMemo(() => allSeatModels(theme), [theme])
  const kinds = seatKindsOf(theme)
  const prims = (built: boolean) =>
    kinds
      .filter((k) => (k === 'shade' || k === 'reeds') === built)
      .map((k) => (
        <AtPose key={k} pose={seatPose(theme, k)}>
          <SeatPropsPrimitive kind={k} theme={theme} />
        </AtPose>
      ))
  return (
    <>
      {prims(false)}
      <ModelSet items={items} theme={theme} fallback={<>{prims(true)}</>} />
    </>
  )
}

/** Chỗ ngồi dựng bằng khối: cống, cọc tre luôn dùng; tán cây và lau chỉ khi model không tải được. */
function SeatPropsPrimitive({ kind, theme }: { kind: Seat['kind']; theme: Theme }) {
  if (kind === 'shade') {
    return (
      <group>
        <mesh position={[-2.6, 1.6, -0.4]}>
          <cylinderGeometry args={[0.16, 0.24, 3.4, 6]} />
          <meshStandardMaterial color="#5b4630" flatShading />
        </mesh>
        {[
          [-2.2, 3.4, -1.2, 1.7],
          [-0.8, 3.7, -2.4, 1.4],
          [-3.2, 3.1, -2.6, 1.3],
        ].map(([x, y, z, r], i) => (
          <mesh key={i} position={[x!, y!, z!]}>
            <icosahedronGeometry args={[r!, 0]} />
            <meshStandardMaterial color={i % 2 ? '#4f7d43' : '#3f6b3a'} flatShading />
          </mesh>
        ))}
      </group>
    )
  }
  if (kind === 'reeds') {
    const rng = createRng(77)
    const stalks = Array.from({ length: 36 }, () => {
      const left = rng() < 0.5
      return { x: left ? -3.5 + rng() * 3 : 1.6 + rng() * 2.6, z: -1.2 - rng() * 2.6, h: 0.7 + rng() * 0.8, lean: (rng() - 0.5) * 0.3 }
    })
    return (
      <group>
        {stalks.map((s, i) => (
          <group key={i} position={[s.x, 0, s.z]} rotation={[0, 0, s.lean]}>
            <mesh position={[0, s.h / 2, 0]}>
              <cylinderGeometry args={[0.012, 0.02, s.h, 4]} />
              <meshStandardMaterial color="#8a9a4a" />
            </mesh>
            <mesh position={[0, s.h, 0]}>
              <capsuleGeometry args={[0.03, 0.12, 2, 4]} />
              <meshStandardMaterial color="#7a5a2e" />
            </mesh>
          </group>
        ))}
      </group>
    )
  }
  if (kind === 'inlet') {
    return (
      <group position={[CULVERT.x, CULVERT.y, CULVERT.z]}>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[CULVERT.r, CULVERT.r, CULVERT.len, 10, 1, true]} />
          {/* Sông Amazon: lạch rừng chảy ra qua một thân cây rỗng nằm ngang thay cho ống cống bê tông */}
          <meshStandardMaterial color={theme === 'amazon' ? '#5a4630' : '#8f949a'} side={THREE.DoubleSide} flatShading />
        </mesh>
        <mesh position={[CULVERT.foamX, WATER_Y + 0.05 - CULVERT.y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[CULVERT.foamR, 16]} />
          <meshBasicMaterial color="#eef5ec" transparent opacity={0.55} />
        </mesh>
      </group>
    )
  }
  if (kind === 'deep') {
    return (
      <group>
        {STAKES.map(([x, z], i) => (
          <mesh key={i} position={[x, STAKE_Y, z]} rotation={[0.05 * i, 0, 0.08 * (i - 1)]}>
            <cylinderGeometry args={[0.05, 0.06, STAKE_H, 5]} />
            <meshStandardMaterial color="#7a6a3a" flatShading />
          </mesh>
        ))}
      </group>
    )
  }
  return null
}

/** Hàng xóm dựng bằng khối (như trước khi có model người): chỉ còn dùng khi model không tải được, chỉ vẽ lúc đang ngồi. */
function ProceduralNpc({ npc, at, ry, theme }: { npc: Npc; at: readonly [number, number] | readonly [number, number, number]; ry: number; theme: Theme }) {
  return (
    <group position={[at[0], lakeSurfaceAt(theme, at[0], at[1]), at[1]]} rotation={[0, ry, 0]} scale={1.6}>
      <mesh position={[0, 0.25, 0]}>
        <boxGeometry args={[0.4, 0.5, 0.4]} />
        <meshStandardMaterial color="#3b2f22" flatShading />
      </mesh>
      <mesh position={[0, 0.8, 0]}>
        <boxGeometry args={[0.38, 0.6, 0.28]} />
        <meshStandardMaterial color={npc.shirt} flatShading />
      </mesh>
      <mesh position={[0, 1.22, 0]}>
        <sphereGeometry args={[0.14, 8, 6]} />
        <meshStandardMaterial color="#d9a77c" flatShading />
      </mesh>
      <mesh position={[0, 1.38, 0]}>
        <coneGeometry args={[0.32, 0.18, 10]} />
        <meshStandardMaterial color={npc.hat} flatShading />
      </mesh>
      {/* cần chĩa ra mặt nước (về phía người chơi) */}
      <mesh position={[0, 1.2, 1.1]} rotation={[Math.PI / 2.6, 0, 0]}>
        <cylinderGeometry args={[0.012, 0.025, 2.6, 4]} />
        <meshStandardMaterial color="#5b4630" />
      </mesh>
    </group>
  )
}

/**
 * Hàng xóm ở bờ xa (model người của Quaternius, scene3d/people3d.tsx): ngồi câu ở chỗ của mình, hết ca thì đứng dậy
 * đi sang chỗ khác, ra quán hoặc về (đi khuất khỏi khung hình), lên cá thì đứng dậy mừng. Ai ngồi đâu và lúc nào lên
 * cá đều tính từ neighbours.ts (tất định theo giờ), nên khớp với bản đồ hồ và lời khoe cá ở quán.
 */
function Neighbours3D({ theme, quality }: { theme: Theme; quality: Quality }) {
  const session = useGame((s) => s.session)
  const mySeat = useGame((s) => (s.session ? s.player.seats[s.session.locationId] : undefined))
  const cfg = useGame((s) => s.cfg)
  const t5 = useGame((s) => Math.floor(s.now / 5000) * 5000)
  const people = useMemo(() => {
    if (!session) return []
    const base = locationOf(session.locationId)
    const seats = base.seats ?? []
    const clock = worldClock(cfg)
    // lên cá trong khoảng đang vẽ (5 s tới) và vừa xong (còn đang mừng)
    const catches = npcCatchesBetween(base, t5 - VICTORY_MS, t5 + 6000, clock)
    // ra quán: ngồi ghế khách còn trống của quán trong cảnh (scene3d/stall.ts); quán hết ghế thì đi khuất về phía quán
    const theme = base.theme
    const stallSeats = stallFor(theme)?.seats ?? []
    let atStall = 0
    return npcPlaces(base, t5, seatOf(base, mySeat).id, clock).map((p) => {
      const where = p.where.kind === 'seat' ? { kind: 'seat' as const, seat: seats.find((s) => s.id === (p.where as { seatId: string }).seatId)?.kind ?? 'open' } : p.where
      const stallSeat = where.kind === 'stall' ? stallSeats[atStall++] : undefined
      return { npc: p.npc, target: npcTarget(theme, where, stallSeat), wins: catches.filter((c) => c.npcId === p.npc.id).map((c) => c.at) }
    })
  }, [session, mySeat, cfg, t5])
  return (
    <group>
      {people.map(({ npc, target, wins }) => {
        const fallback = target.seated && !target.atStall ? <ProceduralNpc npc={npc} at={target.at} ry={target.ry ?? 0} theme={theme} /> : null
        return (
          <ModelBoundary key={npc.id} fallback={fallback}>
            <Suspense fallback={null}>
              <NpcCharacter npc={npc} target={target} wins={wins} theme={theme} quality={quality} fallback={fallback} />
            </Suspense>
          </ModelBoundary>
        )
      })}
    </group>
  )
}

/** Món mua ở quán nước: để trên nắp thùng đá, sát bên ghế người chơi (thấy ở góc rộng và khi xoay camera). */
function Snack3D({ theme }: { theme: Theme }) {
  const snack = useGame((s) => snackNow(s.player, Math.floor(s.now / 10_000) * 10_000, SNACK_MS))
  const spec = snack ? (SNACK_MODEL[snack.icon] ?? SNACK_MODEL.glass!) : null
  const items = useMemo<PropPlacement[]>(() => (spec ? [{ m: spec.m, x: ICE_BOX.x - ICE_BOX.w * 0.22, y: NEAR_BANK_Y + ICE_BOX.h, z: ICE_BOX.z + 0.04, ry: spec.ry, size: spec.size, look: `snack-${snack!.id}` }] : []), [spec, snack])
  // đồ uống: màu nước trong ly, cốc (cà phê) thì màu cà phê trong cốc
  const colours = useMemo(() => (snack && (snack.icon === 'glass' || snack.icon === 'cup') ? { c_d5d5e4: snack.colour, c_845442: snack.colour } : undefined), [snack])
  if (!snack) return null
  return <PropGroups items={items} theme={theme} colours={colours} />
}

const STALL_LOCAL = stallLayout()
/** Quán nước của địa điểm (scene3d/stall.ts), sau lối đi quanh hồ ở chỗ của nó trong hình hồ (hệ hồ). */
function Stall({ theme, night }: { theme: Theme; night: boolean }) {
  const has = useGame((s) => !!s.cfg.location.stall)
  const pose = stallPose(theme)
  if (!has || !pose) return null
  return (
    <AtPose pose={pose}>
      <Stall3D stall={STALL_LOCAL} theme={theme} night={night} />
    </AtPose>
  )
}

function Wildlife() {
  const visitor = useGame((s) => s.visitor)
  if (!visitor) return null
  const c = CREATURES.find((x) => x.id === visitor.creatureId)
  if (!c) return null
  return <Visitor key={`${visitor.creatureId}${visitor.at}`} creature={c} startedAt={visitor.at} untilMs={visitor.untilMs} />
}

/**
 * Cả hồ (hệ hồ, scene3d/terrain.ts) xoay và dời sao cho chỗ đang ngồi rơi đúng vào hệ nhìn: người câu ở gần
 * (0, 1,5), mặt nhìn ra nước về z âm. Cần, dây, phao, cá, camera vẫn ở hệ nhìn, ngoài group này.
 */
function LakeWorld({ theme, seat, children }: { theme: Theme; seat: SeatKind; children: ReactNode }) {
  const p = seatPose(theme, seat)
  // chỗ đang hiện, cho cảnh đổi chỗ (seatWalk3d.tsx) đổi hệ hồ → hệ nhìn đúng với cái đang vẽ
  useLayoutEffect(() => {
    APPLIED.theme = theme
    APPLIED.kind = seat
  }, [theme, seat])
  return (
    <group rotation={[0, -p.ry, 0]}>
      <group position={[-p.x, 0, -p.z]}>{children}</group>
    </group>
  )
}

// ---------------------------------------------------------------- camera

/** Góc ngồi câu (scene3d/cast.ts): sau vai phải người câu. */
const SEAT = new THREE.Vector3(...SEAT_EYE)
const WIDE = new THREE.Vector3(0, 7, 9)

/**
 * Góc mặc định lúc này: ngồi câu thì nhìn vào giữa tầm quăng của địa điểm (cố định, không theo phao: quăng nhẹ thấy
 * phao rơi gần, quăng mạnh thấy rơi xa); lúc cá rỉa thì ghé lại gần phao; góc rộng thì lùi xa và cao (trừ lúc kéo cá: wideView).
 */
function defaultPose(out: { pos: THREE.Vector3; look: THREE.Vector3; zoom: number }) {
  const { game, now, prefs, cfg } = useGame.getState()
  const d = game.cast?.distanceM ?? 7
  const w = waitStatus(game, now)
  // trận kéo: về góc ngồi câu cả khi đang bật góc rộng (ở góc rộng cần khuất sau bảng kéo cá)
  const wide = wideView(prefs.wide, game.phase)
  const close = !wide && (w === 'nibbling' || w === 'window')
  // kẻ trộm cá đang tới, đang tha cá chạy đi (scene3d/thieves.ts thiefCamera): lùi lên cao cho thấy cả thùng cá cạnh
  // ghế lẫn phao, giữ tới lúc con cuối chạy khuất (tối đa 3 s) rồi lượn về. Cá rỉa, cá cắn thì vẫn ghé phao ngay; trận
  // kéo giữ góc kéo cá như cũ
  const thief = !wide && thiefCamera(useGame.getState().thieves, now, game.phase, w, prefersReducedMotion())
  if (wide) out.pos.copy(WIDE)
  else if (close) out.pos.set(0.5, 1.0, -d + 3.2)
  else if (thief) out.pos.set(...THIEF_EYE)
  else out.pos.copy(SEAT)
  if (wide) out.look.set(0, 0, -16)
  else if (close) out.look.set(FLOAT_X, 0.05, -d)
  else if (thief) out.look.set(...THIEF_LOOK_AT)
  else out.look.set(...seatLook(cfg.location.castDistanceM))
  out.zoom = wide || close || thief ? 1 : SEAT_ZOOM
  return out
}

const v3 = (p: THREE.Vector3): Vec3 => [p.x, p.y, p.z]
/** lượn về góc mặc định quá lâu (khung hình thưa) thì thôi, đặt thẳng vào chỗ */
const RETURN_MAX_S = 4

/**
 * Camera: góc mặc định chuyển mượt bằng lerp như trước. Ngoài trận kéo, rê chuột/ngón tay trên cảnh để xoay quanh
 * người câu, lăn chuột hay véo hai ngón để lại gần/ra xa, chạm hai lần để về (xem game/camera.ts, game/cameraView.ts).
 * Lúc xoay và lúc lượn về, camera đi trên mặt cầu quanh người câu, không đi đường thẳng xuyên qua người.
 */
function CameraRig() {
  const { camera, gl } = useThree()
  const look = useRef(new THREE.Vector3(0, 0.3, -7))
  const pose = useMemo(() => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), orbitLook: new THREE.Vector3(), zoom: 1 }), [])
  /** hệ số góc nhìn đang dùng, trượt dần về đích (ngồi câu thì hẹp lại, xoay hay ghé phao thì như cũ) */
  const zoom = useRef(SEAT_ZOOM)
  const orbit = useRef({ cur: { yaw: 0, pitch: 0, radius: 2 } as Orbit, goal: { yaw: 0, pitch: 0, radius: 2 } as Orbit, dragging: false, returnFor: 0 })
  const seen = useRef(useCamView.getState().request?.seq ?? 0)

  // rê, véo, lăn chuột, chạm hai lần: lắng nghe thẳng trên canvas (mặt kéo cá, thanh trên, thanh hành động nằm đè
  // lên trên nên sự kiện ở đó không bao giờ tới đây)
  useEffect(() => {
    const el = gl.domElement
    const pointers = new Map<number, { x: number; y: number }>()
    let start: { x: number; y: number; at: number } | null = null
    let moved = false
    let pinch = 0
    let lastTap = { at: -1e9, x: 0, y: 0 }
    const allowed = () => orbitAllowed(useGame.getState().game.phase) && !WALK_RT.active
    /** bắt đầu xoay từ đúng chỗ camera đang đứng */
    const grab = () => {
      const o = orbit.current
      const cam = useCamView.getState()
      if (cam.mode !== 'orbit') {
        o.cur = orbitFrom(v3(camera.position))
        o.goal = clampOrbit(o.cur)
        cam.setMode('orbit')
      }
    }
    const down = (e: PointerEvent) => {
      if (!allowed() || (e.pointerType === 'mouse' && e.button !== 0)) return
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      try {
        el.setPointerCapture(e.pointerId)
      } catch {
        /* thiết bị không hỗ trợ */
      }
      if (pointers.size === 1) {
        start = { x: e.clientX, y: e.clientY, at: e.timeStamp }
        moved = false
      } else {
        moved = true // hai ngón: véo, không phải chạm
        const [a, b] = [...pointers.values()]
        pinch = Math.hypot(a!.x - b!.x, a!.y - b!.y)
      }
    }
    const move = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId)
      if (!prev) return
      if (!allowed()) return
      const p = { x: e.clientX, y: e.clientY }
      pointers.set(e.pointerId, p)
      const o = orbit.current
      if (pointers.size >= 2) {
        const [a, b] = [...pointers.values()]
        const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y)
        if (pinch > 0 && dist > 0) {
          grab()
          o.goal = zoomOrbit(o.goal, pinch / dist)
        }
        pinch = dist
        return
      }
      if (!moved && start && Math.hypot(p.x - start.x, p.y - start.y) < 6) return
      moved = true
      grab()
      o.dragging = true
      o.goal = dragOrbit(o.goal, p.x - prev.x, p.y - prev.y, el.clientHeight)
    }
    const up = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return
      if (pointers.size < 2) pinch = 0
      if (pointers.size > 0) return
      orbit.current.dragging = false
      // giờ của chính sự kiện (lúc ngón tay chạm/nhấc), không phải lúc xử lý: khung hình nặng chen giữa hai lần
      // xử lý không được làm một lần chạm nhanh thành "giữ lâu" hay hai lần chạm thành quá xa nhau
      const now = e.timeStamp
      if (!moved && start && now - start.at < 350 && e.type === 'pointerup') {
        // chạm hai lần (hoặc nháy đúp chuột) thì về góc câu
        if (now - lastTap.at < 400 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40) {
          useCamView.getState().goBack()
          lastTap = { at: -1e9, x: 0, y: 0 }
        } else lastTap = { at: now, x: e.clientX, y: e.clientY }
      }
      start = null
    }
    const wheel = (e: WheelEvent) => {
      if (!allowed()) return
      e.preventDefault()
      grab()
      const o = orbit.current
      o.goal = zoomOrbit(o.goal, Math.exp(THREE.MathUtils.clamp(e.deltaY, -200, 200) * 0.0015))
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('wheel', wheel)
    }
  }, [gl, camera])

  useFrame(({ size }, dt) => {
    const def = defaultPose(pose)
    const zoomGoal = useCamView.getState().mode === 'default' && !(WALK_RT.active && WALK_RT.wideZoom) ? def.zoom : 1
    zoom.current = prefersReducedMotion() ? zoomGoal : zoom.current + (zoomGoal - zoom.current) * (1 - Math.exp(-dt * 2.2))
    const fov = fovFor(size.width / size.height) * zoom.current
    if (camera instanceof THREE.PerspectiveCamera && Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    const o = orbit.current
    // đổi chỗ ngồi (seatWalk3d.tsx): camera bay lên nhìn từ trên trời rồi hạ về góc ngồi câu ở chỗ mới
    if (WALK_RT.snap) {
      WALK_RT.snap = false
      camera.position.copy(def.pos)
      look.current.copy(def.look)
    }
    if (WALK_RT.active) {
      camera.position.copy(WALK_RT.cam.pos)
      look.current.copy(WALK_RT.cam.look)
      // nhìn thẳng từ trên xuống: hướng lên của khung hình do cảnh đổi chỗ cho (trục y thì lookAt không xác định)
      camera.up.copy(WALK_RT.cam.up)
      camera.lookAt(look.current)
      camera.up.set(0, 1, 0)
      return
    }
    const cam = useCamView.getState()
    const still = prefersReducedMotion()
    const req = cam.request
    if (req && req.seq !== seen.current) {
      seen.current = req.seq
      if (req.kind === 'angler') {
        if (!o.dragging) o.cur = orbitFrom(v3(camera.position))
        o.goal = anglerPreset(size.width / size.height)
        if (still) {
          o.cur = { ...o.goal }
          look.current.set(...orbitLook(o.cur))
        }
      } else if (req.kind === 'return') {
        o.cur = orbitFrom(v3(camera.position))
        o.returnFor = 0
        if (still) {
          camera.position.copy(def.pos)
          look.current.copy(def.look)
          cam.setMode('default')
        }
      } else {
        camera.position.copy(def.pos)
        look.current.copy(def.look)
      }
    }
    const mode = useCamView.getState().mode
    if (mode === 'default') {
      const k = 1 - Math.exp(-dt * 2.2)
      camera.position.lerp(def.pos, k)
      look.current.lerp(def.look, k)
    } else {
      // xoay: bám tay nhanh; tới góc "Xem người câu" hay lượn về thì chậm hơn cho êm
      const k = o.dragging ? 1 - Math.exp(-dt * 20) : 1 - Math.exp(-dt * 3)
      const goal = mode === 'orbit' ? o.goal : orbitFrom(v3(def.pos))
      o.cur = approach(o.cur, goal, k)
      camera.position.set(...orbitPosition(o.cur))
      if (mode === 'orbit') look.current.lerp(pose.orbitLook.set(...orbitLook(o.cur)), k)
      else look.current.lerp(def.look, k)
      if (mode === 'returning') {
        o.returnFor += dt
        if ((settled(o.cur, goal) && look.current.distanceTo(def.look) < 0.05) || o.returnFor > RETURN_MAX_S) {
          camera.position.copy(def.pos)
          look.current.copy(def.look)
          cam.setMode('default')
        }
      }
    }
    camera.lookAt(look.current)
  })
  return null
}

// ---------------------------------------------------------------- cảnh

// ---------------------------------------------------------------- xả mồi

/** Vệt nước đục quanh ổ đáy (Chum3D ghi mỗi khung hình, shader nước đọc): x, z, bán kính, độ đục. */
const CHUM_PATCH = new THREE.Vector4(0, 0, 0, 0)
/** Như CHUM_PATCH, cho cột sương xả cột. */
const CHUM_COL_PATCH = new THREE.Vector4(0, 0, 0, 0)
/** Tay người câu ném mồi từ đây (bên trái cần, đã vung ra trước người, để viên mồi không bay sát ống kính). */
const CHUM_HAND: [number, number, number] = [-0.4, 0.75, 0.9]
/** Số bọt sủi cùng lúc tối đa theo mức đồ hoạ. */
const CHUM_BUBBLES: Record<Quality, number> = { low: 3, medium: 6, high: 10 }

/**
 * Hai kiểu xả mồi. Mỗi lần xả (thấy mốc thời gian của ổ ở địa điểm này đổi) diễn ở chỗ xả (chỗ phao lần quăng gần
 * nhất, chưa quăng thì giữa tầm, như store): xả đáy thì ba viên to bay vồng từ tay người câu, rơi tõm: bọt trắng,
 * vòng gợn; xả cột thì nắm mồi xả bọc lưỡi bay theo đường quăng từ ngọn cần. Ổ đáy: nước quanh ổ đục nhạt, rộng,
 * thỉnh thoảng sủi bọt, tan chậm; cột sương: vệt đục hẹp mà đậm, tan nhanh (theo mức sim). Mỗi ổ ở chỗ ổ của nó
 * (sim/chum.ts). Chỉ đọc trạng thái, không đổi gì.
 */
function Chum3D({ quality, night }: { quality: Quality; night: boolean }) {
  const n = CHUM_BED_BALLS
  const nb = CHUM_BUBBLES[quality]
  const balls = useRef<(THREE.Mesh | null)[]>([])
  const splashes = useRef<(THREE.Mesh | null)[]>([])
  const bubbles = useRef<(THREE.Mesh | null)[]>([])
  const st = useRef({
    init: false,
    loc: '',
    at: undefined as number | undefined,
    thrownAt: -100,
    mode: 'bottom' as ChumMode,
    list: [] as ChumBall[],
    landed: [] as boolean[],
    nextBubble: 0,
    bubble: [] as { x: number; z: number; t: number }[],
    slot: 0,
    shownBed: 0,
    shownCol: 0,
  })
  const reduced = useMemo(() => prefersReducedMotion(), [])
  useFrame(({ clock }, delta) => {
    const { player, cfg, now, game } = useGame.getState()
    const s = st.current
    const el = clock.elapsedTime
    const loc = cfg.location
    const c = player.chum[loc.id]
    const mid = (loc.castDistanceM[0] + loc.castDistanceM[1]) / 2
    const spots = chumSpotsOf(c)
    const levels = chumLevels(player, loc.id, now)
    // lần xả mới: mốc thời gian của ổ đổi (lúc vào cảnh hay đổi địa điểm thì chỉ ghi nhận, không vẽ cú ném)
    if (!s.init || s.loc !== loc.id) {
      s.init = true
      s.loc = loc.id
      s.at = c?.at
      s.shownBed = levels.bottom
      s.shownCol = levels.column
    } else if (c && c.at !== s.at) {
      s.at = c.at
      s.thrownAt = el
      s.mode = c.mode ?? 'bottom'
      const z = -chumThrowM(loc.castDistanceM, floatSpotM(game))
      // xả cột: một nắm bọc lưỡi, bay theo đường quăng (castFlight từ ngọn cần), vẽ bằng viên đầu
      s.list = s.mode === 'bottom' ? chumBalls(n, [FLOAT_X, z], Math.floor(c.at) % 2_147_483_647) : [{ delay: 0, land: [FLOAT_X, z], arc: 0 }]
      s.landed = s.list.map(() => false)
    }
    const since = el - s.thrownAt
    // nước đục dần sau khi mồi rơi xuống (không đục trước lúc mồi tới), rồi nhạt theo ổ
    const arrive = since < (s.mode === 'bottom' ? CHUM_FLIGHT_S : CAST_FLIGHT_MS / 1000) + 0.3
    const goalBed = arrive && s.mode === 'bottom' ? s.shownBed : levels.bottom
    const goalCol = arrive && s.mode === 'column' ? s.shownCol : levels.column
    s.shownBed += (goalBed - s.shownBed) * Math.min(1, delta * 1.2)
    s.shownCol += (goalCol - s.shownCol) * Math.min(1, delta * 2)
    const bedZ = -(spots.bottom ?? mid)
    const colZ = -(spots.column ?? mid)
    const bed = chumCloud(s.shownBed, 'bottom')
    const col = chumCloud(s.shownCol, 'column')
    CHUM_PATCH.set(FLOAT_X, bedZ, bed.radius, bed.amount)
    CHUM_COL_PATCH.set(FLOAT_X, colZ, col.radius, col.amount)
    const spawn = (x: number, z: number, t: number) => {
      if (!nb) return
      s.bubble[s.slot % nb] = { x, z, t }
      s.slot++
    }
    s.list.forEach((b, i) => {
      const p =
        s.mode === 'bottom'
          ? chumBallAt(CHUM_HAND, b, since)
          : (() => {
              const f = castFlight(tipArr(), [b.land[0], 0, b.land[1]], since * 1000)
              return { state: f.airborne ? ('air' as const) : ('landed' as const), pos: f.pos, landedFor: since - CAST_FLIGHT_MS / 1000 }
            })()
      const m = balls.current[i]
      if (m) {
        m.visible = p.state === 'air'
        m.position.set(...p.pos)
        m.scale.setScalar(s.mode === 'bottom' ? 1 : 0.6)
      }
      if (p.state === 'landed' && !s.landed[i]) {
        s.landed[i] = true
        if (p.landedFor < 0.5) {
          dropRing(p.pos[0], p.pos[2], el, s.mode === 'bottom' ? 0.6 : 0.4)
          spawn(p.pos[0] + 0.05, p.pos[2], el + 0.3 + Math.random() * 0.8)
        }
      }
      const sp = splashes.current[i]
      if (sp) {
        const age = p.state === 'landed' ? p.landedFor : -1
        sp.visible = age >= 0 && age < 0.45
        if (sp.visible) {
          sp.position.set(p.pos[0], 0.03, p.pos[2])
          sp.scale.setScalar((s.mode === 'bottom' ? 0.6 : 0.4) + age * 2.2)
          ;(sp.material as THREE.MeshBasicMaterial).opacity = 0.75 * (1 - age / 0.45)
        }
      }
    })
    // ổ đáy còn đậm: cá xúm vào ăn dưới đáy, bọt sủi lên lâu (giảm chuyển động: thưa hơn)
    const every = chumBubbleEvery(levels.bottom) * (reduced ? 2 : 1)
    if (el >= s.nextBubble && Number.isFinite(every)) {
      if (s.nextBubble > 0) {
        const a = Math.random() * Math.PI * 2
        const r = Math.sqrt(Math.random()) * bed.radius * 0.6
        const x = FLOAT_X + Math.cos(a) * r
        const z = bedZ + Math.sin(a) * r * 0.7
        spawn(x, z, el)
        if (quality !== 'low') dropRing(x, z, el, 0.15)
      }
      s.nextBubble = el + every * (0.6 + Math.random() * 0.8)
    }
    bubbles.current.forEach((m, i) => {
      if (!m) return
      const b = s.bubble[i]
      const age = b ? el - b.t : -1
      m.visible = age >= 0 && age < 0.9
      if (!m.visible || !b) return
      // bọt nhô lên, phồng dần rồi vỡ
      m.position.set(b.x, 0.005, b.z)
      m.scale.setScalar(0.5 + age * 0.9)
      ;(m.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - (age / 0.9) ** 2)
    })
  })
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <group key={i}>
          <mesh
            ref={(m) => {
              balls.current[i] = m
            }}
            visible={false}
          >
            <icosahedronGeometry args={[0.085, 0]} />
            <meshStandardMaterial color="#8a6a3a" emissive={night ? '#3a2a14' : '#000000'} flatShading />
          </mesh>
          <mesh
            ref={(m) => {
              splashes.current[i] = m
            }}
            rotation={[-Math.PI / 2, 0, 0]}
            visible={false}
          >
            <circleGeometry args={[0.16, 12]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.75} depthWrite={false} />
          </mesh>
        </group>
      ))}
      {Array.from({ length: nb }, (_, i) => (
        <mesh
          key={i}
          ref={(m) => {
            bubbles.current[i] = m
          }}
          visible={false}
        >
          <sphereGeometry args={[0.06, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshBasicMaterial color={night ? '#a8b8c0' : '#f2f6f4'} transparent opacity={0.85} depthWrite={false} />
        </mesh>
      ))}
    </>
  )
}

/** Trăng ở sau bờ xa, chếch trái (cùng phía quả trăng trên trời): chiếu vào mặt người câu và cần. */
const MOON_DIR: [number, number, number] = [-40, 60, -80]
/** Đèn lồng cắm trên cọc bên trái ghế (đêm): hắt ánh vàng lên chỗ ngồi, cần, mép nước trước mặt. */
const LANTERN = { x: -0.55, z: 1.15, h: 0.9 } as const

function Lantern() {
  const y = NEAR_BANK_Y + LANTERN.h
  return (
    <group>
      <WhileSeated>
        <mesh position={[LANTERN.x, NEAR_BANK_Y + LANTERN.h / 2, LANTERN.z]}>
          <cylinderGeometry args={[0.015, 0.02, LANTERN.h, 5]} />
          <meshStandardMaterial color="#6b5434" />
        </mesh>
        <mesh position={[LANTERN.x, y + 0.08, LANTERN.z]}>
          <cylinderGeometry args={[0.07, 0.07, 0.16, 8]} />
          <meshStandardMaterial color="#ffcf7a" emissive="#ffb24a" emissiveIntensity={2.5} toneMapped={false} />
        </mesh>
      </WhileSeated>
      <LanternLight position={[LANTERN.x, y + 0.1, LANTERN.z - 0.1]} />
    </group>
  )
}

/** Ánh đèn lồng: lúc người chơi ôm đồ đi đổi chỗ thì tắt (không ẩn đèn: đổi số đèn thì three dựng lại shader, khựng hình). */
function LanternLight({ position }: { position: [number, number, number] }) {
  const light = useRef<THREE.PointLight>(null)
  useFrame(() => {
    if (light.current) light.current.intensity = WALK_RT.active && WALK_RT.carrying ? 0 : 4
  })
  return <pointLight ref={light} position={position} intensity={4} distance={9} decay={1.6} color="#ffbf73" />
}

export function Scene3D() {
  const hour = useGame((s) => localHour(Math.floor(s.now / 600_000) * 600_000)) // đổi trời mỗi 10 phút
  const theme = useGame((s) => s.cfg.location.theme)
  const seatKind = useGame((s) => (s.session ? seatOf(locationOf(s.session.locationId), s.player.seats[s.session.locationId]).kind : 'open'))
  const quality = useGame((s) => s.prefs.quality)
  // vừa đổi chỗ, chưa đóng sơ đồ hồ: cảnh vẫn dựng theo chỗ cũ, đóng sơ đồ thì người chơi mới ôm đồ đi (seatWalk3d.tsx)
  const walkFrom = useSeatWalk((s) => (s.phase === 'pending' ? s.from : null))
  const shownSeat = walkFrom ?? seatKind
  useEffect(() => watchSeatChanges(), [])
  // có bảng che: vẽ thưa lại. Đang thử đồ thì bảng Cửa hàng còn mở nhưng ẩn đi, camera phải lượn sang người câu: vẽ
  // đủ khung (trước đây ban ngày camera đứng yên, không thấy người câu; ban đêm có thứ khác gọi vẽ nên vẫn chạy)
  const covered = useGame((s) => (s.panel !== null && !s.tryOn) || s.shiftOver || !s.session)
  const weather = useGame((s) => weatherLook(s.session?.weather))
  const night = isNight(hour)
  // trời, sương theo giờ và thời tiết (cùng cách chia ngày/hoàng hôn/đêm với mặt cắt 2D)
  const palette = useMemo(() => skyPalette(theme, hour, weather), [theme, hour, weather])
  const sunDir = useMemo(() => sunPosition(night ? 12 : hour), [night, hour])
  const grey = weather !== 'sunny'
  const rodRoot = useRef<THREE.Group>(null)
  // mưa lũ: mặt nước dâng (phao, dây, cá sấu đọc WATER_LEVEL trong useFrame)
  useLayoutEffect(() => {
    WATER_LEVEL.y = weather === 'flood' ? FLOOD_RISE : 0
  }, [weather])
  return (
    <Canvas
      className="scene"
      camera={{ position: SEAT.toArray(), fov: 50, near: 0.05, far: 500 }}
      dpr={quality === 'low' ? 1 : quality === 'medium' ? [1, 1.5] : [1, 2]}
      shadows={quality === 'high'}
      frameloop={covered ? 'demand' : 'always'}
      gl={{ antialias: quality !== 'low', powerPreference: quality === 'low' ? 'low-power' : 'default' }}
    >
      <color attach="background" args={[palette.horizon]} />
      {night && (
        <>
          {/* sao, trăng ở sau dãy núi xa nhất (phông xa tới ~380 m), trong vòm trời */}
          {!grey && <Stars radius={400} depth={30} count={quality === 'low' ? 800 : 2500} factor={10} fade />}
          <mesh position={[-120, 190, -380]}>
            <sphereGeometry args={[13, 16, 12]} />
            <meshBasicMaterial color="#f3efd8" fog={false} />
          </mesh>
          <pointLight position={[-40, 35, -60]} intensity={0.6} distance={400} decay={0} color="#c8d4ff" />
          <Lantern />
        </>
      )}
      <SeatWalkDirector theme={theme} covered={covered} fog={{ near: palette.fogNear, far: palette.fogFar }} defaultCam={defaultPose} />
      <LakeWorld theme={theme} seat={shownSeat}>
        <SkyAndBackdrop theme={theme} quality={quality} palette={palette} sunDir={sunDir} ground={THEME[theme].ground} bank="#6b5a40" />
        <Water theme={theme} hour={hour} quality={quality} palette={palette} weather={weather} seat={shownSeat} />
        <Scenery theme={theme} quality={quality} night={night} />
        <SeatProps theme={theme} />
        <Neighbours3D theme={theme} quality={quality} />
        <Stall theme={theme} night={night} />
        {theme === 'amazon' && <JungleExtras quality={quality} />}
        {theme === 'amazon' && <Jetty />}
      </LakeWorld>
      {/* Sông Amazon: gỗ trôi, cá sấu bơi ngoài xa, thú ra bờ bên kia (hệ nhìn, game/riverLife.ts) */}
      {theme === 'amazon' && <RiverLife3D seat={shownSeat} weather={weather} quality={quality} covered={covered} />}
      {weather === 'flood' && <Rain3D quality={quality} />}
      {/* đêm: ánh trăng xanh nhạt sáng hơn trước để còn đọc được bờ, người, cần; vẫn tối hẳn so với ngày */}
      <hemisphereLight args={[night ? '#5a6c96' : palette.horizon, night ? '#2c3a2c' : '#3f6b3a', night ? 0.75 : 0.8]} />
      <directionalLight position={night ? MOON_DIR : sunDir} intensity={night ? 0.5 : grey ? 1.15 : palette.phase === 'dusk' ? 1.3 : 1.6} color={night ? '#c6d4f2' : palette.sunColour} castShadow={quality === 'high'} />
      <ambientLight intensity={night ? 0.22 : grey ? 0.42 : 0.35} />
      <fog attach="fog" args={[palette.horizon, palette.fogNear, palette.fogFar]} />
      <WhileSeated>
        <PlayerSeatProps theme={theme} />
        <Snack3D theme={theme} />
        <PlayerUmbrella theme={theme} />
        {/* kẻ trộm cá tới thùng cạnh ghế, vịt bơi trước mặt (scene3d/thieves.ts) */}
        <Thieves3D theme={theme} />
        <Ducks3D theme={theme} />
      </WhileSeated>
      <Chum3D quality={quality} night={night} />
      <WhileSeated gear>
        <Float night={night} />
        <RodAndLine rootRef={rodRoot} night={night} />
        <FightFish3D night={night} />
        <HookedCaiman3D at={HOOKED_CAIMAN} />
        <CaimanTake3D at={TAKE_AT} />
        <LandedFish3D theme={theme} />
      </WhileSeated>
      <PlayerAngler rodRoot={rodRoot} theme={theme} quality={quality} />
      {/* sinh vật ghé qua: hệ nhìn (quanh người câu, phao, bờ bên kia trước mặt) */}
      <Wildlife />
      <CameraRig />
      {DEBUG_SCENE && (
        <Suspense fallback={null}>
          <SceneDebug theme={theme} seat={shownSeat} quality={quality} />
        </Suspense>
      )}
    </Canvas>
  )
}
