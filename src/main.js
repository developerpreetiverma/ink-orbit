import './style.css'
import { Scene } from './scene.js'
import { Lens, PHOTO_DAY } from './lens.js'
import { Tape, LIMIT } from './tape.js'
import { drawAtlas, placeName, region } from './atlas.js'
import { loadSatellites, loadQuakes, loadEvents } from './data.js'
import { toPlace, sun, lit, passes, above, nextAbove, speed, period } from './sky.js'

const $ = (id) => document.getElementById(id)
const make = (tag, props, ...kids) => { const node = Object.assign(document.createElement(tag), props); node.append(...kids); return node }
const whole = (n) => Math.round(n).toLocaleString('en')

const calm = matchMedia('(prefers-reduced-motion: reduce)')
const narrow = matchMedia('(max-width: 820px) and (orientation: portrait)')
const RATES = [[1, 'Real time'], [60, 'One minute a second'], [600, 'Ten minutes a second']]
const LAYERS = [
  ['home', 'Space stations', 'people on board'],
  ['bright', 'Bright satellites', 'you can see these at night'],
  ['watch', 'Earth watchers', 'they photograph or measure us'],
  ['quake', 'Earthquakes', 'in the last day'],
  ['event', 'Volcanoes and wildfires', 'happening now'],
]
const state = { shift: 0, rate: 1, chosen: null, follow: false, pin: null, idle: true, looking: false }
const clock = () => Date.now() + state.shift

// The free part of the page, where the globe goes
function area() {
  const w = innerWidth, h = innerHeight, tape = h < 560 ? 54 : 76
  if (narrow.matches) {
    const top = document.querySelector('header').getBoundingClientRect().bottom + 8, floor = state.chosen ? $('card').getBoundingClientRect().top : $('key').getBoundingClientRect().top
    return { x: w / 2, y: (top + floor) / 2, r: Math.max(70, Math.min((w / 2) * 0.86, (floor - top) * 0.44)) }
  }
  const left = $('key').getBoundingClientRect().right + 20, right = state.chosen ? w - $('card').getBoundingClientRect().left + 10 : 20
  return { x: left + (w - left - right) / 2, y: (h - tape) / 2 + 6, r: Math.min((w - left - right) / 2, (h - tape) / 2) * 0.69 }
}

const scene = new Scene($('globe'), area, calm.matches)
calm.addEventListener('change', () => { scene.calm = calm.matches })
const small = new Lens($('lens').firstChild, 3.4), large = new Lens($('glass').firstChild, 5.3)
const tape = new Tape($('tape'), (ms) => { setShift(state.shift + ms) })

// Time
function setShift(ms) {
  state.shift = Math.max(-LIMIT, Math.min(LIMIT, ms))
  $('now').hidden = Math.abs(state.shift) < 1000
}
function setRate(rate) {
  state.rate = rate
  for (const button of $('rates').children) button.setAttribute('aria-pressed', Number(button.value) === rate)
  $('eye-faster').textContent = rate > 1 ? 'Slow down' : 'Go faster'
}
for (const [rate, label] of RATES) $('rates').append(make('button', { value: rate, textContent: label, onclick: () => setRate(rate) }))
$('now').onclick = () => { setShift(0); setRate(1) }
setRate(1)
setShift(0)

// The list of what is on the map
const counts = {}
for (const [layer, title, note] of LAYERS) {
  const box = make('input', { type: 'checkbox', checked: true, onchange: () => { scene.shown[layer] = box.checked } })
  counts[layer] = make('b', { textContent: '' })
  $('layers').append(make('li', {}, make('label', { className: layer }, box, make('i'), make('span', {}, title, make('small', { textContent: note })), counts[layer])))
}

