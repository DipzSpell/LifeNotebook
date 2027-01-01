/**
 * watchFaceIdeas.js — watch faces that tell the time in their own way. The watch can turn any picture with the hours,
 * the minutes or the seconds, so here those are planets, fish, a cat's eyes or a big wheel. Made up like watchFaceDesigns.js.
 */
import { even } from './watchFace'
import { area, clear, dice, place, spot, typed, wheel } from './watchFaceDesigns'
import { circle, FONT, label, marks, metal, mix, plate, sheet } from './watchFaceDraw'

/** Something that goes around dx, dy at this distance. `wide` and `tall` are its own size, when it is at the top. */
export function rider(l, which, hand, [dx, dy], far, wide, tall) {
  const [x, y] = spot(l, dx, dy)
  const width = even(l.size * wide)
  const middle = Math.round(l.size * (far + tall / 2))
  return { which, hand, width, height: even(middle + 2), x: Math.round(x) - width / 2, y: Math.round(y) - middle, middle, at: l.size * tall / 2 }
}

/** The pictures of riders; each is drawn around 0, 0, on its way to the right. */
export const riders = (l, draw) => l.gears.map(one => {
  const [canvas, c] = sheet(one.width, one.height)
  c.translate(one.width / 2, one.at)
  draw[one.which](c, one)
  return canvas
})

const night = (c, { width, height }, top, bottom) => {
  const sky = c.createLinearGradient(0, 0, 0, height)
  sky.addColorStop(0, top)
  sky.addColorStop(1, bottom)
  c.fillStyle = sky
  c.fillRect(0, 0, width, height)
}

export function stars(c, { width, height, size }, count, seed) {
  const roll = dice(seed)
  for (let i = 0; i < count; i++) circle(c, roll() * width, roll() * height, size * (0.001 + roll() ** 4 * 0.006), `rgba(255,255,255,${0.25 + roll() * 0.7})`)
}

export const ring = (c, x, y, r, wide, style) => {
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.lineWidth = wide
  c.strokeStyle = style
  c.stroke()
}

/* ── Orbit: planets go around the time ────────────────────────────── */

const ORBITS = [0.262, 0.345, 0.435] // hours, minutes, seconds

