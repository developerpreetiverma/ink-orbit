// The ruler of time at the bottom. Drag it to look up to twelve hours back or ahead.
const MINUTE = 3.4 // pixels
export const LIMIT = 12 * 3600000

export class Tape {
  constructor(canvas, onShift) {
    this.canvas = canvas
    this.pen = canvas.getContext('2d')
    let from = null
    canvas.addEventListener('pointerdown', (e) => { from = e.clientX; canvas.setPointerCapture(e.pointerId) })
    canvas.addEventListener('pointermove', (e) => {
      if (from === null) return
      onShift(((from - e.clientX) / MINUTE) * 60000)
      from = e.clientX
    })
    for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, () => { from = null })
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); onShift(((e.deltaX || e.deltaY) / MINUTE) * 60000) }, { passive: false })
    canvas.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: -5, ArrowRight: 5, PageDown: -60, PageUp: 60 }[e.key]
      if (step) { e.preventDefault(); e.stopPropagation(); onShift(step * 60000) }
    })
  }

  draw(time, now) {
    const { canvas, pen } = this, dpr = Math.min(devicePixelRatio, 2), wide = canvas.clientWidth, high = canvas.clientHeight
    if (canvas.width !== Math.round(wide * dpr)) { canvas.width = Math.round(wide * dpr); canvas.height = Math.round(high * dpr) }
    pen.setTransform(dpr, 0, 0, dpr, 0, 0)
    pen.clearRect(0, 0, wide, high)
    pen.font = '16px "IM Fell DW Pica", serif'
    pen.textAlign = 'center'
    const middle = wide / 2, at = (ms) => middle + ((ms - time) / 60000) * MINUTE, step = 600000
    const fade = (x) => Math.min(1, Math.max(0, 1.15 - Math.abs(x - middle) / middle) * 2.2)
    for (let ms = Math.ceil((time - (middle / MINUTE) * 60000) / step) * step; at(ms) < wide; ms += step) {
      const x = at(ms), date = new Date(ms), hour = date.getMinutes() === 0, half = date.getMinutes() === 30
      const allowed = Math.abs(ms - now) <= LIMIT
      pen.globalAlpha = fade(x) * (allowed ? 1 : 0.25)
      pen.fillStyle = '#16324a'
      pen.fillRect(x - 0.6, 0, 1.2, hour ? 20 : half ? 14 : 8)
      if (hour && Math.abs(x - middle) > 46) pen.fillText(date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), x, 38)
    }
    const x = at(now)
    if (x > 0 && x < wide && Math.abs(x - middle) > 2) {
      pen.globalAlpha = fade(x)
      pen.fillStyle = '#c8402a'
      pen.beginPath()
      pen.arc(x, 5, 4.5, 0, 7)
      pen.fill()
    }
    pen.globalAlpha = 1
    pen.fillStyle = '#c8402a'
    pen.fillRect(middle - 1, 0, 2, 22)
    pen.font = '20px "IM Fell DW Pica", serif'
    pen.fillText(new Date(time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), middle, 41)
  }
}