// Choosing something
function choose(item) {
  state.chosen = item
  state.follow = Boolean(item?.orbit)
  state.idle = false
  $('card').hidden = !item
  document.body.classList.toggle('chosen', Boolean(item))
  scene.setPath(item?.orbit ? item : null, clock())
  scene.soft = 3
  if (!item) { scene.goal.zoom = Math.min(scene.goal.zoom, 1.4); $('mark').hidden = true; return }
  const satellite = Boolean(item.orbit)
  $('card').classList.toggle('ground', !satellite)
  $('title').textContent = satellite || item.layer === 'event' ? item.name : `Magnitude ${item.size.toFixed(1)}`
  $('about').textContent = satellite ? item.about : item.layer === 'quake' ? item.name : { volcano: 'A volcano that is awake.', fire: 'A wildfire that is still burning.', storm: 'A storm that is still turning.', ice: 'A giant piece of ice, drifting.' }[item.kind]
  $('look').hidden = $('lens').hidden = !satellite
  if (satellite) scene.goal.zoom = Math.max(narrow.matches ? 1 : 1.25, Math.min(1.7, scene.goal.zoom))
  else Object.assign(scene.goal, { lon: item.lon, lat: item.lat, zoom: Math.max(scene.goal.zoom, 1.8) })
  $('mark').lastChild.textContent = satellite ? item.name : ''
  facts()
  nextPass()
}