const orbit = {
  text: '#e9ecf5',
  layout(screen) {
    const l = place(screen, { digit: [0.083, 0.125], colon: [0.035, 0.125], rows: [[-0.1835, -0.085]], date: [0, 0.085], half: [0, -0.125] })
    l.gears = [rider(l, 0, 1, [0, 0], ORBITS[0], 0.15, 0.1), rider(l, 1, 2, [0, 0], ORBITS[1], 0.09, 0.09), rider(l, 2, 3, [0, 0], ORBITS[2], 0.24, 0.08)]
    return l
  },
  digit: (text, size) => typed(text, size, '#ffffff'),
  draw(c, l, colour) {
    const { width, height, size } = l
    const [x, y] = [width / 2, height / 2]
    c.fillStyle = '#05060d'
    c.fillRect(0, 0, width, height)
    for (const [dx, dy, r, part] of [[-0.3, -0.35, 0.5, 0.34], [0.38, 0.3, 0.55, 0.26]]) {
      const [cx, cy] = spot(l, dx, dy)
      const cloud = c.createRadialGradient(cx, cy, 0, cx, cy, r * size)
      cloud.addColorStop(0, clear(colour, part))
      cloud.addColorStop(1, clear(colour, 0))
      c.fillStyle = cloud
      c.fillRect(0, 0, width, height)
    }
    stars(c, l, 170, 3)
    const sun = c.createRadialGradient(x, y, 0, x, y, size * 0.25)
    sun.addColorStop(0, clear(colour, 0.5))
    sun.addColorStop(0.75, clear(colour, 0.16))
    sun.addColorStop(1, clear(colour, 0))
    c.fillStyle = sun
    c.fillRect(0, 0, width, height)
    ORBITS.forEach((r, i) => {
      ring(c, x, y, r * size, Math.max(1, size * 0.003), `rgba(255,255,255,${0.3 - i * 0.05})`)
      for (let k = 0; k < 12; k++) {
        const a = k * Math.PI / 6
        circle(c, x + Math.sin(a) * r * size, y - Math.cos(a) * r * size, size * (k % 3 ? 0.004 : 0.0075), k % 3 ? 'rgba(255,255,255,.6)' : mix(colour, 0.6, 255))
      }
    })
  },
  spin: (l, colour) => riders(l, [
    (c) => { // a planet with a ring
      const r = l.size * 0.036
      const shade = c.createRadialGradient(-r * 0.4, -r * 0.4, 0, 0, 0, r)
      shade.addColorStop(0, '#ffe3ae')
      shade.addColorStop(1, '#c9772f')
      const belt = (from, to) => {
        c.beginPath()
        c.ellipse(0, 0, r * 1.85, r * 0.55, -0.25, from, to)
        c.lineWidth = r * 0.28
        c.strokeStyle = '#f6d9a4'
        c.stroke()
      }
      belt(Math.PI, Math.PI * 2)
      circle(c, 0, 0, r, shade)
      c.fillStyle = 'rgba(140,70,20,.35)'
      c.fillRect(-r * 0.9, r * 0.15, r * 1.8, r * 0.2)
      belt(0, Math.PI)
    },
    (c) => { // a blue one with land and a moon
      const r = l.size * 0.03
      const shade = c.createRadialGradient(-r * 0.4, -r * 0.4, 0, 0, 0, r)
      shade.addColorStop(0, '#8fd4ff')
      shade.addColorStop(1, '#1d5fc4')
      circle(c, 0, 0, r, shade)
      c.save()
      c.beginPath()
      c.arc(0, 0, r, 0, 7)
      c.clip()
      circle(c, -r * 0.45, -r * 0.25, r * 0.4, '#4fc46b')
      circle(c, r * 0.4, r * 0.35, r * 0.48, '#4fc46b')
      circle(c, r * 0.5, -r * 0.7, r * 0.25, '#ffffff')
      c.restore()
      circle(c, r * 1.15, -r * 0.95, r * 0.24, '#dfe3ea')
    },
    (c) => { // a rocket with its flame
      const k = l.size * 0.01
      const flame = c.createLinearGradient(-k * 11.5, 0, -k * 2, 0)
      flame.addColorStop(0, clear(colour, 0))
      flame.addColorStop(0.7, '#ff8a1f')
      flame.addColorStop(1, '#fff2b0')
      c.fillStyle = flame
      c.beginPath()
      c.moveTo(-k * 11.5, 0)
      c.lineTo(-k * 2.5, -k * 1.5)
      c.lineTo(-k * 2.5, k * 1.5)
      c.fill()
      c.fillStyle = '#e5484d'
      for (const side of [-1, 1]) {
        c.beginPath()
        c.moveTo(k, side * k * 1.2)
        c.lineTo(-k * 3.4, side * k * 3.5)
        c.lineTo(-k * 2.4, side * k)
        c.fill()
      }
      c.beginPath()
      c.moveTo(k * 6.2, 0)
      c.quadraticCurveTo(k * 3, -k * 3.2, -k * 2.8, -k * 1.7)
      c.lineTo(-k * 2.8, k * 1.7)
      c.quadraticCurveTo(k * 3, k * 3.2, k * 6.2, 0)
      c.fillStyle = '#f4f6fb'
      c.fill()
      circle(c, k * 1.6, 0, k * 1.05, '#2b6fd6')
    },
  ]),
}

/* ── Koi pond: two fish and a lotus, seen from above ──────────────── */

