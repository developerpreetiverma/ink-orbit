// The maths of the sky: where satellites and the sun are. No drawing in here, so it can be tested on its own.
import { json2satrec, propagate, gstime, eciToEcf, ecfToLookAngles } from 'satellite.js'

export const EARTH = 6371 // km
const RAD = Math.PI / 180

// The map uses x towards Africa (0°, 0°), y towards the north pole. One unit is the radius of the Earth.
export const onMap = (ecf) => [ecf.x / EARTH, ecf.z / EARTH, -ecf.y / EARTH]
export function toPoint(lon, lat, r = 1) {
  const c = Math.cos(lat * RAD) * r
  return [c * Math.cos(lon * RAD), r * Math.sin(lat * RAD), -c * Math.sin(lon * RAD)]
}
export function toPlace([x, y, z]) {
  const r = Math.hypot(x, y, z)
  return { lon: Math.atan2(-z, x) / RAD, lat: Math.asin(y / r) / RAD, height: (r - 1) * EARTH }
}

export const makeOrbit = (record) => json2satrec(record)

// Position on the map at a moment (milliseconds), or null when the orbit can no longer be worked out
export function where(orbit, ms) {
  const date = new Date(ms), state = propagate(orbit, date)
  if (!state?.position || !Number.isFinite(state.position.x)) return null
  return onMap(eciToEcf(state.position, gstime(date)))
}
export function speed(orbit, ms) {
  const v = propagate(orbit, new Date(ms))?.velocity
  return v ? Math.hypot(v.x, v.y, v.z) : 0 // km per second
}
export const period = (orbit) => (2 * Math.PI) / orbit.no // minutes