const when = (ms) => {
  const date = new Date(ms), days = Math.round((new Date(ms).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000)
  const day = { '-1': 'yesterday', 0: 'today', 1: 'tomorrow' }[days] ?? date.toLocaleDateString('en', { weekday: 'long' })
  return `${day} at ${date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
}
function facts() {
  const item = state.chosen
  if (!item) return
  let rows
  if (item.orbit) {
    if (!item.point) return
    const ms = clock(), { lon, lat, height } = toPlace(item.point), over = placeName(lon, lat), fast = speed(item.orbit, ms)
    rows = [['Above', over], ['Height', `${whole(height)} km`], ['Speed', `${whole(fast * 3600)} km/h`], ['One lap', `${whole(period(item.orbit))} minutes`], ['Light', lit(item.point, sun(ms)) ? 'In sunlight' : 'In the shadow of the Earth']]
    $('eye-place').textContent = `Passing over ${over}`
    $('eye-facts').textContent = `${whole(height)} km up, moving at ${fast.toFixed(1)} km every second`
  } else {
    rows = [[item.layer === 'quake' ? 'It shook' : 'Last report', item.layer === 'quake' ? when(item.at) : new Date(item.at).toLocaleDateString([], { day: 'numeric', month: 'long' })]]
    if (item.layer === 'quake') rows.push(['Depth', `${whole(item.deep)} km`])
  }
  const list = $('facts')
  if (list.children.length !== rows.length) list.replaceChildren(...rows.map(() => make('div', {}, make('dt'), make('dd'))))
  rows.forEach(([name, text], i) => { list.children[i].firstChild.textContent = name; list.children[i].lastChild.textContent = text })
}

function nextPass() {
  const { chosen, pin } = state
  if (!chosen?.orbit) { $('pass').textContent = ''; return }
  if (!pin) { $('pass').textContent = 'Click your town on the map, and I will tell you when to look up.'; return }
  const all = passes(chosen.orbit, pin, Date.now()), seen = all.find((p) => p.seen)
  $('pass').textContent = seen
    ? `Look up from your pin ${when(seen.ms)}. It will be ${seen.high > 65 ? 'almost overhead' : `in the ${seen.wind}`}, bright against a dark sky.`
    : all.length ? `It next passes your pin ${when(all[0].ms)}, but you will not be able to see it in the next two days.` : 'It does not pass over your pin in the next two days.'
}

// On phones the paper behind the title is as tall as the title
const head = () => document.documentElement.style.setProperty('--head', `${document.querySelector('header').getBoundingClientRect().bottom}px`)

// What is above the country or sea of the pin, right now
let coming = null, said = ''
function here() {
  if (!state.pin || !scene.satellites.length) return
  const ms = clock(), area = state.pin.area, list = scene.satellites.filter((s) => scene.shown[s.layer]), over = above(list, area.has, ms)
  scene.over = new Set(over)
  const key = `${area.name} ${Object.values(scene.shown)}`
  if (coming?.key !== key || ms < coming.from || ms >= coming.until) {
    const next = nextAbove(list, area.has, ms)
    coming = { key, from: ms, until: next?.ms ?? ms + 3600000, next }
  }
  const { next } = coming, wait = next && Math.max(1, Math.round((next.ms - ms) / 60000))
  const text = `${area.name}|${over.map((s) => s.id)}|${next?.satellite.id}|${wait}`
  if (text === said) return
  said = text
  const link = (s) => make('button', { textContent: s.name, onclick: () => choose(s) })
  const names = make('span', {}, ...over.slice(0, 3).flatMap((s, i) => [i ? ', ' : ': ', link(s)]), over.length > 3 ? ` and ${over.length - 3} more` : '')
  $('here').replaceChildren(make('b', { textContent: `${over.length || 'None'} over ${area.name} now` }), names, '. ',
    ...(next ? ['Next: ', link(next.satellite), wait === 1 ? ' in a minute.' : ` in ${wait} minutes.`] : ['No other one comes in the next two hours.']))
  $('hint').textContent = state.chosen ? $('hint').textContent : `Satellites float high above the map, so they can look shifted to one side. The red dots show the exact spots below them.`
  $('status').hidden = true
  $('here').hidden = false
  document.body.classList.add('pinned')
  head()
}

const PHOTO = {
  loading: 'Getting the NASA photo of this place. It can take a few seconds.',
  photo: `The ground is a real NASA photo from ${PHOTO_DAY}, clouds and all.`,
  night: 'The sun hardly rises here in this season, so this is NASA’s cloudless map.',
  map: 'The newest photo has not arrived, so this is NASA’s cloudless map. I keep trying.',
}
$('shut').onclick = () => choose(null)
function look(open) {
  state.looking = open
  $('eye').hidden = !open
  for (const part of document.querySelectorAll('header, #key, #card, footer, #globe')) part.inert = open
  if (open) {
    $('eye-title').textContent = state.chosen.name
    $('eye-photo').textContent = PHOTO.loading
    facts()
    $('eye-shut').focus()
  } else $('look').focus()
}
$('look').onclick = $('lens').onclick = () => look(true)
$('eye-shut').onclick = () => look(false)
$('eye-faster').onclick = () => setRate(state.rate > 1 ? 1 : 60)
addEventListener('keydown', (e) => { if (e.key === 'Escape') state.looking ? look(false) : choose(null) })

// Turning, zooming and clicking the globe
const globe = $('globe'), fingers = new Map()
let moved = 0, spread = 0
const zoom = (times) => { state.idle = false; scene.soft = 9; scene.goal.zoom = Math.max(0.6, Math.min(3.8, scene.goal.zoom * times)) }
const turn = (dx, dy) => {
  state.idle = state.follow = false
  scene.soft = 14
  scene.goal.lon -= dx * scene.grip
  scene.goal.lat = Math.max(-85, Math.min(85, scene.goal.lat + dy * scene.grip))
}
globe.addEventListener('pointerdown', (e) => { globe.setPointerCapture(e.pointerId); fingers.set(e.pointerId, e); if (fingers.size === 1) moved = 0; spread = 0 })
globe.addEventListener('pointermove', (e) => {
  const before = fingers.get(e.pointerId)
  if (!before) {
    const item = scene.size && scene.pick(e.clientX, e.clientY)
    $('tip').hidden = !item || item === state.chosen
    globe.style.cursor = item ? 'pointer' : 'grab'
    if (item) { $('tip').textContent = item.layer === 'quake' ? `Magnitude ${item.size.toFixed(1)}` : item.name; $('tip').style.translate = `${Math.min(e.clientX + 14, innerWidth - 200)}px ${e.clientY - 38}px` }
    return
  }
  fingers.set(e.pointerId, e)
  if (fingers.size === 2) {
    const [a, b] = [...fingers.values()], now = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
    if (spread) zoom(now / spread)
    spread = now
    moved = 99
    return
  }
  moved += Math.abs(e.clientX - before.clientX) + Math.abs(e.clientY - before.clientY)
  if (moved > 6) { $('tip').hidden = true; turn(e.clientX - before.clientX, e.clientY - before.clientY) }
})
globe.addEventListener('pointerup', (e) => {
  if (!fingers.delete(e.pointerId) || moved > 6) return
  const item = scene.pick(e.clientX, e.clientY, e.pointerType === 'mouse' ? 14 : 19)
  if (item) { $('tip').hidden = true; return choose(item) }
  const place = scene.placeAt(e.clientX, e.clientY)
  if (!place) return
  state.pin = { ...place, area: region(place.lon, place.lat) }
  state.idle = false
  scene.setPin(place)
  here()
  if (state.chosen) nextPass()
})
globe.addEventListener('pointercancel', (e) => fingers.delete(e.pointerId))
globe.addEventListener('pointerleave', () => { $('tip').hidden = true })
globe.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016))) }, { passive: false })
globe.addEventListener('keydown', (e) => {
  const way = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key]
  if (way) { e.preventDefault(); turn(...way) } else if ('+='.includes(e.key)) zoom(1.25)
  else if (e.key === '-') zoom(0.8)
})

// Start: the map first, then the live things as they arrive
scene.resize()
addEventListener('resize', () => { scene.resize(); head() })
let last = performance.now(), second = 0
scene.renderer.setAnimationLoop((real) => {
  const step = Math.min(0.1, Math.max(0, (real - last) / 1000))
  last = real
  if (state.rate > 1) {
    setShift(state.shift + step * 1000 * (state.rate - 1))
    if (state.shift >= LIMIT) setRate(1)
  }
  const ms = clock(), { chosen } = state
  if (state.idle && !calm.matches) scene.goal.lon -= step * 2.2
  if (state.follow && chosen.point) {
    const { lon, lat } = toPlace(chosen.point)
    scene.goal.lon = lon - 14 / scene.goal.zoom
    scene.goal.lat = Math.max(-80, Math.min(80, lat - 12 / scene.goal.zoom))
  }
  scene.tick(step, ms, real)
  tape.draw(ms, Date.now())
  if (chosen) {
    const at = chosen.point && scene.project(chosen.point)
    $('mark').hidden = !at || !chosen.orbit
    if (at) $('mark').style.translate = `${at.x}px ${at.y}px`
  }
  if (chosen?.orbit && chosen.point) {
    const { lon, lat } = toPlace(chosen.point), sunLat = toPlace(sun(ms)).lat;
    const seen = (state.looking ? large : small).draw(lon, lat, sunLat, state.rate > 60)
    if (state.looking && $('eye-photo').textContent !== PHOTO[seen]) $('eye-photo').textContent = PHOTO[seen]
  }
  if (real - second > (state.rate > 1 ? 250 : 1000)) {
    second = real
    facts()
    here()
    $('tape').setAttribute('aria-valuenow', Math.round(state.shift / 60000))
    $('tape').setAttribute('aria-valuetext', when(ms))
  }
})

await Promise.allSettled([document.fonts.load('40px "IM Fell DW Pica"'), document.fonts.load('italic 40px "IM Fell DW Pica"')])
setTimeout(() => scene.setAtlas(drawAtlas(Math.min(scene.renderer.capabilities.maxTextureSize, narrow.matches ? 4096 : 8192))), 30)

const count = (layer, n) => { counts[layer].textContent = n }
loadSatellites().then(({ satellites, at, old }) => {
  scene.setSatellites(satellites)
  for (const layer of ['home', 'bright', 'watch']) count(layer, satellites.filter((s) => s.layer === layer).length)
  $('status').textContent = old
    ? `The live list did not answer, so these orbits are from ${new Date(at).toLocaleDateString([], { day: 'numeric', month: 'long' })}.`
    : `${satellites.length} chosen from more than 11,000, in their real places.`
  const names = new Map(satellites.map((s) => [s.name.toLowerCase(), s]))
  $('names').append(...[...names.values()].map((s) => make('option', { value: s.name })))
  const search = (strict) => {
    const text = $('name').value.trim().toLowerCase()
    const found = names.get(text) ?? (strict || text.length < 2 ? null : [...names].find(([name]) => name.includes(text))?.[1])
    if (found) { choose(found); $('name').value = ''; $('name').blur() } else if (!strict) $('hint').textContent = 'No satellite with that name on this map.'
  }
  $('name').oninput = () => search(true)
  $('find').onsubmit = (e) => { e.preventDefault(); search(false) }
  for (const [id, label] of [[25544, 'Space Station'], [20580, 'Hubble'], [49260, 'Landsat 9']]) {
    const s = satellites.find((one) => one.id === id)
    if (s) $('famous').append(make('li', {}, make('button', { textContent: label, onclick: () => choose(s) })))
  }
}).catch(() => { $('status').textContent = 'The satellites could not be loaded. Please reload the page.' })
loadQuakes().then((list) => { scene.setQuakes(list); count('quake', list.length) }).catch(() => count('quake', 'not available'))
loadEvents().then((list) => { scene.setEvents(list); count('event', list.length) }).catch(() => count('event', 'not available'))
$('find').onsubmit = (e) => e.preventDefault()