const koi = {
  text: '#f4fbf7',
  layout(screen) {
    const l = place(screen, { digit: [0.1, 0.145], colon: [0.04, 0.145], rows: [[-0.22, -0.1]], date: [0, 0.095], half: [0, -0.145] })
    l.gears = [rider(l, 0, 1, [0, 0], 0.275, 0.11, 0.11), rider(l, 1, 2, [0, 0], 0.385, 0.34, 0.16), rider(l, 2, 3, [0, 0], 0.415, 0.22, 0.11)]
    return l
  },
  digit: (text, size) => typed(text, size, '#ffffff'),
  draw(c, l, colour) {
    const { width, height, size } = l
    const [x, y] = [width / 2, height / 2]
    const water = c.createRadialGradient(x, y, 0, x, y, height * 0.62)
    water.addColorStop(0, mix(colour, 0.2, 40))
    water.addColorStop(1, mix(colour, 0.12))
    c.fillStyle = water
    c.fillRect(0, 0, width, height)
    const roll = dice(21)
    for (let i = 0; i < 46; i++) { // pebbles
      c.beginPath()
      c.ellipse(roll() * width, roll() * height, size * (0.012 + roll() * 0.03), size * (0.01 + roll() * 0.02), roll() * 3, 0, 7)
      c.fillStyle = `rgba(${roll() < 0.5 ? '255,255,255' : '0,0,0'},.07)`
      c.fill()
    }
    for (const [dx, dy, count] of [[0.2, -0.3, 4], [-0.27, 0.27, 4], [0.3, 0.36, 3]]) {
      for (let i = 1; i <= count; i++) ring(c, ...spot(l, dx, dy), size * 0.035 * i, Math.max(1, size * 0.004), `rgba(255,255,255,${0.2 - i * 0.035})`)
    }
    const leaf = (dx, dy, r, turn) => {
      const [px, py] = spot(l, dx, dy)
      c.save()
      c.translate(px, py)
      c.rotate(turn)
      c.shadowColor = 'rgba(0,0,0,.5)'
      c.shadowBlur = size * 0.03
      c.shadowOffsetY = size * 0.015
      c.beginPath()
      c.moveTo(0, 0)
      c.arc(0, 0, r * size, 0.22, Math.PI * 2 - 0.22)
      c.closePath()
      c.fillStyle = metal(c, 0, 0, r * size, '#4fae5d', '#2b7d43')
      c.fill()
      c.shadowColor = 'transparent'
      c.lineWidth = Math.max(1, size * 0.004)
      c.strokeStyle = 'rgba(210,255,210,.35)'
      for (let i = 1; i < 9; i++) {
        c.beginPath()
        c.moveTo(0, 0)
        c.lineTo(Math.cos(i * 0.7) * r * size * 0.9, Math.sin(i * 0.7) * r * size * 0.9)
        c.stroke()
      }
      c.restore()
    }
    leaf(-0.42, -0.43, 0.15, 0.7)
    leaf(-0.22, -0.48, 0.09, 1.6)
    leaf(0.43, 0.44, 0.16, 3.8)
    leaf(0.44, -0.45, 0.08, 2.4)
    // Calm water behind the time
    const calm = c.createRadialGradient(x, y, size * 0.1, x, y, size * 0.3)
    calm.addColorStop(0, 'rgba(0,18,16,.5)')
    calm.addColorStop(1, 'rgba(0,18,16,0)')
    c.fillStyle = calm
    c.fillRect(0, 0, width, height)
  },
  spin(l) {
    /** `k` is a tenth of its length; the body bends around the middle of the pond. */
    const fish = (c, k, body, spots) => {
      c.save()
      c.shadowColor = 'rgba(0,20,15,.55)'
      c.shadowBlur = k * 0.8
      c.shadowOffsetY = k * 0.7
      const fin = (points, style) => {
        c.beginPath()
        c.moveTo(points[0] * k, points[1] * k)
        c.quadraticCurveTo(points[2] * k, points[3] * k, points[4] * k, points[5] * k)
        c.quadraticCurveTo(points[6] * k, points[7] * k, points[0] * k, points[1] * k)
        c.fillStyle = style
        c.fill()
      }
      const pale = 'rgba(255,240,228,.85)'
      fin([-2.6, 0.5, -4.6, -0.2, -5, -0.6, -4.2, 1.2], pale)
      fin([-2.6, 0.5, -4.4, 1.4, -4.6, 2.5, -3.4, 1.8], pale)
      for (const side of [-1, 1]) fin([1.9, side * 1, 0.9, side * 2.3, 0, side * 2.1, 0.5, side * 1.1], pale)
      c.beginPath()
      c.moveTo(4.4 * k, 0.4 * k)
      c.quadraticCurveTo(3.6 * k, -1.3 * k, 1 * k, -1.25 * k)
      c.quadraticCurveTo(-1.6 * k, -0.9 * k, -3.2 * k, 0.6 * k)
      c.quadraticCurveTo(-1.2 * k, 1.1 * k, 1 * k, 1.25 * k)
      c.quadraticCurveTo(3.6 * k, 1.5 * k, 4.4 * k, 0.4 * k)
      c.fillStyle = body
      c.fill()
      c.restore()
      c.save()
      c.clip()
      for (const [px, py, r, style] of spots) circle(c, px * k, py * k, r * k, style)
      c.restore()
      for (const py of [-0.55, 0.95]) circle(c, 3.2 * k, py * k, 0.22 * k, '#14181c')
    }
    const k = l.size * 0.01
    return riders(l, [
      (c) => { // a lotus
        for (const [count, r, wide, style] of [[8, 4.8, 1.5, '#f59ac0'], [8, 3.6, 1.3, '#fbc1d8'], [6, 2.3, 1, '#fff0f6']]) {
          for (let i = 0; i < count; i++) {
            c.save()
            c.rotate((i + (r < 4 ? 0.5 : 0)) * Math.PI * 2 / count)
            c.beginPath()
            c.moveTo(0, 0)
            c.quadraticCurveTo(k * wide, -k * r * 0.55, 0, -k * r)
            c.quadraticCurveTo(-k * wide, -k * r * 0.55, 0, 0)
            c.fillStyle = style
            c.fill()
            c.restore()
          }
        }
        circle(c, 0, 0, k * 1.1, '#ffd24d')
      },
      c => fish(c, l.size * 0.031, '#fff6ee', [[2.4, 0, 1, '#f0532d'], [-0.2, -0.6, 1.1, '#f0532d'], [-2, 0.5, 0.7, '#f0532d'], [0.9, 0.8, 0.35, '#22262b']]),
      c => fish(c, l.size * 0.02, '#ffb52e', [[2, 0.2, 0.9, '#ffd778'], [-1, 0, 0.9, '#f0802d']]),
    ])
  },
}

