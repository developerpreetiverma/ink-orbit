// A round window on real NASA photos, following the ground under a satellite.
const BASE = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best'
const day = new Date(Date.now() - 36 * 3600000) // the newest day that is surely complete
export const PHOTO_DAY = day.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })
const stamp = day.toISOString().slice(0, 10)
const LIVE = (z, x, y) => `${BASE}/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/${stamp}/GoogleMapsCompatible_Level9/${z}/${y}/${x}.jpg`
const CALM = (z, x, y) => `${BASE}/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/${z}/${y}/${x}.jpeg`

const tiles = new Map()
function tile(z, x, y, dark) {
  const key = `${z}/${x}/${y}/${dark}`
  let image = tiles.get(key)
  if (!image) {
    image = new Image()
    image.crossOrigin = 'anonymous'
    image.onerror = () => { if (!image.second && !dark) { image.second = true; image.src = CALM(z, x, y) } }
    image.src = (dark ? CALM : LIVE)(z, x, y)
    tiles.set(key, image)
    if (tiles.size > 260) tiles.delete(tiles.keys().next().value)
  }
  return image.complete && image.naturalWidth ? image : null
}

// In polar night a day photo is black, so use the cloudless map there
export const noSun = (lat, sunLat) => 90 - Math.abs(lat - sunLat) < 7

export class Lens {
  constructor(canvas, zoom) {
    this.canvas = canvas
    this.pen = canvas.getContext('2d')
    this.zoom = zoom
  }

  draw(lon, lat, sunLat) {
    const { canvas, pen } = this, dpr = Math.min(devicePixelRatio, 2), css = canvas.clientWidth
    if (!css) return
    const size = Math.round(css * dpr)
    if (canvas.width !== size) canvas.width = canvas.height = size
    const scale = 256 * 2 ** this.zoom * dpr // width of the whole world in canvas pixels
    const level = Math.min(8, Math.round(this.zoom + (dpr > 1 ? 0.6 : 0))), count = 2 ** level, side = scale / count
    const bend = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180)
    const cx = (lon / 360 + 0.5) * count, cy = (0.5 - Math.log((1 + bend) / (1 - bend)) / (4 * Math.PI)) * count
    const reach = size / 2 / side
    pen.fillStyle = '#16324a'
    pen.fillRect(0, 0, size, size)
    for (const coarse of [3, 0]) { // a rough picture first, then the sharp one over it
      const z = level - coarse, step = 2 ** coarse, all = 2 ** z
      for (let y = Math.floor((cy - reach) / step); y <= (cy + reach) / step; y++) {
        if (y < 0 || y >= all) continue
        const middle = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / all))) * 180 / Math.PI
        for (let x = Math.floor((cx - reach) / step); x <= (cx + reach) / step; x++) {
          const image = tile(z, ((x % all) + all) % all, y, noSun(middle, sunLat))
          if (image) pen.drawImage(image, size / 2 + (x * step - cx) * side, size / 2 + (y * step - cy) * side, side * step + 1, side * step + 1)
        }
      }
    }
  }
}
