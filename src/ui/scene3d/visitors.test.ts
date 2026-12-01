/**
 * Sinh vật ghé qua phải nhìn thấy được từ góc ngồi câu (camera mặc định): lúc đứng lại giữa lượt ghé, mỗi con ở mọi
 * địa điểm nó tới đều nằm trong khung hình, không lọt sau thanh trên, thanh hành động hay khung phao cận cảnh, cả màn
 * ngang 1280×800 lẫn điện thoại cầm dọc 375×812. Chiếu bằng camera three thật, đúng góc nhìn của CameraRig.
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { CREATURES, LOCATIONS } from "../../content";
import { fovFor } from "../../game/camera";
import { SEAT_EYE, SEAT_ZOOM, seatLook } from "./cast";
import {
  fireflyAt,
  FLYER_SCALE,
  flyerPose,
  FROG_PAD,
  isFlyer,
  isWalker,
  visitorPose,
  WALKER_RULES,
} from "./visitors";
import {
  groundAt,
  NEAR_EDGE_Z,
  seatKindsOf,
  visitorAnchor,
  WATER_Y,
} from "./terrain";

/**
 * Vùng an toàn theo toạ độ chuẩn hoá (-1..1, y hướng lên): trên dưới chừa thanh trên và thanh hành động; panel là
 * khung phao cận cảnh sát mép phải (đo trên ảnh chụp: dọc x 300–367 px, y 270–455 px; ngang x 1140–1265, y 190–515),
 * nới thêm một chút.
 */
const SCREENS = [
  {
    name: "landscape 1280×800",
    w: 1280,
    h: 800,
    x: [-0.92, 0.95],
    y: [-0.5, 0.8],
    panel: { x: 0.74, y: [-0.33, 0.56] },
  },
  {
    name: "portrait 375×812",
    w: 375,
    h: 812,
    x: [-0.92, 0.95],
    y: [-0.45, 0.72],
    panel: { x: 0.56, y: [-0.16, 0.37] },
  },
] as const;

function cameraFor(
  w: number,
  h: number,
  castDistanceM: readonly [number, number],
) {
  const cam = new THREE.PerspectiveCamera(
    fovFor(w / h) * SEAT_ZOOM,
    w / h,
    0.05,
    500,
  );
  cam.position.set(...SEAT_EYE);
  cam.lookAt(new THREE.Vector3(...seatLook(castDistanceM)));
  cam.updateMatrixWorld();
  return cam;
}

const ndc = (cam: THREE.Camera, x: number, y: number, z: number) =>
  new THREE.Vector3(x, y, z).project(cam);

/** Các lúc lấy mẫu giữa lượt ghé (con vật đã tới chỗ, chưa đi). */
const STAY = Array.from({ length: 9 }, (_, i) => 0.34 + i * 0.05);
const CLOCK = [0, 1.3, 2.9, 4.4, 7.1, 11.5, 17.3];

describe("sinh vật ghé qua nằm trong khung hình góc ngồi câu", () => {
  for (const loc of LOCATIONS)
    for (const seat of seatKindsOf(loc.theme))
      for (const c of CREATURES.filter((x) => x.locations.includes(loc.id)))
        for (const s of SCREENS)
          it(`${loc.id} · ${seat} · ${c.id} · ${s.name}`, () => {
            const anchor = visitorAnchor(loc.theme, seat);
            const cam = cameraFor(s.w, s.h, loc.castDistanceM);
            const floatZ = seatLook(loc.castDistanceM)[2];
            const pts: [number, number, number][] = [];
            for (const p of STAY)
              for (const el of CLOCK) {
                if (isWalker(c.visual)) {
                  const v = visitorPose(c.visual, p, anchor);
                  pts.push([v.x, v.y + 0.2, v.z]);
                } else if (isFlyer(c.visual)) {
                  const v = flyerPose(c.visual, p, el, floatZ);
                  pts.push([v.x, v.y, v.z]);
                }
              }
            if (c.visual === "firefly") {
              // đom đóm: ít nhất 2/3 số con trong khung ở mọi lúc
              for (const el of CLOCK) {
                const inside = Array.from({ length: 24 }, (_, i) =>
                  fireflyAt(i, el),
                ).filter((f) => {
                  const q = ndc(cam, f.x, f.y, f.z);
                  return Math.abs(q.x) < 1 && Math.abs(q.y) < 1;
                });
                expect(inside.length, `el=${el}`).toBeGreaterThanOrEqual(16);
              }
              return;
            }
            expect(pts.length).toBeGreaterThan(0);
            for (const [x, y, z] of pts) {
              const q = ndc(cam, x, y, z);
              const at = `(${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}) → (${q.x.toFixed(2)}, ${q.y.toFixed(2)})`;
              expect(q.z, at).toBeLessThan(1); // trước camera
              expect(q.x, at).toBeGreaterThan(s.x[0]);
              expect(q.x, at).toBeLessThan(s.x[1]);
              expect(q.y, at).toBeGreaterThan(s.y[0]);
              expect(q.y, at).toBeLessThan(s.y[1]);
              const behindPanel =
                q.x > s.panel.x && q.y > s.panel.y[0] && q.y < s.panel.y[1];
              expect(behindPanel, `${at} nằm sau khung phao`).toBe(false);
            }
          });
});