/* ── Cat: its eyes are the clock ──────────────────────────────────── */

const lift = ({ round }) => (round ? 0.045 : 0) // a round screen has less room below the head
const eyes = (l) => [-0.18, 0.18].map(dx => [dx, -0.045 - lift(l)]) // hours, minutes
const EYE = 0.135

const cat = {
  text: '#ffffff',
  layout(screen) {
    const l = place(screen, { digit: [0.085, 0.11], colon: [0.035, 0.11], rows: [[-0.1875, screen.round ? 0.275 : 0.262]], date: [0, 0.425], half: [0.268, 0.345] })
    l.gears = [rider(l, 0, 1, eyes(l)[0], 0.062, 0.12, 0.12), rider(l, 1, 2, eyes(l)[1], 0.062, 0.12, 0.12), { ...wheel(l, 2, -0.3, 0.33, 0.075), hand: 3 }]
    return l
  },
  digit: (text, size) => typed(text, size, '#ffffff'),
  draw(c, l, colour) {
    const { size } = l
    night(c, l, '#1a1c33', '#0a0b16')
    stars(c, l, 70, 9)
    const line = size * 0.012
    const ink = '#15161c'
    const [x, y] = spot(l, 0, -0.07 - lift(l))
    c.lineJoin = c.lineCap = 'round'
    const fur = mix(colour, 0.88)
    const shape = (fill, draw, wide = line) => {
      c.beginPath()
      draw()
      c.fillStyle = fill
      c.fill()
      if (!wide) return
      c.lineWidth = wide
      c.strokeStyle = ink
      c.stroke()
    }
    const s = size
    for (const side of [-1, 1]) {
      shape(fur, () => { c.moveTo(x + side * s * 0.36, y - s * 0.06); c.quadraticCurveTo(x + side * s * 0.39, y - s * 0.28, x + side * s * 0.31, y - s * 0.4); c.quadraticCurveTo(x + side * s * 0.16, y - s * 0.33, x + side * s * 0.07, y - s * 0.23) })
      shape('#f7a8b8', () => { c.moveTo(x + side * s * 0.315, y - s * 0.16); c.quadraticCurveTo(x + side * s * 0.335, y - s * 0.27, x + side * s * 0.295, y - s * 0.335); c.quadraticCurveTo(x + side * s * 0.2, y - s * 0.29, x + side * s * 0.15, y - s * 0.22) }, 0)
    }
    shape(fur, () => c.ellipse(x, y + s * 0.045, s * 0.395, s * 0.315, 0, 0, 7))
    c.save()
    c.clip()
    for (const [dx, wide, tall] of [[0, 0.03, 0.13], [-0.075, 0.024, 0.1], [0.075, 0.024, 0.1]]) shape(mix(colour, 0.5), () => c.ellipse(x + dx * s, y - s * 0.26, wide * s, tall * s, 0, 0, 7), 0)
    for (const side of [-1, 1]) for (const k of [0, 1]) shape(mix(colour, 0.5), () => c.ellipse(x + side * s * 0.4, y + s * (0.08 + k * 0.075), s * 0.07, s * 0.017, side * 0.15, 0, 7), 0)
    shape(mix(colour, 0.35, 255), () => c.ellipse(x, y + s * 0.26, s * 0.17, s * 0.12, 0, 0, 7), 0)
    c.restore()
    // Each eye has the marks of a clock
    for (const eye of eyes(l)) {
      const [ex, ey] = spot(l, ...eye)
      circle(c, ex, ey, EYE * s + line, ink)
      const white = c.createRadialGradient(ex, ey, EYE * s * 0.3, ex, ey, EYE * s)
      white.addColorStop(0, '#fdfff2')
      white.addColorStop(1, '#d3ee9a')
      circle(c, ex, ey, EYE * s, white)
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6
        const from = i % 3 ? 0.9 : 0.84
        c.beginPath()
        c.moveTo(ex + Math.sin(a) * EYE * s * from, ey - Math.cos(a) * EYE * s * from)
        c.lineTo(ex + Math.sin(a) * EYE * s * 0.965, ey - Math.cos(a) * EYE * s * 0.965)
        c.lineWidth = s * (i % 3 ? 0.005 : 0.01)
        c.strokeStyle = '#4c5d2c'
        c.stroke()
      }
    }
    // Nose, mouth and whiskers
    const ny = y + s * 0.19
    shape('#f0788f', () => { c.moveTo(x - s * 0.03, ny - s * 0.016); c.quadraticCurveTo(x, ny - s * 0.028, x + s * 0.03, ny - s * 0.016); c.quadraticCurveTo(x + s * 0.016, ny + s * 0.018, x, ny + s * 0.02); c.quadraticCurveTo(x - s * 0.016, ny + s * 0.018, x - s * 0.03, ny - s * 0.016) }, s * 0.007)
    c.lineWidth = s * 0.008
    c.strokeStyle = ink
    c.beginPath()
    c.moveTo(x, ny + s * 0.02)
    c.lineTo(x, ny + s * 0.04)
    for (const side of [-1, 1]) {
      c.moveTo(x, ny + s * 0.04)
      c.quadraticCurveTo(x + side * s * 0.03, ny + s * 0.075, x + side * s * 0.065, ny + s * 0.045)
    }
    c.stroke()
    c.lineWidth = s * 0.005
    c.strokeStyle = 'rgba(255,255,255,.85)'
    c.beginPath()
    for (const side of [-1, 1]) for (const k of [-1, 0, 1]) {
      c.moveTo(x + side * s * 0.17, ny + s * (0.01 + k * 0.022))
      c.quadraticCurveTo(x + side * s * 0.3, ny + s * (k * 0.04 - 0.005), x + side * s * 0.43, ny + s * (0.02 + k * 0.06))
    }
    c.stroke()
    // The thread of the ball of wool
    const [bx, by] = spot(l, -0.3, 0.33)
    c.beginPath()
    c.moveTo(bx + s * 0.03, by + s * 0.073)
    c.quadraticCurveTo(bx + s * 0.1, by + s * 0.1, bx + s * 0.13, by + s * 0.05)
    c.lineWidth = s * 0.008
    c.strokeStyle = '#ff7aa2'
    c.stroke()
  },
  spin(l) {
    const pupil = (c) => {
      circle(c, 0, 0, l.size * 0.057, '#12141a')
      circle(c, l.size * 0.018, -l.size * 0.02, l.size * 0.015, '#ffffff')
    }
    const { width } = l.gears[2]
    const [ball, c] = sheet(width, width)
    const r = width / 2
    c.translate(r, r)
    circle(c, 0, 0, r - 1, '#d9386b')
    c.beginPath()
    c.arc(0, 0, r - 1, 0, 7)
    c.clip()
    c.lineWidth = r * 0.07
    for (const [turn, style] of [[0.3, '#ff7aa2'], [1.5, '#ffa3bf'], [2.6, '#f25585']]) {
      c.save()
      c.rotate(turn)
      c.strokeStyle = style
      for (let i = -3; i <= 3; i++) {
        c.beginPath()
        c.ellipse(-r * 0.9, i * r * 0.16, r * 1.3, r * 0.75, 0, -0.7, 0.7)
        c.stroke()
      }
      c.restore()
    }
    const two = l.gears.slice(0, 2)
    return [...riders({ ...l, gears: two }, [pupil, pupil]), ball]
  },
}