// Direction of the sun on the map. Good to about a hundredth of a degree.
export function sun(ms) {
  const date = new Date(ms), days = ms / 86400000 - 10957.5
  const g = (357.529 + 0.98560028 * days) * RAD, q = 280.459 + 0.98564736 * days
  const long = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, tilt = (23.439 - 0.00000036 * days) * RAD
  const eci = { x: Math.cos(long), y: Math.cos(tilt) * Math.sin(long), z: Math.sin(tilt) * Math.sin(long) }
  const p = eciToEcf(eci, gstime(date))
  return [p.x, p.z, -p.y]
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

// Is a point in space lit by the sun, or inside the shadow of the Earth?
export function lit(point, sunny) {
  const along = dot(point, sunny)
  return along > 0 || Math.sqrt(Math.max(0, dot(point, point) - along * along)) > 1
}

const WINDS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']

// The next times a satellite climbs at least 15 degrees above a pin. `seen` means it is lit while the pin is dark.
export function passes(orbit, pin, from, hours = 48) {
  const spot = { longitude: pin.lon * RAD, latitude: pin.lat * RAD, height: 0 }, zenith = toPoint(pin.lon, pin.lat)
  const found = []
  let best = null
  for (let ms = from; ms < from + hours * 3600000; ms += 30000) {
    const at = where(orbit, ms)
    if (!at) break
    const look = ecfToLookAngles(spot, { x: at[0] * EARTH, y: -at[2] * EARTH, z: at[1] * EARTH })
    const high = look.elevation / RAD
    if (high > 15) {
      if (!best || high > best.high) {
        const day = sun(ms)
        best = { ms, high, wind: WINDS[Math.round(look.azimuth / RAD / 45 + 8) % 8], seen: lit(at, day) && dot(day, zenith) < -0.1 }
      }
    } else if (best) {
      found.push(best)
      best = null
    }
  }
  return found
}

// Which satellites are above a piece of the map. `has` tells if a place belongs to it.
const isAbove = (orbit, has, ms) => {
  const at = where(orbit, ms), place = at && toPlace(at)
  return Boolean(place) && has(place.lon, place.lat)
}
export const above = (satellites, has, ms) => satellites.filter((s) => isAbove(s.orbit, has, ms))

// The first satellite that comes in from outside, or null when none does within the given minutes
export function nextAbove(satellites, has, from, minutes = 120) {
  let out = satellites.filter((s) => !isAbove(s.orbit, has, from))
  for (let ms = from + 30000; ms <= from + minutes * 60000; ms += 30000) {
    const satellite = out.find((s) => isAbove(s.orbit, has, ms))
    if (satellite) return { satellite, ms }
  }
  return null
}

const between = (lon, a, b) => lon >= a && lon < b
// A plain name for open water
export function water(lon, lat) {
  if (lat > 66) return 'the Arctic Ocean'
  if (lat < -58) return 'the Southern Ocean'
  if (between(lon, -6, 36) && between(lat, 30, 46)) return 'the Mediterranean Sea'
  if (between(lon, 20, 120) && lat < (lon > 100 ? -8 : 30)) return 'the Indian Ocean'
  const west = lat > 9 ? (lat > 18 ? -100 : -84) : -70
  if (between(lon, west, lat < 0 ? 20 : 30)) return lat < 0 ? 'the South Atlantic' : 'the North Atlantic'
  return lat < 0 ? 'the South Pacific' : 'the North Pacific'
}

const tidy = (name) => name.replace(/\s*\(.*\)/, '').toLowerCase()
  .replace(/(^|[\s-])([a-z])/g, (_, gap, letter) => gap + letter.toUpperCase())
  .replace(/\b(Sl|Cz|Usa|Ers|Iss|Alos|Gsat|Smos|Smap|Swot|Saocom|Csg|Cbers|Gosat|Hysis|Theos|Saral|Acs|Xrism|Prsc|Cas|Irs|Gpm|Scd|Isis|Oao|Cbnt|Pars|Hxmt|Gslv|Spot|Co3d)(?=\b|\d)/g, (w) => w.toUpperCase())
  .replace(/\b\d+[a-z]\b|\b(ii|iii|eo\d|gw|dk|hd)\b/gi, (w) => w.toUpperCase())

const KNOWN = [
  [25544, 'International Space Station', 'A home and laboratory the size of a football field. People have lived on it without a break since 2000.'],
  [48274, 'Tiangong Space Station', 'China’s space station. Three people usually live on board.'],
  [20580, 'Hubble Space Telescope', 'A telescope in space since 1990. It looks out at galaxies, not down at us.'],
  [27386, 'Envisat', 'An eight tonne Earth observer that fell silent in 2012. It is still up there.'],
  [25994, 'Terra', 'It has photographed nearly the whole Earth every day or two since 2000.'],
  [27424, 'Aqua', 'It follows the water of the Earth: oceans, clouds, ice and rain.'],
]
const KINDS = [
  [/^LANDSAT/, 'It has one job: photograph all the land on Earth, again and again. The pictures are free for everyone.'],
  [/^SENTINEL/, 'One of Europe’s Sentinels. They watch land, sea and air, and share the results freely.'],
  [/^ICESAT/, 'It measures the height of ice with a laser.'],
  [/^SWOT/, 'It maps the height of almost all the water on Earth.'],
  [/^SMAP|^SMOS/, 'It measures how wet the soil is.'],
  [/^GOSAT|^MICROCARB/, 'It measures the greenhouse gases in the air.'],
  [/^SPACEMOBILE/, 'It carries a giant flat antenna that talks to ordinary phones, which makes it very bright.'],
  [/R\/B/, 'An empty rocket stage. It did its job, and now it just keeps circling.'],
]

export function describe(record, layer) {
  const known = KNOWN.find(([id]) => id === record.NORAD_CAT_ID)
  if (known) return { name: known[1], about: known[2] }
  const rocket = /R\/B/.test(record.OBJECT_NAME), kind = KINDS.find(([test]) => test.test(record.OBJECT_NAME))
  const name = rocket ? `${tidy(record.OBJECT_NAME.replace(/\s*R\/B.*/, ''))} rocket stage` : tidy(record.OBJECT_NAME)
  return { name, about: kind?.[1] ?? (layer === 'watch' ? 'A satellite that photographs or measures the Earth.' : 'Bright enough to see without a telescope, when it is lit and your sky is dark.') }
}
