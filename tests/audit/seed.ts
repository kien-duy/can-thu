// Bản lưu máy (localStorage can-thu:v1) cho ảnh chụp kiểm bố cục: mở khoá hết, vài con cá trong sổ tay.
import { writeFileSync } from 'node:fs'
import { LOCATIONS, SPECIES } from '../../src/content'
import { newPlayer } from '../../src/game/player'
import { unlockAll } from '../../src/game/unlock'

const p = unlockAll(newPlayer())
const loc = LOCATIONS[0]!.id
const now = Date.now()
const catches = SPECIES.slice(0, 6).map((s, i) => ({
  id: `c${i}`,
  sessionId: 's0',
  speciesId: s.id,
  locationId: loc,
  weightG: 800 + i * 350,
  caughtAt: now - (i + 1) * 3600_000,
  localHour: 6 + i,
  weatherKind: 'clear',
  waterTempC: 27,
  depthCm: 150,
  bait: {},
  rig: {},
  fate: 'sold',
}))
const sessions = [{ id: 's0', locationId: loc, startedAt: now - 8 * 3600_000, endedAt: now - 3600_000, outcome: 'sold', kind: 'paid_shift', hours: 1 }]
writeFileSync(process.argv[2]!, JSON.stringify({ sessions, catches, player: { version: 1, coins: p.coins, xp: p.xp, state: p } }))
