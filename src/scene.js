// Everything that is drawn in 3D: the globe, the satellites with their trails, and the marks on the ground.
import * as THREE from 'three'
import { Line2 } from 'three/addons/lines/Line2.js'
import { LineGeometry } from 'three/addons/lines/LineGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import { where, toPoint, toPlace, sun, period } from './sky.js'

const TRAIL = 11, STEP = 24000 // points in a trail, and the time between them
const COLOUR = { home: '#c8402a', bright: '#16324a', watch: '#0a6c6c' }
const SIZE = { home: 30, bright: 14, watch: 13 }
const raw = (hex) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace) // colours used exactly as typed

const GLOBE = {
  vertexShader: `varying vec2 vUv; varying vec3 vN, vView;
    void main() { vUv = uv; vN = position; vec4 p = modelMatrix * vec4(position, 1.); vView = cameraPosition - p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
  fragmentShader: /* glsl */ `
    precision highp float; varying vec2 vUv; varying vec3 vN, vView;
    uniform sampler2D uMap; uniform vec3 uSun; uniform float uLines, uBlend, uReady;
    float engrave(float s, float width) { float w = fwidth(s) * 1.1; return 1. - smoothstep(width - w, width + w, abs(fract(s) - .5) * 2.); }
    void main() {
      vec3 n = normalize(vN); float facing = dot(n, normalize(vView));
      vec3 c = mix(vec3(.906, .929, .867), texture2D(uMap, vUv).rgb, uReady);
      float day = dot(n, uSun);
      float night = smoothstep(.06, -.34, day);
      // Night is shaded like an engraving: lines that grow thicker as it gets darker
      float s = asin(clamp(dot(n, normalize(vec3(.28, .93, .24))), -1., 1.)) * uLines;
      float lines = max(engrave(s, night * .62), engrave(s * 2., night * .62) * uBlend);
      c *= mix(vec3(1.), vec3(.64, .72, .82), night);
      c = mix(c, vec3(.086, .196, .29), lines * .5 * smoothstep(0., .25, night));
      float dusk = smoothstep(.09, .0, abs(day - .0)) * .22;
      c = mix(c, vec3(.93, .66, .45), dusk * (1. - night));
      c *= .95 + .07 * smoothstep(0., .8, facing);
      c = mix(c, vec3(.086, .196, .29), smoothstep(.34, .0, facing) * .42);
      gl_FragColor = vec4(c, 1.);
    }`,
}

const RING = /* glsl */ `
  precision highp float; varying vec2 vAt;
  float tick(float a, float every, float inner, float outer, float r, float w) {
    float d = abs(fract(a / every + .5) - .5) * every * r; // distance along the circle
    return (1. - smoothstep(w * .5, w * 1.6, d)) * step(inner, r) * step(r, outer);
  }
  void main() {
    float r = length(vAt), a = atan(vAt.y, vAt.x), w = fwidth(r) * .8, u = 3.14159265 / 180., ink = 0.;
    for (int i = 0; i < 3; i++) { float R = i == 0 ? 1.34 : i == 1 ? 1.395 : 1.41; ink = max(ink, 1. - smoothstep(w * .5, w * 1.7, abs(r - R))); }
    ink = max(ink, tick(a, u * 2., 1.375, 1.395, r, w));
    ink = max(ink, tick(a, u * 10., 1.34, 1.395, r, w));
    float shade = exp(-max(r - 1., 0.) * 9.) * .2;
    float band = step(1.34, r) * step(r, 1.395) * .1;
    gl_FragColor = vec4(.086, .196, .29, max(max(ink * .55, band), shade));
  }`

// Small drawings, all in one picture: star, watcher, station, volcano, fire, storm, ice, foot of a line
function drawings() {
  const S = 128, kinds = ['star', 'eye', 'station', 'volcano', 'fire', 'storm', 'ice', 'foot']
  const canvas = Object.assign(document.createElement('canvas'), { width: S * 8, height: S }), pen = canvas.getContext('2d')
  const shape = (i, draw) => { pen.save(); pen.translate(S * i + S / 2, S / 2); pen.lineJoin = pen.lineCap = 'round'; draw(); pen.restore() }
  const paint = (fill, line = 7) => { pen.lineWidth = line * 2; pen.strokeStyle = '#f4f1e2'; pen.stroke(); pen.fillStyle = fill; pen.fill() }
  shape(0, () => {
    pen.beginPath()
    for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, r = i % 2 ? 15 : i % 4 ? 30 : 54; pen.lineTo(Math.cos(a) * r, Math.sin(a) * r) }
    pen.closePath()
    paint(COLOUR.bright, 6)
  })
  shape(1, () => {
    pen.beginPath(); pen.arc(0, 0, 40, 0, 7); paint(COLOUR.watch, 9)
    pen.beginPath(); pen.arc(0, 0, 17, 0, 7); pen.fillStyle = '#f4f1e2'; pen.fill()
  })
  shape(2, () => {
    // A small station: a beam, a body and eight sun panels
    const parts = () => {
      pen.beginPath()
      pen.rect(-54, -3, 108, 6)
      for (const x of [-54, -32, 20, 42]) { pen.rect(x, -38, 12, 31); pen.rect(x, 7, 12, 31) }
      pen.roundRect(-9, -26, 18, 52, 7)
    }
    pen.rotate(-0.5)
    parts(); pen.lineWidth = 15; pen.strokeStyle = '#f4f1e2'; pen.stroke()
    parts(); pen.fillStyle = COLOUR.home; pen.fill()
    pen.fillStyle = '#f4f1e2'
    for (const x of [-54, -32, 20, 42]) for (const y of [-28, -18, 16, 26]) pen.fillRect(x + 1, y, 10, 2)
  })
  shape(3, () => {
    pen.beginPath(); pen.moveTo(-46, 36); pen.quadraticCurveTo(-20, 16, -13, -16); pen.lineTo(-4, -8); pen.lineTo(5, -16); pen.lineTo(13, -16); pen.quadraticCurveTo(20, 16, 46, 36); pen.closePath()
    paint('#9c3423')
    pen.beginPath(); pen.moveTo(0, -24); pen.bezierCurveTo(-14, -34, 10, -40, -3, -54); pen.lineWidth = 7; pen.strokeStyle = '#9c3423'; pen.stroke()
  })
  shape(4, () => {
    pen.beginPath(); pen.moveTo(0, 42); pen.bezierCurveTo(-44, 42, -38, 2, -14, -16); pen.bezierCurveTo(-12, -4, -6, -2, -2, -6); pen.bezierCurveTo(-8, -26, 2, -42, 12, -50); pen.bezierCurveTo(10, -28, 38, -14, 32, 16); pen.bezierCurveTo(30, 34, 16, 42, 0, 42); pen.closePath()
    paint('#d5702a')
  })
  shape(5, () => {
    pen.beginPath(); pen.arc(0, 0, 15, 0, 7)
    for (const t of [0, Math.PI]) { pen.moveTo(Math.cos(t) * 15, Math.sin(t) * 15); for (let i = 1; i < 14; i++) { const a = t + i * 0.16, r = 15 + i * 2.6; pen.lineTo(Math.cos(a) * r, Math.sin(a) * r) } }
    pen.lineWidth = 20; pen.strokeStyle = '#f4f1e2'; pen.stroke(); pen.lineWidth = 9; pen.strokeStyle = '#5b4a86'; pen.stroke()
  })
  shape(6, () => { pen.beginPath(); pen.moveTo(-42, 30); pen.lineTo(-20, -20); pen.lineTo(-4, -4); pen.lineTo(12, -40); pen.lineTo(42, 30); pen.closePath(); paint('#4d8fa8') })
  shape(7, () => { pen.beginPath(); pen.arc(0, 0, 34, 0, 7); paint(COLOUR.home, 11) })
  const map = new THREE.CanvasTexture(canvas)
  map.flipY = false
  return { map, index: Object.fromEntries(kinds.map((k, i) => [k, i])) }
}

const MARKS = {
  vertexShader: `attribute float aKind, aSize, aShow; uniform float uDpr; varying float vKind, vShow;
    void main() { vKind = aKind; vShow = aShow; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = aSize * uDpr * step(.01, aShow); }`,
  fragmentShader: `precision highp float; uniform sampler2D uArt; varying float vKind, vShow;
    void main() { vec4 c = texture2D(uArt, vec2((vKind + gl_PointCoord.x) / 8., gl_PointCoord.y)); if (c.a * vShow < .02) discard; gl_FragColor = vec4(c.rgb, c.a * vShow); }`,
}

export class Scene {
  constructor(canvas, area, calm) {
    Object.assign(this, { area, calm, satellites: [], ground: [], quakes: [], shown: { home: true, bright: true, watch: true, quake: true, event: true } })
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    this.renderer.setClearColor(0, 0)
    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(26, 1, 0.05, 60)
    this.view = { lon: 40, lat: 24, zoom: 1 }
    this.goal = { ...this.view }
    this.art = drawings()
    const ball = new THREE.ShaderMaterial({ ...GLOBE, uniforms: { uMap: { value: null }, uSun: { value: new THREE.Vector3(1, 0, 0) }, uLines: { value: 60 }, uBlend: { value: 0 }, uReady: { value: 0 } } })
    this.globe = new THREE.Mesh(new THREE.SphereGeometry(1, 160, 96), ball)
    this.scene.add(this.globe)
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, fragmentShader: RING,
      vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    }))
    this.ring.renderOrder = -1
    this.scene.add(this.ring)
    this.orbitLine = this.fat(COLOUR.home, 1.7)
    this.groundLine = this.fat('#16324a', 1.3, true)
    this.plumb = this.fat(COLOUR.home, 1.2)
    this.pin = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.05, 20).translate(0, -0.025, 0).rotateX(Math.PI).translate(0, 0, 0), new THREE.MeshBasicMaterial({ color: COLOUR.home }))
    this.pin.add(new THREE.Mesh(new THREE.SphereGeometry(0.014, 20, 14).translate(0, 0.052, 0), new THREE.MeshBasicMaterial({ color: COLOUR.home })))
    this.pin.visible = false
    this.scene.add(this.pin)
  }

  fat(colour, width, dashed = false) {
    const line = new Line2(new LineGeometry(), new LineMaterial({ color: colour, linewidth: width, transparent: true, dashed, dashSize: 0.012, gapSize: 0.012 }))
    line.visible = false
    line.frustumCulled = false
    this.scene.add(line)
    return line
  }

  setAtlas(canvas) {
    const map = new THREE.CanvasTexture(canvas)
    map.wrapS = THREE.RepeatWrapping
    map.anisotropy = this.renderer.capabilities.getMaxAnisotropy()
    this.globe.material.uniforms.uMap.value = map
    this.renderer.initTexture(map)
    this.arrived = performance.now()
  }

  points(list, kind, size) {
    const n = list.length, geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    geometry.setAttribute('aKind', new THREE.BufferAttribute(Float32Array.from(list, (m) => this.art.index[kind(m)]), 1))
    geometry.setAttribute('aSize', new THREE.BufferAttribute(Float32Array.from(list, size), 1))
    geometry.setAttribute('aShow', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1))
    const mesh = new THREE.Points(geometry, new THREE.ShaderMaterial({ ...MARKS, transparent: true, depthWrite: false, uniforms: { uArt: { value: this.art.map }, uDpr: { value: 1 } } }))
    mesh.frustumCulled = false
    this.scene.add(mesh)
    return mesh
  }

  setSatellites(list) {
    this.satellites = list
    this.dots = this.points(list, (s) => ({ home: 'station', bright: 'star', watch: 'eye' })[s.layer], (s) => SIZE[s.layer])
    this.dots.renderOrder = 6
    // Lines from the satellites above the pinned country down to the ground, with a dot where each one lands
    this.drops = new LineSegments2(new LineSegmentsGeometry(), new LineMaterial({ color: '#f4f1e2', linewidth: 1.6, transparent: true, opacity: 0.9 }))
    this.feet = this.points(list, () => 'foot', () => 0)
    this.drops.frustumCulled = this.drops.visible = false
    this.drops.renderOrder = 4
    this.feet.renderOrder = 5
    this.scene.add(this.drops)
    const parts = (TRAIL - 1) * 2, n = list.length * parts
    const geometry = new THREE.BufferGeometry(), fade = new Float32Array(n), ink = new Float32Array(n * 3)
    list.forEach((s, i) => {
      const c = raw(COLOUR[s.layer])
      for (let j = 0; j < parts; j++) { fade[i * parts + j] = (1 - Math.ceil(j / 2) / (TRAIL - 1)) * 0.75; ink.set([c.r, c.g, c.b], (i * parts + j) * 3) }
      s.trail = []
    })
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    geometry.setAttribute('aFade', new THREE.BufferAttribute(fade, 1))
    geometry.setAttribute('aInk', new THREE.BufferAttribute(ink, 3))
    this.trails = new THREE.LineSegments(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: 'attribute float aFade; attribute vec3 aInk; varying vec4 vC; void main() { vC = vec4(aInk, aFade); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'precision highp float; varying vec4 vC; void main() { gl_FragColor = vC; }',
    }))
    this.trails.frustumCulled = false
    this.trails.renderOrder = 5
    this.scene.add(this.trails)
  }

  setEvents(list) {
    this.ground = list
    list.forEach((e) => { e.point = toPoint(e.lon, e.lat, 1.004) })
    this.signs = this.points(list, (e) => e.kind, (e) => (e.kind === 'fire' ? 17 : 22))
    this.signs.renderOrder = 4
    list.forEach((e, i) => this.signs.geometry.attributes.position.setXYZ(i, ...e.point))
  }

  setQuakes(list) {
    this.quakes = list
    const mesh = this.ripples = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 } },
      vertexShader: 'varying vec2 vAt; varying float vId; void main() { vAt = position.xy; vId = float(gl_InstanceID); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
      fragmentShader: `precision highp float; varying vec2 vAt; varying float vId; uniform float uTime;
        void main() { float r = length(vAt), w = fwidth(r) * 1.1, a = 1. - smoothstep(.12, .12 + w, r);
          for (int i = 0; i < 3; i++) { float t = fract(uTime * .28 + vId * .37 + float(i) / 3.); a = max(a, (1. - smoothstep(w * .6, w * 1.8, abs(r - .12 - t * .85))) * (1. - t)); }
          gl_FragColor = vec4(.784, .251, .165, a); }`,
    }), Math.max(1, list.length))
    mesh.frustumCulled = false
    mesh.renderOrder = 3
    this.scene.add(mesh)
    const thing = new THREE.Object3D()
    list.forEach((q) => {
      q.point = toPoint(q.lon, q.lat, 1.003)
      q.reach = 0.018 + Math.max(0, q.size - 2.4) * 0.02
      thing.position.set(...q.point)
      thing.lookAt(q.point[0] * 2, q.point[1] * 2, q.point[2] * 2)
      thing.updateMatrix()
      q.matrix = thing.matrix.clone()
    })
  }

  setPin(place) {
    this.pin.visible = Boolean(place)
    if (!place) return
    const at = new THREE.Vector3(...toPoint(place.lon, place.lat))
    this.pin.position.copy(at)
    this.pin.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), at)
  }

  // Draws the path of one satellite: half a turn behind it and half a turn ahead
  setPath(satellite, ms) {
    this.chosen = satellite
    for (const line of [this.orbitLine, this.groundLine, this.plumb]) line.visible = Boolean(satellite)
    if (!satellite) return
    this.pathAt = ms
    const turn = period(satellite.orbit) * 60000, orbit = [], ground = []
    for (let i = 0; i <= 240; i++) {
      const p = where(satellite.orbit, ms + (i / 240 - 0.5) * turn)
      if (!p) continue
      const r = Math.hypot(...p)
      orbit.push(...p)
      ground.push(...p.map((v) => (v / r) * 1.0035))
    }
    for (const [line, list] of [[this.orbitLine, orbit], [this.groundLine, ground]]) {
      line.geometry.dispose()
      line.geometry = new LineGeometry()
      line.geometry.setPositions(list)
      line.computeLineDistances()
    }
  }

  resize() {
    this.size = { wide: innerWidth, high: innerHeight, dpr: Math.min(devicePixelRatio, 2) }
    const { wide, high, dpr } = this.size
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(wide, high, false)
    this.camera.aspect = wide / high
  }

  // Where a point lands on the page, or null when the globe hides it
  project(point) {
    const p = new THREE.Vector3(...point), eye = this.camera.position, way = p.clone().sub(eye), far = way.length()
    way.divideScalar(far)
    const b = eye.dot(way), gap = b * b - eye.lengthSq() + 1
    if (gap > 0 && -b - Math.sqrt(gap) < far - 0.006) return null
    p.project(this.camera)
    return { x: ((p.x + 1) / 2) * this.size.wide, y: ((1 - p.y) / 2) * this.size.high }
  }

  // The mark nearest to a spot on the page
  pick(x, y, reach = 16) {
    let best = null, near = reach
    const look = (list, bonus = 0) => {
      for (const item of list) {
        if (!item.point || item.hidden || !this.shown[item.layer]) continue
        const at = this.project(item.point)
        if (!at) continue
        const far = Math.hypot(at.x - x, at.y - y) - bonus
        if (far < near) { near = far; best = item }
      }
    }
    look(this.ground); look(this.quakes); look(this.satellites, 3)
    return best
  }

  placeAt(x, y) {
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2((x / this.size.wide) * 2 - 1, 1 - (y / this.size.high) * 2), this.camera)
    const hit = ray.ray.intersectSphere(new THREE.Sphere(new THREE.Vector3(), 1), new THREE.Vector3())
    return hit ? toPlace(hit.toArray()) : null
  }

  // How many degrees the globe turns when a finger moves one pixel
  get grip() { return 57.3 / this.radius }

  tick(step, ms, real) {
    const { view, goal, camera } = this, { wide, high, dpr } = this.size
    const box = this.area()
    const ease = this.calm ? 1 : 1 - Math.exp(-step * (this.soft ?? 9))
    view.lon += (((goal.lon - view.lon + 540) % 360 + 360) % 360 - 180) * ease
    view.lat += (goal.lat - view.lat) * ease
    view.zoom *= (goal.zoom / view.zoom) ** ease
    this.mid ??= { x: box.x, y: box.y, r: box.r }
    for (const k of ['x', 'y', 'r']) this.mid[k] += (box[k] - this.mid[k]) * (this.calm ? 1 : 1 - Math.exp(-step * 6))

    // The camera distance that makes the globe exactly as large as asked
    this.radius = this.mid.r * view.zoom
    const t = (this.radius * 2 * Math.tan((camera.fov * Math.PI) / 360)) / high, far = Math.sqrt(1 + 1 / (t * t))
    camera.position.set(...toPoint(view.lon, view.lat, far))
    camera.lookAt(0, 0, 0)
    camera.near = Math.max(0.01, (far - 1) * 0.1)
    camera.setViewOffset(wide, high, wide / 2 - this.mid.x, high / 2 - this.mid.y, wide, high)
    camera.updateMatrixWorld()
    this.ring.quaternion.copy(camera.quaternion)
    // The ring sits behind the globe, so make up for the perspective
    this.ring.scale.setScalar((far * this.radius) / ((high / 2) / Math.tan((camera.fov * Math.PI) / 360)))

    const globe = this.globe.material.uniforms, want = this.radius / 3.3, octave = Math.floor(Math.log2(want))
    globe.uSun.value.set(...sun(ms))
    globe.uLines.value = 2 ** octave
    globe.uBlend.value = want / 2 ** octave - 1
    globe.uReady.value = this.arrived ? Math.min(1, (real - this.arrived) / 900) : 0

    if (this.dots) this.moveSatellites(ms, dpr)
    if (this.signs) {
      this.signs.material.uniforms.uDpr.value = dpr
      this.signs.visible = this.shown.event
    }
    if (this.ripples) {
      this.ripples.visible = this.shown.quake
      this.ripples.material.uniforms.uTime.value = this.calm ? 1 : real / 1000
      const grow = new THREE.Matrix4(), scale = 1 / Math.sqrt(view.zoom)
      this.quakes.forEach((q, i) => {
        q.hidden = q.at > ms
        this.ripples.setMatrixAt(i, grow.makeScale(1, 1, 1).copy(q.matrix).scale(new THREE.Vector3().setScalar(q.hidden ? 0.00001 : q.reach * scale)))
      })
      this.ripples.instanceMatrix.needsUpdate = true
    }
    this.pin.scale.setScalar(1.5 / Math.sqrt(view.zoom))
    if (this.chosen) {
      const s = this.chosen
      if (Math.abs(ms - this.pathAt) > 240000) this.setPath(s, ms)
      if (s.point) {
        const r = Math.hypot(...s.point)
        this.plumb.geometry.setPositions([...s.point.map((v) => v / r), ...s.point])
      }
    }
    this.renderer.render(this.scene, camera)
  }

  moveSatellites(ms, dpr) {
    const { position, aShow, aSize } = this.dots.geometry.attributes, trail = this.trails.geometry.attributes.position
    const grid = Math.floor(ms / STEP), grow = Math.min(1.9, this.view.zoom ** 0.45) * Math.min(1, 0.7 + this.radius / 1500), parts = (TRAIL - 1) * 2
    this.dots.material.uniforms.uDpr.value = dpr
    this.satellites.forEach((s, i) => {
      s.point = where(s.orbit, ms)
      const show = s.point && this.shown[s.layer] ? (this.chosen && this.chosen !== s ? 0.85 : 1) : 0
      aShow.setX(i, show)
      if (!s.point) return
      position.setXYZ(i, ...s.point)
      aSize.setX(i, SIZE[s.layer] * grow * (this.chosen === s ? (s.layer === 'home' ? 1.3 : 2) : this.over?.has(s) ? 1.6 : 1))
      // Old positions are kept, so usually only one new point per trail is needed
      const jump = grid - (s.grid ?? -1e9)
      if (jump !== 0) {
        const fresh = (n) => where(s.orbit, (grid - n) * STEP) ?? s.point
        if (jump > 0 && jump < TRAIL) s.trail = [...Array.from({ length: jump }, (_, n) => fresh(n)), ...s.trail].slice(0, TRAIL - 1)
        else s.trail = Array.from({ length: TRAIL - 1 }, (_, n) => fresh(n))
        s.grid = grid
      }
      let from = s.point
      for (let j = 0; j < TRAIL - 1; j++) {
        const to = show ? s.trail[j] : from
        trail.setXYZ(i * parts + j * 2, ...from)
        trail.setXYZ(i * parts + j * 2 + 1, ...to)
        from = to
      }
    })
    for (const a of [position, aShow, aSize, trail]) a.needsUpdate = true

    const over = [...(this.over ?? [])].filter((s) => s.point && this.shown[s.layer]), foot = this.feet.geometry.attributes
    this.feet.material.uniforms.uDpr.value = dpr
    this.feet.visible = this.drops.visible = over.length > 0
    if (!over.length) return
    const ends = over.flatMap((s, i) => {
      const r = Math.hypot(...s.point), ground = s.point.map((v) => (v / r) * 1.003)
      foot.position.setXYZ(i, ...ground)
      return [...ground, ...s.point]
    })
    for (let i = 0; i < foot.aSize.count; i++) foot.aSize.setX(i, i < over.length ? 10 * grow : 0)
    this.drops.geometry.dispose()
    this.drops.geometry = new LineSegmentsGeometry().setPositions(ends)
    foot.position.needsUpdate = foot.aSize.needsUpdate = true
  }
}
