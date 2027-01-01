import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeOrbit, where, toPlace, toPoint, sun, lit, passes, above, nextAbove, period, speed, water, describe } from '../src/sky.js'

const saved = JSON.parse(readFileSync(new URL('../public/saved-orbits.json', import.meta.url)))
const record = saved.groups.stations.find((r) => r.NORAD_CAT_ID === 25544)
const iss = makeOrbit(record), now = Date.parse(saved.saved)

test('places and points are opposites', () => {
  for (const [lon, lat] of [[0, 0], [77, 28], [-120, 45], [170, -60]]) {
    const back = toPlace(toPoint(lon, lat, 1.1))
    assert.ok(Math.abs(back.lon - lon) < 1e-9 && Math.abs(back.lat - lat) < 1e-9)
    assert.ok(Math.abs(back.height - 637.1) < 0.01)
  }
})
test('the space station is where it should be', () => {
  for (let i = 0; i < 90; i++) {
    const at = toPlace(where(iss, now + i * 60000))
    assert.ok(at.height > 380 && at.height < 460, `height ${at.height}`)
    assert.ok(Math.abs(at.lat) < 52)
  }
  assert.ok(Math.abs(period(iss) - 92.9) < 1)
  assert.ok(Math.abs(speed(iss, now) - 7.66) < 0.1)
})
test('the sun stands over the right places', () => {
  const june = toPlace(sun(Date.UTC(2026, 5, 21, 12)))
  assert.ok(Math.abs(june.lat - 23.44) < 0.05 && Math.abs(june.lon) < 1.5)
  const march = toPlace(sun(Date.UTC(2026, 2, 20, 14, 46)))
  assert.ok(Math.abs(march.lat) < 0.05)
})
test('shadow is behind the Earth only', () => {
  assert.equal(lit([1.1, 0, 0], [1, 0, 0]), true)
  assert.equal(lit([-1.1, 0, 0], [1, 0, 0]), false)
  assert.equal(lit([-1.1, 1.2, 0], [1, 0, 0]), true)
})
test('passes over Delhi are found and climb high enough', () => {
  const found = passes(iss, { lon: 77.2, lat: 28.6 }, now)
  assert.ok(found.length >= 3 && found.length < 16, `${found.length} passes`)
  assert.ok(found.every((p) => p.high > 15 && p.high <= 90 && p.wind))
})
test('no pass for a place the orbit never reaches', () => {
  assert.equal(passes(iss, { lon: 0, lat: 88 }, now).length, 0)
})
test('seas have sensible names', () => {
  assert.equal(water(-150, 20), 'the North Pacific')
  assert.equal(water(-35, 30), 'the North Atlantic')
  assert.equal(water(-90, 25), 'the North Atlantic')
  assert.equal(water(-90, 5), 'the North Pacific')
  assert.equal(water(75, -20), 'the Indian Ocean')
  assert.equal(water(170, -30), 'the South Pacific')
})
test('every saved satellite has a position and a readable name', () => {
  for (const [group, list] of Object.entries(saved.groups)) for (const r of list) {
    assert.ok(where(makeOrbit(r), now), r.OBJECT_NAME)
    assert.ok(describe(r, group).name.length > 1)
  }
  assert.equal(describe({ OBJECT_NAME: 'SL-16 R/B', NORAD_CAT_ID: 1 }, 'bright').name, 'SL-16 rocket stage')
  assert.equal(describe({ OBJECT_NAME: 'SENTINEL-2A', NORAD_CAT_ID: 1 }, 'watch').name, 'Sentinel-2A')
})

test('satellites over a place are counted, and the next one is announced', () => {
  const list = saved.groups.resource.map((r) => ({ id: r.NORAD_CAT_ID, orbit: makeOrbit(r) })), box = (lon, lat) => lon > 69 && lon < 90 && lat > 8 && lat < 33
  const inBox = (s, ms) => { const p = toPlace(where(s.orbit, ms)); return box(p.lon, p.lat) }
  assert.deepEqual(above(list, box, now).map((s) => s.id), list.filter((s) => inBox(s, now)).map((s) => s.id))
  const next = nextAbove(list, box, now)
  assert.ok(next && inBox(next.satellite, next.ms) && !inBox(next.satellite, now) && !inBox(next.satellite, next.ms - 30000))
  assert.equal(nextAbove(list, () => false, now, 5), null)
})
