// Draws the old map: water lines along the coast, hand coloured countries, names and a compass rose.
import { geoEquirectangular, geoPath, geoGraticule10, geoArea, geoCentroid, geoBounds, geoContains } from 'd3-geo'
import { feature, merge, mesh, neighbors } from 'topojson-client'
import world from 'world-atlas/countries-50m.json'
import { water } from './sky.js'

export const INK = '#16324a'
const SEA = '#e7eddd', PAPER = '#f4f1e2'
const TINTS = ['#e59e90', '#e8c368', '#a4c088', '#bda3cb', '#eeb07c', '#86b9b4']
const SEAS = [
  ['North Pacific', -158, 33, 74], ['Ocean', -158, 27, 60], ['South Pacific', -118, -22, 78], ['Ocean', -118, -28, 62],
  ['North', -42, 36, 58], ['Atlantic', -42, 31, 72], ['South', -14, -20, 58], ['Atlantic', -14, -25, 72],
  ['Indian Ocean', 80, -24, 78], ['Southern Ocean', 60, -58, 62], ['Southern Ocean', -130, -60, 62], ['Arctic Ocean', -150, 77, 50],
  ['Arabian Sea', 64, 14, 32], ['Bay of Bengal', 88.5, 13.5, 26], ['Tasman Sea', 160, -39, 34], ['Coral Sea', 156, -15, 32],
  ['Mediterranean Sea', 18.5, 35, 24], ['Caribbean Sea', -75, 15, 30], ['Bering Sea', -178, 58, 36], ['Philippine Sea', 134, 18, 34],
]
const SHORT = { 'United States of America': 'United States', 'Dem. Rep. Congo': 'Congo', 'Central African Rep.': 'Central Africa', 'W. Sahara': '' }

// Names as they are said in a sentence
const FULL = {
  'United States of America': 'the United States', 'United Kingdom': 'the United Kingdom', 'Dem. Rep. Congo': 'the Democratic Republic of the Congo',
  Congo: 'the Republic of the Congo', 'Central African Rep.': 'the Central African Republic', 'W. Sahara': 'Western Sahara', 'S. Sudan': 'South Sudan',
  'Dominican Rep.': 'the Dominican Republic', 'Bosnia and Herz.': 'Bosnia and Herzegovina', 'Eq. Guinea': 'Equatorial Guinea', 'Solomon Is.': 'the Solomon Islands',
  'Falkland Is.': 'the Falkland Islands', 'Marshall Is.': 'the Marshall Islands', 'Cook Is.': 'the Cook Islands', 'Faeroe Is.': 'the Faroe Islands',
  'Fr. Polynesia': 'French Polynesia', 'N. Cyprus': 'Northern Cyprus', 'Fr. S. Antarctic Lands': 'the French Southern Lands', Netherlands: 'the Netherlands',
  Philippines: 'the Philippines', 'United Arab Emirates': 'the United Arab Emirates', Bahamas: 'the Bahamas', Maldives: 'the Maldives', Gambia: 'the Gambia',
}

const countries = feature(world, world.objects.countries).features
const boxes = countries.map(geoBounds)

const inside = (i, lon, lat) => {
  const [[west, south], [east, north]] = boxes[i]
  return lat >= south && lat <= north && (west <= east ? lon >= west && lon <= east : lon >= west || lon <= east) && geoContains(countries[i], [lon, lat])
}

// The country or sea under a point: its name, and a way to ask if another point belongs to it too
export function region(lon, lat) {
  const i = countries.findIndex((_, n) => inside(n, lon, lat)), name = countries[i]?.properties.name
  if (i >= 0) return { name: FULL[name] ?? name, has: (x, y) => inside(i, x, y) }
  const sea = water(lon, lat)
  return { name: sea, has: (x, y) => water(x, y) === sea && !countries.some((_, n) => inside(n, x, y)) }
}
export const placeName = (lon, lat) => region(lon, lat).name

// Neighbours never share a colour
function colours() {
  const near = neighbors(world.objects.countries.geometries), picked = []
  near.forEach((list, i) => {
    const used = list.map((n) => picked[n])
    const free = TINTS.map((_, c) => (c + i) % TINTS.length).filter((c) => !used.includes(c))
    picked[i] = free[0] ?? i % TINTS.length
  })
  return picked.map((c) => TINTS[c])
}

const biggest = ({ geometry }) => (geometry.type === 'Polygon' ? geometry : {
  type: 'Polygon',
  coordinates: geometry.coordinates.reduce((a, b) => (geoArea({ type: 'Polygon', coordinates: b }) > geoArea({ type: 'Polygon', coordinates: a }) ? b : a)),
})