describe("con nhỏ to vừa đủ để thấy", () => {
  it("bướm, chuồn chuồn, ếch chiếm ít nhất ~15 px trên điện thoại cầm dọc lúc đứng lại", () => {
    const loc = LOCATIONS.find((l) => l.id === "ho_dong_xanh")!;
    const cam = cameraFor(375, 812, loc.castDistanceM);
    const floatZ = seatLook(loc.castDistanceM)[2];
    /** bề ngang thật (m) của từng con, trước khi nhân FLYER_SCALE (cánh bướm, cánh chuồn chuồn, thân ếch) */
    const span = { butterfly: 0.24, dragonfly: 0.32, frog: 0.15 } as const;
    for (const kind of ["butterfly", "dragonfly", "frog"] as const) {
      const pos =
        kind === "frog"
          ? visitorPose("frog", 0.5)
          : flyerPose(kind, 0.5, 2, floatZ);
      const half = (span[kind] * FLYER_SCALE[kind]) / 2;
      const a = ndc(cam, pos.x - half, pos.y, pos.z);
      const b = ndc(cam, pos.x + half, pos.y, pos.z);
      expect(((b.x - a.x) / 2) * 375, kind).toBeGreaterThan(15);
    }
  });
});

describe("đường đi của ếch", () => {
  it("nhảy từ bờ gần ra lá sen trên nước, ngồi trên lá, rồi nhảy về bờ", () => {
    // lá sen trên nước ở mọi chỗ ngồi
    for (const loc of LOCATIONS)
      for (const seat of seatKindsOf(loc.theme))
        expect(
          groundAt(loc.theme, FROG_PAD[0], FROG_PAD[2], seat).kind,
          `${loc.id}/${seat}`,
        ).toBe("water");
    const start = visitorPose("frog", 0);
    expect(start.z).toBeGreaterThan(NEAR_EDGE_Z); // trên bờ
    const sit = visitorPose("frog", 0.4);
    expect([sit.x, sit.z]).toEqual([FROG_PAD[0], FROG_PAD[2]]);
    expect(sit.y).toBeCloseTo(FROG_PAD[1]);
    expect(visitorPose("frog", 1).z).toBeGreaterThan(NEAR_EDGE_Z);
    // đang nhảy thì cao hơn mặt nước, không bao giờ chìm
    for (let p = 0; p <= 1; p += 0.01)
      expect(visitorPose("frog", p).y).toBeGreaterThanOrEqual(WATER_Y);
    // lá sen cách mép bờ trong tầm luật của ếch
    expect(NEAR_EDGE_Z - FROG_PAD[2]).toBeLessThanOrEqual(
      WALKER_RULES.frog.reach!,
    );
  });
});

describe("con bay", () => {
  it("bói cá lao xuống chạm nước rồi vọt lên; cò đứng chân chạm nước, cánh xếp", () => {
    const ys = Array.from(
      { length: 41 },
      (_, i) => flyerPose("kingfisher", 0.45 + i * 0.005, 0, -7).y,
    );
    expect(Math.min(...ys)).toBeLessThan(WATER_Y);
    expect(ys[ys.length - 1]).toBeGreaterThan(1.5);
    const egret = flyerPose("bird", 0.5, 3, -7);
    expect(egret.flap).toBe(0);
    for (const loc of LOCATIONS)
      for (const seat of seatKindsOf(loc.theme))
        expect(
          groundAt(loc.theme, egret.x, egret.z, seat).kind,
          `${loc.id}/${seat}`,
        ).toBe("water");
  });
  it("vào từ ngoài, ra ngoài: đầu và cuối lượt ghé ở xa chỗ đứng lại", () => {
    for (const kind of [
      "butterfly",
      "dragonfly",
      "kingfisher",
      "bird",
    ] as const) {
      const mid = flyerPose(kind, 0.5, 0, -7);
      for (const p of [0, 1]) {
        const e = flyerPose(kind, p, 0, -7);
        expect(
          Math.hypot(e.x - mid.x, e.y - mid.y, e.z - mid.z),
          `${kind} p=${p}`,
        ).toBeGreaterThan(2);
      }
    }
  });
});

describe("trâu, nai, khỉ neo vào mép bờ thật bên kia trước mặt chỗ ngồi", () => {
  it("ở mọi chỗ ngồi: trâu dưới nước gần mép bờ, nai uống nước ở mép bờ, khỉ trên bờ", () => {
    for (const loc of LOCATIONS)
      for (const seat of seatKindsOf(loc.theme)) {
        const a = visitorAnchor(loc.theme, seat);
        const at = `${loc.id}/${seat}`;
        const b = visitorPose("buffalo", 0.5, a);
        expect(groundAt(loc.theme, b.x, b.z, seat).kind, at).toBe("water");
        expect(b.z - a.farEdge(b.x), at).toBeGreaterThan(0.5);
        const d = visitorPose("deer", 0.5, a);
        expect(groundAt(loc.theme, d.x, d.z, seat).kind, at).toBe("land");
        expect(Math.abs(d.z - a.farEdge(d.x)), at).toBeLessThan(0.8);
        const m = visitorPose("monkey", 0.5, a);
        expect(groundAt(loc.theme, m.x, m.z, seat), at).toMatchObject({
          kind: "land",
          y: m.y,
        });
      }
  });
});
