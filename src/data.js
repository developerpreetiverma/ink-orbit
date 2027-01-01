// Live public data. None of it needs a key. Satellite orbits are kept for six hours, because CelesTrak asks for that kindness.
import { makeOrbit, describe } from './sky.js'

const KEEP = 6 * 3600000
const ORBITS = (group) => `https://celestrak.org/NORAD/elements/gp.php?GROUP=${group}&FORMAT=json`
const QUAKES = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson'
const EVENTS = 'https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=200'

export async function getJson(url, seconds = 12) {
  const answer = await fetch(url, { signal: AbortSignal.timeout(seconds * 1000) })
  if (!answer.ok) throw new Error(`${url} answered ${answer.status}`)
  return answer.json()
}

async function orbits(group) {
  const key = `ink-orbit-${group}`
  let kept = null
  try { kept = JSON.parse(localStorage.getItem(key)) } catch { /* nothing kept */ }
  if (kept && Date.now() - kept.at < KEEP) return { list: kept.list, at: kept.at }
  try {
    const list = await getJson(ORBITS(group))
    if (!Array.isArray(list) || !list.length) throw new Error('empty')
    try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), list })) } catch { /* storage full or off */ }
    return { list, at: Date.now() }
  } catch {
    if (kept) return { list: kept.list, at: kept.at }
    const saved = await getJson('./saved-orbits.json')
    return { list: saved.groups[group], at: Date.parse(saved.saved), old: true }
  }
}

export async function loadSatellites() {
  const [stations, bright, watch] = await Promise.all(['stations', 'visual', 'resource'].map(orbits))
  const seen = new Set(), satellites = []
  const add = (layer, { list }, want = () => true) => {
    for (const record of list) {
      if (seen.has(record.NORAD_CAT_ID) || !want(record)) continue
      if (record.MEAN_MOTION < 10) continue // far too high for this page
      seen.add(record.NORAD_CAT_ID)
      satellites.push({ id: record.NORAD_CAT_ID, layer, orbit: makeOrbit(record), ...describe(record, layer) })
    }
  }
  // Only the two stations themselves, not every ship that is parked at them
  add('home', stations, (r) => /ZARYA|TIANHE/.test(r.OBJECT_NAME))
  add('watch', watch)
  add('bright', bright, (r) => !/^SZ-/.test(r.OBJECT_NAME))
  return { satellites, at: Math.min(stations.at, bright.at, watch.at), old: [stations, bright, watch].some((g) => g.old) }
}

export async function loadQuakes() {
  const { features } = await getJson(QUAKES)
  return features.map(({ id, properties: p, geometry: { coordinates: [lon, lat, deep] } }) => ({
    id, layer: 'quake', lon, lat, deep, size: p.mag, at: p.time, name: p.place ?? 'Somewhere at sea', link: p.url,
  }))
}

const EVENT = { volcanoes: 'volcano', severeStorms: 'storm', wildfires: 'fire', seaLakeIce: 'ice' }
export async function loadEvents() {
  const { events } = await getJson(EVENTS, 20)
  let fires = 0
  return events.filter((e) => !/prescribed|\brx\b/i.test(e.title)).flatMap((e) => { // planned burns are not news
    const kind = EVENT[e.categories[0]?.id], last = e.geometry.at(-1)
    if (!kind || last?.type !== 'Point' || (kind === 'fire' && ++fires > 24)) return []
    const [lon, lat] = last.coordinates
    return [{ id: e.id, layer: 'event', kind, lon, lat, at: Date.parse(last.date), name: e.title, link: e.sources[0]?.url }]
  })
}