/* ── Mela: a big wheel at the fair turns with the seconds ─────────── */

const LAMPS = ['#ff5a5f', '#ffd24d', '#3ddc84', '#4da3ff', '#ff8ad1', '#ff9838']
const hub = ({ round }) => [0, round ? -0.065 : -0.015]

const mela = {
  text: '#fff4d6',
  layout(screen) {
    const l = place(screen, { digit: [0.098, 0.115], colon: [0.04, 0.115], rows: [[-0.216, 0.268]], date: [0, -0.42], half: [0.285, 0.345] })
    l.gears = [wheel(l, 0, ...hub(l), screen.round ? 0.3 : 0.325)]
    l.over = area(l, -0.19, hub(l)[1] - 0.045, 0.19, 0.255)
    return l
  },
  digit: (text, size) => typed(text, size, '#ffe28a'),
  draw(c, l, colour) {
    const { width, height, size } = l
    night(c, l, mix(colour, 0.14), mix(colour, 0.42))
    stars(c, l, 80, 15)
    // Fireworks
    for (const [dx, dy, r, style] of [[-0.36, -0.33, 0.1, '#ffd24d'], [0.36, -0.36, 0.115, '#ff8ad1'], [0.42, -0.14, 0.06, '#7fe0ff']]) {
      const [x, y] = spot(l, dx, dy)
      for (let i = 0; i < 14; i++) {
        const a = i * Math.PI / 7
        c.beginPath()
        c.moveTo(x + Math.cos(a) * r * size * 0.35, y + Math.sin(a) * r * size * 0.35)
        c.lineTo(x + Math.cos(a) * r * size * 0.85, y + Math.sin(a) * r * size * 0.85)
        c.lineWidth = size * 0.005
        c.strokeStyle = style
        c.stroke()
        circle(c, x + Math.cos(a) * r * size, y + Math.sin(a) * r * size, size * 0.006, style)
      }
    }
    // Tents on both sides, and the ground
    const [, ground] = spot(l, 0, 0.25)
    for (const [dx, wide, tall, style] of [[-0.36, 0.27, 0.19, '#e5484d'], [0.36, 0.27, 0.19, '#2f9e63']]) {
      const [x] = spot(l, dx, 0)
      const [w, h] = [wide * size, tall * size]
      for (let i = 0; i < 6; i++) {
        c.beginPath()
        c.moveTo(x, ground - h)
        c.lineTo(x - w / 2 + w * i / 6, ground - h * 0.45)
        c.lineTo(x - w / 2 + w * (i + 1) / 6, ground - h * 0.45)
        c.fillStyle = i % 2 ? '#fff4e0' : style
        c.fill()
        c.fillRect(x - w * 0.43 + w * 0.86 * i / 6, ground - h * 0.45, w * 0.86 / 6 + 0.5, h * 0.45)
      }
      c.fillStyle = '#22140f'
      c.beginPath()
      c.moveTo(x, ground - h * 0.38)
      c.lineTo(x + w * 0.1, ground)
      c.lineTo(x - w * 0.1, ground)
      c.fill()
      c.fillStyle = '#ffd24d'
      c.fillRect(x - 1, ground - h * 1.2, Math.max(1, size * 0.005), h * 0.2)
      c.beginPath()
      c.moveTo(x, ground - h * 1.2)
      c.lineTo(x + size * 0.04, ground - h * 1.12)
      c.lineTo(x, ground - h * 1.05)
      c.fill()
    }
    c.fillStyle = mix(colour, 0.13)
    c.fillRect(0, ground, width, height)
    for (let i = 0; i < 25; i++) { // a string of lamps along the edge
      const x = width * i / 24
      const y = ground + Math.abs(Math.sin(i * Math.PI / 6)) * size * 0.018
      circle(c, x, y, size * 0.016, clear(LAMPS[i % 6], 0.3))
      circle(c, x, y, size * 0.008, LAMPS[i % 6])
    }
  },
  spin(l) {
    const { width } = l.gears[0]
    const [canvas, c] = sheet(width, width)
    const { size } = l
    const r = width / 2 - size * 0.04
    c.translate(width / 2, width / 2)
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(Math.sin(a) * r, -Math.cos(a) * r)
      c.lineWidth = size * 0.006
      c.strokeStyle = '#cfd4e2'
      c.stroke()
    }
    for (const [part, wide] of [[1, 0.011], [0.88, 0.006], [0.45, 0.006]]) ring(c, 0, 0, r * part, size * wide, '#e8ebf4')
    for (let i = 0; i < 36; i++) circle(c, Math.sin(i * Math.PI / 18) * r * 0.94, -Math.cos(i * Math.PI / 18) * r * 0.94, size * 0.006, LAMPS[i % 3 + 1])
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6
      const [x, y] = [Math.sin(a) * r, -Math.cos(a) * r]
      circle(c, x, y, size * 0.037, '#1c1a2a')
      circle(c, x, y, size * 0.031, LAMPS[i % 6])
      circle(c, x, y, size * 0.014, '#fff8dd')
    }
    return [canvas]
  },
  over(c, l) { // its legs and hub
    const [x, y] = spot(l, ...hub(l))
    const { size } = l
    const foot = l.over.y + l.over.height
    c.lineCap = 'butt'
    for (const [wide, style] of [[0.026, '#15131f'], [0.016, '#f0f2f8']]) {
      c.beginPath()
      for (const side of [-1, 1]) {
        c.moveTo(x, y)
        c.lineTo(x + side * size * 0.16, foot + 2)
      }
      c.moveTo(x - size * 0.09, y + (foot - y) * 0.56)
      c.lineTo(x + size * 0.09, y + (foot - y) * 0.56)
      c.lineWidth = size * wide
      c.strokeStyle = style
      c.stroke()
    }
    circle(c, x, y, size * 0.034, '#15131f')
    circle(c, x, y, size * 0.027, '#ffd24d')
    circle(c, x, y, size * 0.011, '#e5484d')
  },
}