export function drawAtlas(wide) {
  const canvas = Object.assign(document.createElement('canvas'), { width: wide, height: wide / 2 })
  const pen = canvas.getContext('2d'), k = wide / 8192
  const project = geoEquirectangular().scale(wide / 2 / Math.PI).translate([wide / 2, wide / 4]).precision(0.1)
  const path = geoPath(project, pen)
  const trace = (shape) => { pen.beginPath(); path(shape) }
  const stroke = (shape, width, colour) => { trace(shape); pen.lineWidth = width * k; pen.strokeStyle = colour; pen.stroke() }
  const land = merge(world, world.objects.countries.geometries), borders = mesh(world, world.objects.countries, (a, b) => a !== b)
  pen.lineJoin = 'round'

  pen.fillStyle = SEA
  pen.fillRect(0, 0, wide, wide / 2)
  stroke(geoGraticule10(), 1.6, 'rgba(22, 50, 74, .2)')
  rose(pen, project([-132, 4]), 150 * k, k)
  rose(pen, project([72, -42]), 110 * k, k)

  // Water lines: wide strokes of ink, each one covered by a slightly narrower stroke of sea
  for (const [reach, strength] of [[62, 0.16], [44, 0.26], [29, 0.38], [16, 0.55]]) {
    stroke(land, reach, `rgba(40, 92, 112, ${strength})`)
    stroke(land, reach - 3.6, '#dce7da')
  }

  const tints = colours()
  countries.forEach((country, i) => {
    const empty = country.properties.name === 'Antarctica'
    pen.save()
    trace(country)
    pen.fillStyle = PAPER
    pen.fill()
    pen.clip()
    if (!empty) {
      pen.fillStyle = tints[i]
      pen.globalAlpha = 0.42
      pen.fill()
      // The brush was pressed harder along the border
      for (const [width, alpha] of [[40, 0.2], [24, 0.3], [11, 0.5]]) {
        pen.globalAlpha = alpha
        pen.lineWidth = width * k
        pen.strokeStyle = tints[i]
        pen.stroke()
      }
    }
    pen.restore()
  })
  pen.setLineDash([7 * k, 4 * k])
  stroke(borders, 1.8, 'rgba(22, 50, 74, .62)')
  pen.setLineDash([])
  stroke(land, 2.7, INK)

  const write = (text, lon, lat, size, style, gap, colour) => {
    const [x, y] = project([lon, lat])
    pen.save()
    pen.translate(x, y)
    pen.scale(1 / Math.cos((lat * Math.PI) / 180), 1) // undo the stretch the map gets near the poles
    pen.font = `${style} ${size * k}px "IM Fell DW Pica", serif`
    pen.letterSpacing = `${gap * size * k}px`
    pen.textAlign = 'center'
    pen.textBaseline = 'middle'
    pen.fillStyle = colour
    pen.fillText(text, (gap * size * k) / 2, 0)
    pen.restore()
  }
  for (const [text, lon, lat, size] of SEAS) write(text, lon, lat, size, 'italic', 0.1, 'rgba(28, 74, 98, .82)')
  for (const country of countries) {
    const main = biggest(country), name = SHORT[country.properties.name] ?? country.properties.name
    const area = geoArea(main), [lon, lat] = geoCentroid(main), [[west], [east]] = geoBounds(main)
    if (!name || area < 0.0016 || Math.abs(lat) > 78) continue
    const room = ((east - west + 360) % 360) * Math.cos((lat * Math.PI) / 180) * (wide / 360) * 0.66
    pen.letterSpacing = '0px'
    pen.font = `${100}px "IM Fell DW Pica", serif`
    const size = Math.min(64, 13 + Math.sqrt(area) * 165, (room / k / pen.measureText(name).width) * 92)
    if (size > 12) write(name, lon, lat, size, '', size > 34 ? 0.08 : 0.02, INK)
  }
  return canvas
}

function rose(pen, [x, y], r, k) {
  pen.save()
  pen.translate(x, y)
  pen.strokeStyle = 'rgba(22, 50, 74, .2)'
  pen.lineWidth = 1.4 * k
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2
    pen.beginPath()
    pen.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    pen.lineTo(Math.cos(a) * r * 2.1, Math.sin(a) * r * 2.1)
    pen.stroke()
  }
  pen.strokeStyle = pen.fillStyle = 'rgba(22, 50, 74, .72)'
  for (const ring of [0.78, 0.84]) { pen.beginPath(); pen.arc(0, 0, r * ring, 0, 7); pen.stroke() }
  // Small points first, the four great winds on top
  const points = Array.from({ length: 16 }, (_, i) => ({ turn: i * (Math.PI / 8), long: i % 4 === 0 ? 1 : i % 2 === 0 ? 0.74 : 0.5 }))
  for (const { turn, long: part } of points.sort((a, b) => a.long - b.long)) {
    const long = part * r, waist = r * 0.11
    pen.save()
    pen.rotate(turn)
    for (const side of [-1, 1]) {
      pen.beginPath()
      pen.moveTo(0, -long)
      pen.lineTo(side * waist, -waist * 1.5)
      pen.lineTo(0, 0)
      pen.closePath()
      pen.fillStyle = side > 0 ? 'rgba(22, 50, 74, .85)' : '#f4f1e2'
      pen.fill()
      pen.stroke()
    }
    pen.restore()
  }
  pen.restore()
}
