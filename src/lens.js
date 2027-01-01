
import earthUrl from './earth.jpg'
// A round window on real NASA photos, following the ground under a satellite.
const BASE = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best'
const day = new Date(Date.now() - 36 * 3600000) // the newest day that is surely complete
export const PHOTO_DAY = day.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })
const stamp = day.toISOString().slice(0, 10)
const WIDE = 4 // the small window uses this level too, so it is usually here already
const LIVE = (z, x, y) => `${BASE}/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/${stamp}/GoogleMapsCompatible_Level9/${z}/${y}/${x}.jpg`
const CALM = (z, x, y) => `${BASE}/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/${z}/${y}/${x}.jpeg`

// A small picture of the whole Earth that comes with the page, so the window is never empty
const earth = new Image()
earth.src = earthUrl

const PAUSES = [1500, 4000, 10000, 30000] // wait a little longer after every failure, and never give up
const tiles = new Map()

// A photo from NASA. When it does not arrive, the cloudless map stands in while the photo is asked for again.
function load(entry, z, x, y, dark) {
  const ask = (url, keep, lost) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => keep(image)
    image.onerror = lost
    image.src = url(z, x, y)
  }
  const again = () => { setTimeout(() => { if (!entry.gone) load(entry, z, x, y, dark) }, PAUSES[Math.min(entry.tries++, PAUSES.length - 1)]) }
  ask(dark ? CALM : LIVE, (image) => { entry.image = image; entry.real = !dark }, () => {
    if (!dark && !entry.image) ask(CALM, (image) => { entry.image ??= image }, () => {})
    again()
  })
}
function tile(z, x, y, dark) {
  const key = `${z}/${x}/${y}/${dark}`
  let entry = tiles.get(key)
  if (entry) tiles.delete(key) // put it back at the end, so the tiles in use are the last to be dropped
  else load(entry = { image: null, real: false, tries: 0 }, z, x, y, dark)
  tiles.set(key, entry)
  if (tiles.size > 260) {
    const [oldest, old] = tiles.entries().next().value
    old.gone = true
    tiles.delete(oldest)
  }
  return entry
}

// In polar night a day photo is black, so use the cloudless map there
export const noSun = (lat, sunLat) => 90 - Math.abs(lat - sunLat) < 7

export class Lens {
  constructor(canvas, zoom) {
    this.canvas = canvas
    this.pen = canvas.getContext('2d')
    this.zoom = zoom
  }

  // Returns what can be seen: 'photo', 'loading', 'night' (the cloudless map, on purpose) or 'map' (it stands in for a photo)
  draw(lon, lat, sunLat, fast = false) {
    const { canvas, pen } = this, dpr = Math.min(devicePixelRatio, 2), css = canvas.clientWidth
    if (!css) return 'loading'
    const size = Math.round(css * dpr)
    if (canvas.width !== size) canvas.width = canvas.height = size
    const world = 256 * 2 ** this.zoom * dpr // width of the whole world in canvas pixels
    const bend = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180)
    const left = size / 2 - (lon / 360 + 0.5) * world, top = size / 2 - (0.5 - Math.log((1 + bend) / (1 - bend)) / (4 * Math.PI)) * world
    pen.fillStyle = '#16324a'
    pen.fillRect(0, 0, size, size)
    if (earth.complete && earth.naturalWidth) for (const turn of [-1, 0, 1]) pen.drawImage(earth, left + turn * world, top, world, world)

    // The wide photos first, the sharp ones on top. At ten minutes a second the sharp ones could never keep up.
    const sharp = Math.min(8, Math.round(this.zoom + (dpr > 1 ? 0.6 : 0))), levels = fast || sharp <= WIDE ? [Math.min(sharp, WIDE)] : [WIDE, sharp]
    let all = 0, shown = 0, photos = 0, nights = 0
    for (const z of levels) {
      const count = 2 ** z, side = world / count
      all = shown = photos = nights = 0
      for (let y = Math.max(0, Math.floor(-top / side)); y < count && top + y * side < size; y++) {
        const middle = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / count))) * 180) / Math.PI, dark = noSun(middle, sunLat)
        for (let x = Math.floor(-left / side); left + x * side < size; x++) {
          const { image, real } = tile(z, ((x % count) + count) % count, y, dark)
          all++
          if (dark) nights++
          if (!image) continue
          shown++
          if (real) photos++
          pen.drawImage(image, left + x * side, top + y * side, side + 1, side + 1)
        }
      }
    }
    if (nights > all / 2) return 'night'
    if (shown < all) return 'loading'
    return photos >= (all - nights) / 2 ? 'photo' : 'map'
  }
}