/* ── Discs: the numbers turn, and the top one is now ──────────────── */

const discs = {
  text: '#e8ebf2',
  layout(screen) {
    const l = place(screen, { digit: [0.056, 0.075], colon: [0.022, 0.075], rows: [[-0.123, -0.048]], date: [0, 0.068], half: [0, -0.095] })
    l.gears = [{ ...wheel(l, 0, 0, 0, 0.42), hand: 2 }, { ...wheel(l, 1, 0, 0, 0.29), hand: 1 }]
    const [x, y] = spot(l, 0, 0)
    const wide = even(l.size * 0.16)
    l.over = { x: Math.round(x - wide / 2), y: Math.round(y - l.size * 0.445), width: wide, height: even(l.size * 0.285) }
    return l
  },
  digit: (text, size) => typed(text, size, '#ffffff'),
  draw(c, l, colour) {
    const { width, height, size } = l
    c.fillStyle = '#07080b'
    c.fillRect(0, 0, width, height)
    marks(c, l, colour)
    const [x, y] = [width / 2, height / 2]
    circle(c, x, y, size * 0.43, '#000')
    const middle = c.createRadialGradient(x, y, 0, x, y, size * 0.19)
    middle.addColorStop(0, mix(colour, 0.25))
    middle.addColorStop(1, '#0b0d12')
    circle(c, x, y, size * 0.43, middle)
  },
  spin: (l, colour) => l.gears.map(({ width }, which) => {
    const [canvas, c] = sheet(width, width)
    const { size } = l
    const r = width / 2 - 1
    const hole = which ? size * 0.17 : size * 0.285
    c.translate(width / 2, width / 2)
    c.beginPath()
    c.arc(0, 0, r, 0, Math.PI * 2)
    c.arc(0, 0, hole, 0, Math.PI * 2, true)
    c.fillStyle = metal(c, 0, 0, r, which ? mix(colour, 0.62) : '#33373f', which ? mix(colour, 0.34) : '#191b20')
    c.fill()
    ring(c, 0, 0, r - 1, Math.max(1, size * 0.005), which ? mix(colour, 0.95) : '#5c626e')
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = '#f4f6fa'
    c.font = FONT.replace('{}', `${size * (which ? 0.082 : 0.07)}px`)
    // Against the clock, as the disc itself turns with it
    const count = which ? 12 : 60
    for (let i = 0; i < count; i++) {
      c.save()
      c.rotate(-i * Math.PI * 2 / count)
      if (which) c.fillText(String(i || 12), 0, -(r + hole) / 2 + size * 0.004)
      else if (i % 5 === 0) c.fillText(String(i).padStart(2, '0'), 0, -(r + hole) / 2 - size * 0.004)
      if (!which) c.fillRect(-size * 0.0025, -r + size * 0.006, size * 0.005, size * (i % 5 ? 0.014 : 0.024))
      c.restore()
    }
    return canvas
  }),
  over(c, l, colour) { // the window at the top
    const { x, y, width, height } = l.over
    const { size } = l
    const line = size * 0.012
    c.beginPath()
    c.roundRect(x + line, y + line + size * 0.012, width - line * 2, height - line * 2 - size * 0.012, size * 0.03)
    c.fillStyle = 'rgba(255,255,255,.09)'
    c.fill()
    c.lineWidth = line
    c.strokeStyle = mix(colour, 0.75, 255)
    c.stroke()
    c.beginPath()
    c.moveTo(x + width / 2 - size * 0.022, y + 1)
    c.lineTo(x + width / 2 + size * 0.022, y + 1)
    c.lineTo(x + width / 2, y + size * 0.034)
    c.fillStyle = '#ff5a5f'
    c.fill()
  },
}

/* ── Vinyl: a record plays ────────────────────────────────────────── */

const record = ({ round }) => [0, round ? -0.16 : -0.13]

const vinyl = {
  named: true,
  text: '#f3efe6',
  layout(screen) {
    const l = place(screen, { digit: [0.1, 0.12], colon: [0.042, 0.12], rows: [[-0.281, screen.round ? 0.165 : 0.192]], date: [-0.02, screen.round ? 0.335 : 0.375], half: [0.245, screen.round ? 0.25 : 0.275] })
    l.gears = [wheel(l, 0, ...record(l), 0.165)]
    const [x, y] = spot(l, ...record(l))
    l.over = { x: Math.round(x + l.size * 0.03), y: Math.round(y - l.size * 0.3), width: even(l.size * 0.37), height: even(l.size * 0.44) }
    return l
  },
  digit: (text, size) => typed(text, size, '#f3efe6'),
  draw(c, l, colour) {
    const { width, height, size } = l
    // A wooden player
    const wood = c.createLinearGradient(0, 0, width, 0)
    wood.addColorStop(0, '#5b3821')
    wood.addColorStop(0.5, '#7a4d2e')
    wood.addColorStop(1, '#4d2f1b')
    c.fillStyle = wood
    c.fillRect(0, 0, width, height)
    const roll = dice(31)
    for (let i = 0; i < 70; i++) {
      const y = roll() * height
      c.beginPath()
      c.moveTo(0, y)
      c.bezierCurveTo(width * 0.3, y + (roll() - 0.5) * size * 0.05, width * 0.7, y + (roll() - 0.5) * size * 0.05, width, y)
      c.lineWidth = 1 + roll() * 1.5
      c.strokeStyle = `rgba(30,14,5,${roll() * 0.28})`
      c.stroke()
    }
    const [x, y] = spot(l, ...record(l))
    const r = size * 0.375
    c.save()
    c.shadowColor = 'rgba(0,0,0,.8)'
    c.shadowBlur = size * 0.04
    c.shadowOffsetY = size * 0.015
    circle(c, x, y, r, '#101013')
    c.restore()
    for (let i = 0; i < 26; i++) ring(c, x, y, size * 0.175 + (r - size * 0.18) * i / 26, 1, i % 6 === 5 ? 'rgba(255,255,255,.17)' : 'rgba(255,255,255,.055)')
    for (const turn of [-0.9, 2.24]) { // light on the grooves
      for (let i = 0; i < 24; i++) {
        c.beginPath()
        c.moveTo(x, y)
        c.arc(x, y, r - 2, turn - 0.36 + i * 0.03, turn - 0.33 + i * 0.03)
        c.fillStyle = `rgba(255,255,255,${0.15 * Math.sin((i + 0.5) / 24 * Math.PI)})`
        c.fill()
      }
    }
    // The panel with the time
    const [left, top] = spot(l, -0.34, l.round ? 0.14 : 0.165)
    const [right, bottom] = spot(l, 0.34, l.round ? 0.39 : 0.44)
    plate(c, left, top, right - left, bottom - top, size * 0.035, '#141316', mix(colour, 0.7), size * 0.006)
    const [bx, by] = spot(l, 0.17, l.round ? 0.365 : 0.405)
    ;[0.03, 0.055, 0.04, 0.07, 0.05, 0.03].forEach((tall, i) => {
      c.fillStyle = mix(colour, 0.6 + i * 0.07)
      c.fillRect(bx + i * size * 0.021, by - tall * size, size * 0.014, tall * size)
    })
  },
  spin(l, colour) {
    const { width } = l.gears[0]
    const [canvas, c] = sheet(width, width)
    const { size } = l
    const r = width / 2
    c.translate(r, r)
    circle(c, 0, 0, r - 1, mix(colour, 0.9))
    c.beginPath()
    c.moveTo(0, 0)
    c.arc(0, 0, r - 1, -0.5, 0.5)
    c.fillStyle = mix(colour, 0.45, 255)
    c.fill()
    c.beginPath()
    c.moveTo(0, 0)
    c.arc(0, 0, r - 1, Math.PI - 0.5, Math.PI + 0.5)
    c.fillStyle = mix(colour, 0.55)
    c.fill()
    ring(c, 0, 0, r * 0.88, Math.max(1, size * 0.005), 'rgba(255,255,255,.7)')
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = '#ffffff'
    label(c, l.name, 0, -r * 0.5, r * 1.15, size * 0.045, { fill: '#ffffff' })
    c.font = FONT.replace('{}', `${size * 0.036}px`)
    c.fillText('SIDE A', 0, r * 0.48)
    circle(c, 0, 0, r * 0.13, '#101013')
    circle(c, 0, 0, r * 0.07, '#d9dbe0')
    return [canvas]
  },
  over(c, l) { // the arm with the needle
    const { x, y, width } = l.over
    const { size } = l
    const pivot = [x + width - size * 0.055, y + size * 0.055]
    const bend = [pivot[0] - size * 0.005, y + size * 0.3]
    const tip = [bend[0] - size * 0.09, y + size * 0.395]
    c.lineCap = c.lineJoin = 'round'
    for (const [wide, style] of [[0.026, 'rgba(0,0,0,.55)'], [0.017, '#d9dbe0'], [0.006, '#ffffff']]) {
      c.beginPath()
      c.moveTo(...pivot)
      c.lineTo(...bend)
      c.lineTo(...tip)
      c.lineWidth = size * wide
      c.strokeStyle = style
      c.stroke()
    }
    c.save()
    c.translate(...tip)
    c.rotate(0.82)
    c.fillStyle = '#1b1c20'
    c.fillRect(-size * 0.018, -size * 0.012, size * 0.036, size * 0.05)
    c.restore()
    circle(c, ...pivot, size * 0.05, '#1b1c20')
    circle(c, ...pivot, size * 0.042, metal(c, ...pivot, size * 0.042, '#f0f1f4', '#80858f'))
    circle(c, ...pivot, size * 0.016, '#1b1c20')
  },
}

export const IDEAS = { orbit, koi, cat, mela, discs, vinyl }
