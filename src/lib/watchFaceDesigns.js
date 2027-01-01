/**
 * watchFaceDesigns.js — watch faces that are more than a background. Each has:
 *   layout(screen, trail): where its parts go,
 *   draw(c, l, colour): the background,
 *   digit(text, size, colour): a picture of a digit or the ':' (`minute`: the same for the minutes, if different),
 *   spin(l, colour): pictures for l.gears, which turn with the seconds (or `hand` 1: hours, 2: minutes), and over(c, l, colour): what covers them,
 *   hands(l, colour, trail): pictures of the three hands, text: the colour of the weekday and date.
 * Sizes are shares of the screen: sideways of its shorter side, up and down of its height.
 */
import { CAPITAL, even, handsFor, lettersFor, smallFor } from './watchFace'
import { circle, edge, FONT, metal, mix, outline, plate, rgb, screw, sheet } from './watchFaceDraw'

export const clear = (hex, part) => `rgba(${rgb(hex).join(',')},${part})`
export const spot = ({ width, height, size }, dx, dy) => [width / 2 + dx * size, height / 2 + dy * height]

/**
 * `digit` and `colon` are [width, height]; `rows` is where the digits start: [[x, y]] for one row, or two for the
 * hours above the minutes. `date` is the middle of the weekday and day, `half` of AM or PM, as [x, y of its middle].
 */
export function place(screen, { digit, colon, rows, colonAt, date, half }) {
  const size = Math.min(screen.width, screen.height)
  const l = { ...screen, size, digital: true, hands: [] }
  const box = ([w, h]) => ({ width: even(w * size), height: even(h * screen.height) })
  Object.assign(l, { digit: box(digit), colon: box(colon) })
  const [hours, minutes] = rows.map(([x, y]) => spot(l, x, y).map(Math.round))
  const next = minutes || [hours[0] + l.digit.width * 2 + l.colon.width, hours[1]]
  l.digitsAt = [hours[0], hours[0] + l.digit.width, next[0], next[0] + l.digit.width]
  l.tops = [hours[1], hours[1], next[1], next[1]]
  l.top = hours[1]
  ;[l.colonAt, l.colonTop] = colonAt ? spot(l, ...colonAt).map(Math.round) : [hours[0] + l.digit.width * 2, hours[1]]
  const text = lettersFor(screen.width)
  const line = (y, tall) => Math.round(y - tall * CAPITAL / 2)
  const [x, y] = spot(l, ...date)
  l.date = { ...text, weekday: [Math.round(x - text.tall * 0.75), line(y, text.tall)], day: [Math.round(x + text.tall * 1.25), line(y, text.tall)], width: text.tall * 3.7 }
  const small = smallFor(screen.width)
  if (small) {
    const [hx, hy] = spot(l, ...half)
    l.half = { ...small, at: [Math.round(hx), line(hy, small.tall)] }
  }
  return l
}

/** Something round that turns with the seconds. */
export function wheel(l, which, dx, dy, share) {
  const [x, y] = spot(l, dx, dy)
  const side = even(l.size * share * 2)
  return { which, width: side, height: side, x: Math.round(x - side / 2), y: Math.round(y - side / 2), middle: side / 2 }
}

export const area = (l, left, top, right, bottom) => {
  const [x, y] = spot(l, left, top).map(Math.round)
  const [x2, y2] = spot(l, right, bottom)
  return { x, y, width: even(x2 - x), height: even(y2 - y) }
}

/** A digit in a bold, narrow font, filling its picture. `paint(c)` may add to it. */
export function typed(text, { width, height }, fill, { font = FONT, thick = 0, paint } = {}) {
  const [canvas, c] = sheet(width, height)
  c.font = font.replace('{}', `${height}px`)
  const ink = c.measureText(text === ':' ? ':' : '0')
  const tall = text === ':' ? height * 0.72 : ink.actualBoundingBoxAscent + ink.actualBoundingBoxDescent
  const across = (width * 0.9 - thick) / Math.max(ink.width, 1)
  const up = (height * 0.95 - thick) / tall
  c.save()
  c.translate(width / 2, height / 2)
  c.scale(text === ':' ? Math.min(across, up) : across, up)
  c.textAlign = 'center'
  c.fillStyle = fill
  const own = c.measureText(text)
  const base = (own.actualBoundingBoxAscent - own.actualBoundingBoxDescent) / 2
  c.fillText(text, 0, base)
  if (thick) {
    c.lineWidth = thick / Math.max(across, up)
    c.lineJoin = 'miter'
    c.strokeStyle = fill
    c.strokeText(text, 0, base)
  }
  c.restore()
  if (paint) {
    c.globalCompositeOperation = 'source-atop'
    paint(c)
  }
  return canvas
}

function lines(c, width, height, step, style) {
  c.fillStyle = style
  for (let y = 0; y < height; y += step) c.fillRect(0, y, width, Math.max(1, step * 0.35))
}

/** The same "random" numbers each time, so that a face always looks the same. */
export function dice(seed) {
  let n = seed
  return () => {
    n = (n * 16807) % 2147483647
    return n / 2147483647
  }
}

/**
 * LNbook's own little robot, one unit tall, standing on 0, 0. `ink` is the outline and `skin` its body;
 * `arms` are the points where each hand is.
 */
function robot(c, x, y, tall, { ink, skin, screen, light, arms }) {
  c.save()
  c.translate(x, y)
  c.scale(tall, tall)
  c.lineJoin = 'round'
  c.lineCap = 'round'
  const shape = (fill, draw, wide = 0.035) => {
    c.beginPath()
    draw()
    if (fill) {
      c.fillStyle = fill
      c.fill()
    }
    c.lineWidth = wide
    c.strokeStyle = ink
    c.stroke()
  }
  for (const side of [-1, 1]) {
    shape(skin, () => c.roundRect(side * 0.12 - 0.05, -0.2, 0.1, 0.16, 0.02))
    shape(skin, () => c.roundRect(side * 0.14 - 0.09, -0.08, 0.18, 0.08, 0.035))
  }
  arms.forEach(([hx, hy], i) => {
    const from = [(i ? 1 : -1) * 0.2, -0.42]
    for (const [wide, style] of [[0.11, ink], [0.045, skin]]) {
      c.beginPath()
      c.moveTo(...from)
      c.quadraticCurveTo((from[0] + hx) / 2 + (i ? 0.05 : -0.05), Math.max(from[1], hy) + 0.05, hx, hy)
      c.lineWidth = wide
      c.strokeStyle = style
      c.stroke()
    }
    shape(skin, () => c.arc(hx, hy, 0.05, 0, 7))
  })
  shape(skin, () => c.roundRect(-0.21, -0.5, 0.42, 0.34, 0.09))
  shape(light, () => c.arc(0, -0.33, 0.06, 0, 7), 0.025)
  shape(null, () => { c.moveTo(0, -0.9); c.lineTo(0, -1) })
  shape(light, () => c.arc(0, -1, 0.04, 0, 7), 0.025)
  shape(skin, () => c.roundRect(-0.29, -0.9, 0.58, 0.4, 0.13))
  shape(screen, () => c.roundRect(-0.215, -0.83, 0.43, 0.26, 0.08), 0.025)
  c.strokeStyle = c.fillStyle = light
  c.lineWidth = 0.03
  for (const side of [-1, 1]) {
    c.beginPath()
    c.arc(side * 0.095, -0.7, 0.04, Math.PI, 0)
    c.stroke()
  }
  c.beginPath()
  c.arc(0, -0.665, 0.05, 0.3, Math.PI - 0.3)
  c.stroke()
  c.restore()
}

/* ── Camp: a big clock over a picture ─────────────────────────────── */

const camp = {
  text: '#f2f4f8',
  layout(screen) {
    const l = place(screen, { digit: [0.155, 0.165], colon: [0.07, 0.165], rows: [[-0.345, -0.325]], date: [0, -0.385], half: [0, 0.405] })
    const half = screen.round ? 0.34 : 0.41
    l.card = area(l, -half, -0.12, half, 0.35)
    const middle = [0, 0.115]
    l.gears = [wheel(l, 0, ...middle, Math.min(l.card.height / 2 / l.size, half) * 0.97)]
    const { x, y, width, height } = l.gears[0]
    l.over = { x, y, width, height } // the rest of the picture is in the background
    return l
  },
  digit: (text, size) => typed(text, size, '#f4f1e6', {
    font: '900 {} "sans-serif-black", "Arial Black", sans-serif',
    paint: c => { // worn print
      const roll = dice(text.charCodeAt(0) * 97)
      c.fillStyle = 'rgba(12,12,14,.75)'
      for (let i = 0; i < 26; i++) c.fillRect(roll() * size.width, roll() * size.height, 1 + roll() * size.width * 0.05, 1)
    },
  }),
  draw(c, l, colour) {
    const { width, height, size, card } = l
    c.fillStyle = '#0c0c0e'
    c.fillRect(0, 0, width, height)
    const roll = dice(7)
    c.strokeStyle = 'rgba(255,255,255,.07)'
    c.lineWidth = 1
    for (let i = 0; i < 26; i++) {
      const [x, y] = [roll() * width, roll() * height]
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + (roll() - 0.5) * size * 0.12, y + (roll() - 0.5) * size * 0.12)
      c.stroke()
    }
    c.beginPath()
    c.roundRect(card.x, card.y, card.width, card.height, size * 0.07)
    c.fillStyle = mix(colour, 0.5, 255)
    c.fill()
    camp.over(c, l, colour)
  },
  /** Rays of the sun. */
  spin(l, colour) {
    const { width } = l.gears[0]
    const [canvas, c] = sheet(width, width)
    const r = width / 2
    c.translate(r, r)
    const fade = c.createRadialGradient(0, 0, r * 0.2, 0, 0, r - 1)
    fade.addColorStop(0, 'rgba(255,250,225,.95)')
    fade.addColorStop(0.8, 'rgba(255,250,225,.55)')
    fade.addColorStop(1, 'rgba(255,250,225,0)')
    c.fillStyle = fade
    for (let i = 0; i < 9; i++) {
      c.beginPath()
      c.moveTo(0, 0)
      c.arc(0, 0, r - 1, i * Math.PI * 2 / 9, (i + 0.5) * Math.PI * 2 / 9)
      c.fill()
    }
    circle(c, 0, 0, r * 0.45, 'rgba(255,250,225,.9)')
    c.translate(-r, -r)
    circle(c, r, r, r * 0.02, mix(colour, 0.5, 255))
    return [canvas]
  },
  over(c, l, colour) {
    const { card, size } = l
    const ink = '#1b1d22'
    const { x, y, width, height } = card
    const ground = y + height * 0.82
    c.save()
    c.beginPath()
    c.roundRect(x, y, width, height, size * 0.07)
    c.clip()
    // Hills, and the ground
    c.fillStyle = mix(colour, 0.72)
    c.beginPath()
    c.moveTo(x, ground)
    c.quadraticCurveTo(x + width * 0.18, y + height * 0.5, x + width * 0.42, ground)
    c.quadraticCurveTo(x + width * 0.78, y + height * 0.42, x + width, ground - height * 0.1)
    c.lineTo(x + width, ground + 2)
    c.lineTo(x, ground + 2)
    c.fill()
    c.fillStyle = mix(colour, 0.5)
    c.fillRect(x, ground, width, height)
    // The fire, on two logs
    const fire = (fx, base, wide, tall, fill) => {
      c.beginPath()
      c.moveTo(fx - wide / 2, base)
      c.quadraticCurveTo(fx - wide * 0.75, base - tall * 0.5, fx - wide * 0.15, base - tall * 0.72)
      c.quadraticCurveTo(fx - wide * 0.05, base - tall * 0.5, fx + wide * 0.08, base - tall)
      c.quadraticCurveTo(fx + wide * 0.75, base - tall * 0.5, fx + wide / 2, base)
      c.closePath()
      c.fillStyle = fill
      c.fill()
    }
    const fx = x + width * 0.74, base = ground + height * 0.03
    c.lineJoin = c.lineCap = 'round'
    fire(fx, base, width * 0.2, height * 0.43, '#d8352b')
    c.lineWidth = size * 0.01
    c.strokeStyle = ink
    c.stroke()
    fire(fx, base, width * 0.14, height * 0.3, '#ff8a1f')
    fire(fx, base, width * 0.075, height * 0.18, '#ffe066')
    for (const side of [-1, 1]) {
      for (const [wide, style] of [[0.055, ink], [0.036, '#8a5a34']]) {
        c.beginPath()
        c.moveTo(fx - side * width * 0.12, base + height * 0.055)
        c.lineTo(fx + side * width * 0.12, base - height * 0.005)
        c.lineWidth = size * wide
        c.strokeStyle = style
        c.stroke()
      }
    }
    // The robot holds a marshmallow into it
    const [rx, tall] = [x + width * 0.3, height * 0.74]
    const hand = [rx + tall * 0.36, ground + height * 0.05 - tall * 0.42]
    const end = [fx - width * 0.02, base - height * 0.47]
    c.beginPath()
    c.moveTo(hand[0] - size * 0.02, hand[1] + size * 0.01)
    c.lineTo(...end)
    c.lineWidth = size * 0.012
    c.strokeStyle = '#5b3a20'
    c.stroke()
    c.beginPath()
    c.roundRect(end[0] - size * 0.025, end[1] - size * 0.022, size * 0.05, size * 0.044, size * 0.012)
    c.fillStyle = '#fff8ec'
    c.fill()
    c.lineWidth = size * 0.008
    c.strokeStyle = ink
    c.stroke()
    robot(c, rx, ground + height * 0.05, tall, { ink, skin: '#4f7fd6', screen: '#16233f', light: '#ffe066', arms: [[-0.34, -0.62], [0.36, -0.42]] })
    c.restore()
    c.beginPath()
    c.roundRect(x + size * 0.012, y + size * 0.012, width - size * 0.024, height - size * 0.024, size * 0.06)
    c.lineWidth = size * 0.01
    c.strokeStyle = mix(colour, 0.3, 255)
    c.stroke()
  },
}

/* ── Terminal: an old screen in one colour ────────────────────────── */

const terminal = {
  text: '#eafff0',
  layout(screen) {
    const l = place(screen, { digit: [0.15, 0.2], colon: [0.28, 0.02], rows: [[-0.37, -0.205], [-0.37, 0.035]], colonAt: [-0.36, 0.005], date: [0.06, -0.29], half: [-0.24, -0.29] })
    l.gears = [wheel(l, 0, 0.19, 0.01, 0.185)]
    l.over = area(l, 0.03, -0.16, 0.35, 0.175)
    return l
  },
  digit(text, size, colour) {
    if (text === ':') {
      const [canvas, c] = sheet(size.width, size.height)
      c.fillStyle = clear(colour, 0.55)
      c.fillRect(0, Math.floor(size.height / 2) - 1, size.width, 2)
      return canvas
    }
    return typed(text, size, mix(colour, 0.85, 255), { paint: c => lines(c, size.width, size.height, 4, 'rgba(0,20,8,.4)') })
  },
  draw(c, l, colour) {
    const { width, height, size } = l
    const [x, y] = [width / 2, height / 2]
    c.fillStyle = metal(c, x, y, size * 0.6, mix(colour, 0.1, 62), '#15170f')
    c.fillRect(0, 0, width, height)
    // The screen in its frame
    outline(c, l, 0.055)
    const glow = c.createRadialGradient(x, y, 0, x, y, height * 0.5)
    glow.addColorStop(0, mix(colour, 0.27))
    glow.addColorStop(0.75, mix(colour, 0.1))
    glow.addColorStop(1, '#020503')
    c.fillStyle = glow
    c.fill()
    c.lineWidth = size * 0.014
    c.strokeStyle = '#050605'
    c.stroke()
    c.save()
    c.clip()
    lines(c, width, height, 4, 'rgba(0,0,0,.28)')
    c.restore()
    outline(c, l, 0.035)
    c.lineWidth = size * 0.005
    c.strokeStyle = 'rgba(255,255,255,.14)'
    c.stroke()
    const line = (x1, y1, x2, y2, part = 0.75) => {
      c.beginPath()
      c.moveTo(...spot(l, x1, y1))
      c.lineTo(...spot(l, x2, y2))
      c.lineWidth = Math.max(1, size * 0.006)
      c.strokeStyle = clear(colour, part)
      c.stroke()
    }
    line(-0.35, -0.245, 0.35, -0.245)
    for (const end of [-0.35, 0.35]) line(end, -0.245, end, -0.225)
    // A scope behind the robot
    const [sx, sy] = spot(l, 0.19, 0.01)
    for (const share of [0.185, 0.125, 0.065]) {
      c.beginPath()
      c.arc(sx, sy, size * share, 0, 7)
      c.lineWidth = Math.max(1, size * 0.005)
      c.strokeStyle = clear(colour, 0.4)
      c.stroke()
    }
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6
      c.beginPath()
      c.moveTo(sx + Math.cos(a) * size * 0.172, sy + Math.sin(a) * size * 0.172)
      c.lineTo(sx + Math.cos(a) * size * 0.185, sy + Math.sin(a) * size * 0.185)
      c.strokeStyle = clear(colour, 0.9)
      c.stroke()
    }
    // A label and a row of blocks
    line(-0.33, 0.275, 0.33, 0.275)
    c.font = FONT.replace('{}', `${size * 0.062}px`)
    c.textBaseline = 'middle'
    c.textAlign = 'left'
    c.fillStyle = mix(colour, 0.95)
    c.fillText('LNBOOK', ...spot(l, -0.27, 0.318))
    const [bx, by] = spot(l, 0, 0.318)
    for (let i = 0; i < 10; i++) {
      c.fillStyle = clear(colour, 0.25 + i * 0.07)
      c.fillRect(bx + i * size * 0.027, by - size * 0.019, size * 0.02, size * 0.038)
    }
    c.textAlign = 'start'
    c.textBaseline = 'alphabetic'
    for (const [dx, dy] of [[-0.1, -0.455], [0.1, -0.455], [-0.1, 0.455], [0.1, 0.455]]) screw(c, ...edge(l, Math.atan2(dx, -dy), 0.028), size * 0.013, dx * 9 + dy)
  },
  /** The beam of the scope. */
  spin(l, colour) {
    const { width } = l.gears[0]
    const [canvas, c] = sheet(width, width)
    const r = width / 2
    const steps = 60
    c.translate(r, r)
    for (let i = 0; i < steps; i++) {
      const a = -Math.PI / 2 - (i + 1) / steps * 1.5
      c.beginPath()
      c.moveTo(0, 0)
      c.arc(0, 0, r - 2, a, a + 1.5 / steps)
      c.fillStyle = clear(colour, 0.9 * (1 - i / steps) ** 1.2)
      c.fill()
    }
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(0, 2 - r)
    c.lineWidth = Math.max(1.5, l.size * 0.008)
    c.strokeStyle = mix(colour, 0.7, 255)
    c.stroke()
    return [canvas]
  },
  over(c, l, colour) {
    const tall = l.over.height * 0.86
    const [x] = spot(l, 0.19, 0)
    robot(c, x, l.over.y + l.over.height - 4, tall, { ink: mix(colour, 0.22), skin: mix(colour, 0.8), screen: mix(colour, 0.15), light: mix(colour, 0.6, 255), arms: [[-0.33, -0.27], [0.34, -0.66]] })
    c.globalCompositeOperation = 'source-atop'
    c.fillStyle = 'rgba(0,15,5,.25)'
    for (let y = l.over.y - l.over.y % 4; y < l.over.y + l.over.height; y += 4) c.fillRect(l.over.x, y, l.over.width, 1)
    c.globalCompositeOperation = 'source-over'
  },
}

/* ── Panels: a colour strip with the time, and light panels ───────── */

const STRIP = -0.15 // where it ends

const panels = {
  text: '#24272d',
  layout(screen, trail) {
    const l = place(screen, { digit: [0.125, 0.205], colon: [0.2, 0.02], rows: [[-0.42, -0.222], [-0.42, 0.017]], colonAt: [-0.395, -0.01], date: [0.12, -0.265], half: [0.12, 0.265] })
    return { ...l, hands: handsFor(screen, trail) }
  },
  digit(text, size, colour) {
    if (text === ':') return sheet(size.width, size.height)[0]
    return typed(text, size, mix(colour, 0.95))
  },
  minute: (text, size, colour) => typed(text, size, mix(colour, 0.25, 255)),
  draw(c, l, colour) {
    const { width, height, size } = l
    const [x, y] = [width / 2, height / 2]
    const [split] = spot(l, STRIP, 0)
    c.fillStyle = '#e9eaec'
    c.fillRect(0, 0, width, height)
    const rows = [-0.5, -0.155, 0.155, 0.5]
    for (let i = 0; i < 3; i++) {
      const [, from] = spot(l, 0, rows[i])
      const [, to] = spot(l, 0, rows[i + 1])
      const sheen = c.createLinearGradient(0, from, 0, to)
      sheen.addColorStop(0, '#ffffff')
      sheen.addColorStop(1, '#d3d5d9')
      c.fillStyle = sheen
      c.fillRect(split, from, width - split, to - from)
      if (i) {
        c.fillStyle = 'rgba(0,0,0,.38)'
        c.fillRect(split, from - size * 0.011, width - split, size * 0.011)
        c.fillStyle = '#ffffff'
        c.fillRect(split, from, width - split, size * 0.007)
      }
    }
    const strip = c.createLinearGradient(0, 0, split, 0)
    strip.addColorStop(0, mix(colour, 0.05))
    strip.addColorStop(1, mix(colour, 0.5))
    c.fillStyle = strip
    c.fillRect(0, 0, split, height)
    const dim = c.createLinearGradient(0, 0, 0, height)
    dim.addColorStop(0, 'rgba(0,0,0,.75)')
    dim.addColorStop(0.35, 'rgba(0,0,0,0)')
    dim.addColorStop(0.65, 'rgba(0,0,0,0)')
    dim.addColorStop(1, 'rgba(0,0,0,.75)')
    c.fillStyle = dim
    c.fillRect(0, 0, split, height)
    c.fillStyle = 'rgba(0,0,0,.35)'
    c.fillRect(split, 0, size * 0.008, height)
    // Rings around the middle, on the panels only
    c.save()
    c.beginPath()
    c.rect(split + size * 0.008, 0, width, height)
    c.clip()
    for (let i = 0; i < 4; i++) {
      c.beginPath()
      c.arc(x, y, size * (0.07 + i * 0.019), 0, 7)
      c.lineWidth = size * 0.007
      c.strokeStyle = `rgba(90,95,105,${0.4 - i * 0.07})`
      c.stroke()
    }
    c.restore()
    const ink = mix(colour, 0.62)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = ink
    c.font = FONT.replace('{}', `${size * 0.088}px`)
    for (const hour of [12, 1, 2, 3, 4, 5, 6]) {
      const [px, py] = edge(l, hour * Math.PI / 6, 0.07)
      if (hour % 3 === 0) c.fillText(String(hour), px, py)
      else circle(c, px, py, size * 0.012, ink)
    }
    c.textAlign = 'start'
    c.textBaseline = 'alphabetic'
    const shade = c.createRadialGradient(x, y, size * 0.4, x, y, Math.hypot(width, height) / 2)
    shade.addColorStop(0, 'rgba(0,0,0,0)')
    shade.addColorStop(1, 'rgba(0,0,0,.42)')
    c.fillStyle = shade
    c.fillRect(0, 0, width, height)
  },
  hands: ({ hands, size }, colour, trail) => hands.map((one, which) => {
    const { width, height, middle, hub } = one
    const [canvas, c] = sheet(width, height)
    const x = width / 2
    if (which === 2) {
      if (trail) trail(c, one, colour)
      c.fillStyle = '#101113'
      c.fillRect(x - size * 0.004, 1, size * 0.008, middle)
      circle(c, x, middle, hub * 0.48, '#b9bcc2')
      circle(c, x, middle, hub * 0.4, '#f6f7f8')
      return canvas
    }
    const half = width * (which ? 0.27 : 0.32)
    c.beginPath()
    c.roundRect(x - half, 1, half * 2, height - 2, half * 0.35)
    c.fillStyle = mix(colour, 0.5)
    c.fill()
    c.lineWidth = size * 0.005
    c.strokeStyle = mix(colour, 0.22)
    c.stroke()
    circle(c, x, middle, width * 0.48, metal(c, x, middle, width * 0.48, '#ffffff', '#c4c7cd'))
    return canvas
  }),
}

/* ── Circuit: a board with plates, fans and skeleton hands ────────── */

const circuit = {
  text: '#f2efe9',
  layout(screen, trail) {
    const l = place(screen, { digit: [0.082, 0.105], colon: [0.035, 0.105], rows: [[-0.04, -0.215]], date: [0.05, -0.305], half: [0.245, 0.19] })
    l.hands = handsFor(screen, trail)
    l.gears = [wheel(l, 0, -0.215, 0.2, 0.1), wheel(l, 0, -0.245, -0.13, 0.075)].map((one, which) => ({ ...one, which }))
    return l
  },
  digit: (text, size) => typed(text, size, '#f6f2ea'),
  draw(c, l, colour) {
    const { width, height, size } = l
    const board = c.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, height * 0.6)
    board.addColorStop(0, mix(colour, 0.34))
    board.addColorStop(1, mix(colour, 0.1))
    c.fillStyle = board
    c.fillRect(0, 0, width, height)
    // Traces run along a grid and end in a ring
    const roll = dice(29)
    const step = size * 0.036
    c.lineJoin = 'round'
    for (let i = 0; i < 64; i++) {
      let [x, y] = [Math.round(roll() * width / step) * step, Math.round(roll() * height / step) * step]
      const style = mix(colour, 0.38 + roll() * 0.42)
      const from = [x, y]
      let way = Math.floor(roll() * 4) * 2
      c.beginPath()
      c.moveTo(x, y)
      for (let k = 0; k < 3; k++) {
        const far = (2 + Math.floor(roll() * 4)) * step
        x += Math.round(Math.cos(way * Math.PI / 4)) * far
        y += Math.round(Math.sin(way * Math.PI / 4)) * far
        c.lineTo(x, y)
        way += roll() < 0.5 ? 1 : -1
      }
      c.lineWidth = size * 0.005
      c.strokeStyle = style
      c.stroke()
      for (const end of [from, [x, y]]) {
        circle(c, ...end, size * 0.011, style)
        circle(c, ...end, size * 0.005, '#120c08')
      }
    }
    // Chips
    for (const [dx, dy, w, h] of [[0.09, 0.02, 0.12, 0.07], [-0.06, 0.34, 0.15, 0.07], [-0.36, 0.03, 0.08, 0.1], [0.34, -0.02, 0.07, 0.12], [-0.13, -0.34, 0.1, 0.06]]) {
      const [x, y] = spot(l, dx, dy)
      const [cw, ch] = [w * size, h * size]
      c.fillStyle = '#b8b2a8'
      for (let k = 0; k < 5; k++) c.fillRect(x - cw / 2 + cw * (k + 0.3) / 5, y - ch / 2 - size * 0.008, cw * 0.08, ch + size * 0.016)
      plate(c, x - cw / 2, y - ch / 2, cw, ch, size * 0.008, '#17181b', '#3c3e44', size * 0.003)
    }
    c.fillStyle = '#a8a39a'
    c.font = FONT.replace('{}', `${size * 0.036}px`)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText('LNBOOK', ...spot(l, -0.06, 0.341))
    c.textAlign = 'start'
    c.textBaseline = 'alphabetic'
    // A steel rim with a light at each hour
    outline(c, l, 0.03)
    c.lineWidth = size * 0.05
    c.strokeStyle = metal(c, width / 2, height / 2, size * 0.5, '#8f8b86', '#45423f')
    c.stroke()
    for (const inset of [0.005, 0.056]) {
      outline(c, l, inset)
      c.lineWidth = size * 0.006
      c.strokeStyle = '#1a1918'
      c.stroke()
    }
    for (let i = 0; i < 60; i++) {
      const [x, y] = edge(l, i * Math.PI / 30, 0.03)
      if (i % 5) circle(c, x, y, size * 0.004, '#1f1d1b')
      else {
        circle(c, x, y, size * 0.016, '#1a1918')
        circle(c, x, y, size * 0.011, i % 15 ? '#e9e4da' : mix(colour, 0.8, 255))
      }
    }
    // Wells for the fans
    for (const one of l.gears) {
      const [x, y, r] = [one.x + one.middle, one.y + one.middle, one.middle]
      circle(c, x, y, r * 1.2, metal(c, x, y, r * 1.2, '#8f8b86', '#3d3b38'))
      circle(c, x, y, r * 1.06, '#0c0b0b')
      for (let k = 0; k < 4; k++) screw(c, x + Math.cos(k * Math.PI / 2 + 0.78) * r * 1.13, y + Math.sin(k * Math.PI / 2 + 0.78) * r * 1.13, size * 0.009, k)
    }
    // Plates for the date, the time and the half of the day
    const { date, digit, top, digitsAt, half } = l
    const dark = 'rgba(14,13,13,.88)'
    const middle = (date.weekday[0] * 1.25 + date.day[0] * 0.75) / 2
    plate(c, middle - date.width / 2 - size * 0.02, date.day[1] - date.tall * 0.24, date.width + size * 0.04, date.tall * (CAPITAL + 0.48), size * 0.014, dark, '#8f8b86', size * 0.005)
    const pad = size * 0.022
    plate(c, digitsAt[0] - pad, top - pad * 0.7, digitsAt[3] + digit.width - digitsAt[0] + pad * 2, digit.height + pad * 1.4, size * 0.014, dark, mix(colour, 0.85), size * 0.006)
    if (half) plate(c, half.at[0] - half.tall * 1.25, half.at[1] - half.tall * 0.35, half.tall * 2.5, half.tall * (CAPITAL + 0.7), size * 0.014, dark, '#8f8b86', size * 0.005)
  },
  /** Two fans. */
  spin: (l, colour) => l.gears.map(({ width }, which) => {
    const [canvas, c] = sheet(width, width)
    const r = width / 2
    c.translate(r, r)
    const blades = which ? 5 : 7
    for (let i = 0; i < blades; i++) {
      c.rotate(Math.PI * 2 / blades)
      c.beginPath()
      c.moveTo(r * 0.18, 0)
      c.quadraticCurveTo(r * 0.45, -r * 0.42, r * 0.88, -r * 0.36)
      c.quadraticCurveTo(r * 1.02, -r * 0.1, r * 0.9, r * 0.12)
      c.quadraticCurveTo(r * 0.5, -r * 0.05, r * 0.18, r * 0.2)
      const sheen = c.createLinearGradient(0, -r * 0.4, 0, r * 0.2)
      sheen.addColorStop(0, i ? '#a8a39a' : mix(colour, 0.95)) // one blade in colour, to see it turn
      sheen.addColorStop(1, '#37352f')
      c.fillStyle = sheen
      c.fill()
    }
    circle(c, 0, 0, r * 0.27, metal(c, 0, 0, r * 0.27, '#c9c4bb', '#4b4843'))
    circle(c, 0, 0, r * 0.1, mix(colour, 0.9))
    return canvas
  }),
  hands: ({ hands, size }, colour, trail) => hands.map((one, which) => {
    const { width, height, middle, hub } = one
    const [canvas, c] = sheet(width, height)
    const x = width / 2
    if (which === 2) {
      if (trail) trail(c, one, colour)
      c.beginPath()
      c.moveTo(x, 1)
      c.lineTo(x + size * 0.005, middle)
      c.lineTo(x - size * 0.005, middle)
      c.fillStyle = mix(colour, 0.9, 255)
      c.fill()
      circle(c, x, middle, hub * 0.46, mix(colour, 0.85))
      circle(c, x, middle, hub * 0.2, '#16130f')
      return canvas
    }
    // An open frame with a light strip inside
    const half = width * 0.33
    c.beginPath()
    c.moveTo(x, 1)
    c.lineTo(x + half, middle * 0.16)
    c.lineTo(x + half * 0.7, height - 1)
    c.lineTo(x - half * 0.7, height - 1)
    c.lineTo(x - half, middle * 0.16)
    c.closePath()
    c.moveTo(x - half * 0.55, middle * 0.52)
    c.lineTo(x - half * 0.45, middle * 0.84)
    c.lineTo(x + half * 0.45, middle * 0.84)
    c.lineTo(x + half * 0.55, middle * 0.52)
    c.closePath()
    c.fillStyle = metal(c, x, middle * 0.5, width, '#e6e2da', '#8b867d')
    c.fill('evenodd')
    c.lineWidth = Math.max(1, size * 0.004)
    c.strokeStyle = '#14110e'
    c.stroke()
    c.beginPath()
    c.roundRect(x - half * 0.36, middle * 0.14, half * 0.72, middle * 0.34, half * 0.3)
    c.fillStyle = '#fff3cf'
    c.fill()
    circle(c, x, middle, width * 0.48, '#14110e')
    circle(c, x, middle, width * 0.42, metal(c, x, middle, width * 0.42, '#d9d5cd', '#6f6b64'))
    return canvas
  }),
}

/* ── Retro: liquid crystal windows in chrome ──────────────────────── */

const LCD = '#a9bb78', LCD_INK = '#14180e'
const SEGMENTS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg']

/** Seven bars, slightly leaning. Which are on is a string of letters. */
function segments(c, x, y, width, height, on, style) {
  const t = Math.min(width * 0.17, height * 0.1)
  const [w, h] = [width * 0.74, height * 0.94]
  c.save()
  c.translate(x + width * 0.17, y + height * 0.03)
  c.transform(1, 0, -0.07, 1, h * 0.035, 0)
  c.fillStyle = style
  const gap = t * 0.14
  const bar = (x1, y1, x2, y2) => {
    const across = y1 === y2
    const [a, b] = across ? [[1, 0], [0, 1]] : [[0, 1], [1, 0]]
    const point = (px, py, along, aside) => c.lineTo(px + (a[0] * along + b[0] * aside) * t, py + (a[1] * along + b[1] * aside) * t)
    c.beginPath()
    point(x1 + a[0] * gap, y1 + a[1] * gap, 0, 0)
    point(x1 + a[0] * gap, y1 + a[1] * gap, 0.5, 0.5)
    point(x2 - a[0] * gap, y2 - a[1] * gap, -0.5, 0.5)
    point(x2 - a[0] * gap, y2 - a[1] * gap, 0, 0)
    point(x2 - a[0] * gap, y2 - a[1] * gap, -0.5, -0.5)
    point(x1 + a[0] * gap, y1 + a[1] * gap, 0.5, -0.5)
    c.fill()
  }
  const [l, r, top, mid, low] = [t / 2, w - t / 2, t / 2, h / 2, h - t / 2]
  const where = { a: [l, top, r, top], b: [r, top, r, mid], c: [r, mid, r, low], d: [l, low, r, low], e: [l, mid, l, low], f: [l, top, l, mid], g: [l, mid, r, mid] }
  for (const one of on) bar(...where[one])
  c.restore()
}

const retro = {
  text: LCD_INK,
  layout(screen) {
    const l = place(screen, { digit: [0.13, 0.17], colon: [0.045, 0.17], rows: [[-0.355, -0.105]], date: [0, -0.285], half: [0.3, 0.035] })
    l.gears = [wheel(l, 0, 0, 0.3, 0.092)]
    return l
  },
  digit(text, { width, height }) {
    const [canvas, c] = sheet(width, height)
    if (text === ':') {
      c.fillStyle = LCD_INK
      const dot = width * 0.42
      for (const part of [0.3, 0.64]) c.fillRect((width - dot) / 2, height * part, dot, dot)
    } else segments(c, 0, 0, width, height, SEGMENTS[text], LCD_INK)
    return canvas
  },
  draw(c, l, colour) {
    const { width, height, size, digit, digitsAt, top } = l
    c.fillStyle = '#131314'
    c.fillRect(0, 0, width, height)
    const roll = dice(11)
    for (let i = 0; i < 2600; i++) { // leather
      c.fillStyle = roll() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.4)'
      c.fillRect(roll() * width, roll() * height, 1 + roll() * 2, 1 + roll() * 1.5)
    }
    // Stripes behind the windows
    const shades = [mix(colour, 0.75), mix(colour, 0.95), mix(colour, 0.6, 255)]
    for (const dy of [-0.285, 0.3]) {
      const [, y] = spot(l, 0, dy)
      shades.forEach((style, i) => {
        c.fillStyle = style
        c.fillRect(0, y + (i - 1.5) * size * 0.032, width, size * 0.024)
      })
    }
    const window = (x, y, w, h, radius) => {
      const frame = size * 0.03
      plate(c, x - frame, y - frame, w + frame * 2, h + frame * 2, radius + frame, metal(c, x + w / 2, y + h / 2, w * 0.55, '#f0f0f0', '#77797d'), '#0a0a0a', size * 0.005)
      c.beginPath()
      c.roundRect(x - frame * 0.35, y - frame * 0.35, w + frame * 0.7, h + frame * 0.7, radius + frame * 0.35)
      c.fillStyle = '#26282a'
      c.fill()
      const glass = c.createLinearGradient(0, y, 0, y + h)
      glass.addColorStop(0, '#8fa163')
      glass.addColorStop(0.25, LCD)
      glass.addColorStop(1, '#b7c887')
      c.beginPath()
      c.roundRect(x, y, w, h, radius)
      c.fillStyle = glass
      c.fill()
    }
    const at = (dx, dy, w, h) => {
      const [x, y] = spot(l, dx, dy)
      window(x - w * size / 2, y - h * size / 2, w * size, h * size, Math.min(h * size * 0.3, size * 0.05))
    }
    at(0, -0.285, 0.44, 0.135)
    const wide = 0.8
    const pad = size * 0.032
    const [mx] = spot(l, -wide / 2, 0)
    window(mx, top - pad, wide * size, digit.height + pad * 2, size * 0.045)
    for (const side of [-1, 1]) screw(c, width / 2 + side * (wide / 2 + 0.048) * size, top + digit.height / 2, size * 0.02, side)
    digitsAt.forEach(x => segments(c, x, top, digit.width, digit.height, 'abcdefg', 'rgba(20,24,14,.09)'))
    // A round window for the seconds
    const [x, y] = spot(l, 0, 0.3)
    circle(c, x, y, size * 0.132, metal(c, x, y, size * 0.132, '#f0f0f0', '#77797d'))
    circle(c, x, y, size * 0.112, '#26282a')
    circle(c, x, y, size * 0.103, LCD)
    for (let i = 0; i < 12; i++) block(c, x, y, size, i * Math.PI / 6, 'rgba(20,24,14,.16)')
    c.fillStyle = LCD_INK
    c.font = FONT.replace('{}', `${size * 0.052}px`)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText('SEC', x, y + size * 0.003)
    c.textAlign = 'start'
    c.textBaseline = 'alphabetic'
  },
  spin(l) {
    const { width } = l.gears[0]
    const [canvas, c] = sheet(width, width)
    block(c, width / 2, width / 2, l.size, 0, LCD_INK)
    return [canvas]
  },
}

/** One step of the ring of seconds. */
function block(c, x, y, size, angle, style) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.fillStyle = style
  c.fillRect(-size * 0.0125, -size * 0.088, size * 0.025, size * 0.03)
  c.restore()
}

/* ── Notebook: a page with handwriting ────────────────────────────── */

const PEN = '#25304d'
// Strokes of the pen in a box of 10 by 16
const STROKES = {
  0: [[6, 1, 2, 3, 1.5, 9, 3, 14, 6, 15, 8.6, 11, 8.6, 5, 6.4, 1, 4.6, 1.4]],
  1: [[3, 4, 5.6, 1, 5.3, 8, 5, 15.2]],
  2: [[1.6, 4.4, 3.6, 1.2, 7.4, 1.6, 7.8, 5, 4.6, 10, 1.4, 14.6, 4.6, 14, 8.8, 14.6]],
  3: [[1.8, 2.4, 5, 0.9, 8, 3, 6.4, 6.6, 3.8, 7.4], [3.8, 7.4, 8, 8.2, 8.4, 12, 5.4, 15, 1.4, 13.6]],
  4: [[4.4, 1, 2.6, 5.6, 1.4, 9.4, 4.6, 9.4, 9, 9], [7, 4.4, 6.7, 9.6, 6.4, 15.4]],
  5: [[8.4, 1.2, 5.4, 1.3, 2.8, 1.6, 2.2, 6.6, 5.6, 5.8, 8.6, 8.8, 7.2, 13.6, 4, 15, 1.4, 13.6]],
  6: [[7.4, 1, 3.6, 4.6, 1.6, 10.4, 3.4, 14.8, 7, 14.4, 8.4, 11, 6, 8.2, 2.6, 10]],
  7: [[1.4, 1.8, 5, 1.5, 8.8, 1.4, 6.4, 7, 4.2, 15.2], [3.4, 8, 5.6, 7.7, 7.8, 7.6]],
  8: [[7.8, 3, 5, 0.9, 2.2, 3.2, 4.8, 7.2, 8, 10.6, 6.6, 14.6, 3, 14.6, 1.8, 11.4, 5, 7.4, 7.8, 4.4, 7.6, 2.8]],
  9: [[8, 4, 5.2, 1, 2, 3.6, 2.6, 7.4, 6, 7.4, 8, 4, 8, 9, 6.8, 15.2]],
  ':': [[5, 5, 5.3, 5.5], [4.8, 11, 5.1, 11.5]],
}

/** A soft line through these points. */
function stroke(c, points) {
  c.beginPath()
  c.moveTo(points[0], points[1])
  for (let i = 2; i < points.length - 2; i += 2) c.quadraticCurveTo(points[i], points[i + 1], (points[i] + points[i + 2]) / 2, (points[i + 1] + points[i + 3]) / 2)
  c.lineTo(...points.slice(-2))
  c.stroke()
}

const notebook = {
  text: PEN,
  layout(screen) {
    const l = place(screen, { digit: [0.108, 0.14], colon: [0.05, 0.14], rows: [[-0.19, -0.345]], date: [0.06, -0.125], half: [0.345, -0.235] })
    l.gears = [wheel(l, 0, 0.21, 0.26, 0.08)]
    return l
  },
  digit(text, { width, height }) {
    const [canvas, c] = sheet(width, height)
    const times = height / 17
    c.translate(width / 2, height / 2)
    c.scale(Math.min(times, width / 10.5), times)
    c.translate(-5, -8)
    c.lineWidth = text === ':' ? 1.9 : 1.15
    c.lineCap = c.lineJoin = 'round'
    c.strokeStyle = PEN
    STROKES[text].forEach(points => stroke(c, points))
    return canvas
  },
  draw(c, l, colour) {
    const { width, height, size } = l
    c.fillStyle = '#efe6d4'
    c.fillRect(0, 0, width, height)
    const roll = dice(5)
    for (let i = 0; i < 900; i++) {
      c.fillStyle = `rgba(120,90,50,${roll() * 0.07})`
      c.fillRect(roll() * width, roll() * height, 1 + roll() * 3, 1)
    }
    // Lines and the margin
    c.lineWidth = Math.max(1, size * 0.004)
    for (let dy = -0.42; dy < 0.5; dy += 0.1125) {
      const [, y] = spot(l, 0, dy)
      c.beginPath()
      c.moveTo(0, y + size * 0.006)
      c.lineTo(width, y - size * 0.006)
      c.strokeStyle = 'rgba(70,110,170,.32)'
      c.stroke()
    }
    const [margin] = spot(l, -0.31, 0)
    c.beginPath()
    c.moveTo(margin - size * 0.006, 0)
    c.lineTo(margin + size * 0.006, height)
    c.strokeStyle = 'rgba(205,70,70,.55)'
    c.stroke()
    // The spiral
    for (let dy = -0.3; dy < 0.34; dy += 0.1) {
      const [x, y] = l.round ? edge(l, -Math.PI / 2 + dy * 2.1, 0.05) : spot(l, -0.435, dy)
      circle(c, x, y, size * 0.019, '#3a332a')
      c.beginPath()
      c.moveTo(x, y)
      c.quadraticCurveTo(x - size * 0.03, y - size * 0.045, x - size * 0.09, y - size * 0.02)
      c.lineWidth = size * 0.012
      c.strokeStyle = '#4b4d52'
      c.stroke()
      c.lineWidth = size * 0.004
      c.strokeStyle = '#c9ccd2'
      c.stroke()
    }
    // What is written on it
    const write = (text, dx, dy, tall) => {
      c.save()
      c.translate(...spot(l, dx, dy))
      c.rotate(-0.025)
      c.font = `${tall * size}px "Segoe Print", "Dancing Script", cursive`
      c.fillStyle = PEN
      c.fillText(text, 0, 0)
      c.restore()
    }
    c.save()
    c.translate(...spot(l, -0.27, 0.095))
    c.rotate(-0.02)
    c.fillStyle = clear(colour, 0.72)
    c.beginPath()
    c.roundRect(-size * 0.015, -size * 0.062, size * 0.66, size * 0.085, size * 0.008)
    c.fill()
    c.restore()
    write('Today:', -0.27, -0.015, 0.072)
    write('one step at a time', -0.27, 0.095, 0.068)
    c.lineCap = c.lineJoin = 'round'
    c.strokeStyle = PEN
    c.lineWidth = size * 0.007
    const [sx, sy] = spot(l, -0.13, 0.26) // a star
    c.beginPath()
    for (let i = 0; i <= 5; i++) c.lineTo(sx + Math.sin(i * Math.PI * 0.8) * size * 0.05, sy - Math.cos(i * Math.PI * 0.8) * size * 0.05)
    c.stroke()
    // A clock for the seconds
    const [x, y] = spot(l, 0.21, 0.26)
    const ring = []
    for (let i = 0; i <= 26; i++) ring.push(x + Math.cos(i * 0.262) * size * (0.098 + Math.sin(i * 1.7) * 0.002), y + Math.sin(i * 0.262) * size * (0.097 + Math.cos(i * 1.3) * 0.002))
    stroke(c, ring)
    for (let i = 0; i < 12; i++) {
      const [sin, cos] = [Math.sin(i * Math.PI / 6), Math.cos(i * Math.PI / 6)]
      c.beginPath()
      c.moveTo(x + sin * size * (i % 3 ? 0.085 : 0.078), y - cos * size * (i % 3 ? 0.085 : 0.078))
      c.lineTo(x + sin * size * 0.09, y - cos * size * 0.09)
      c.stroke()
    }
    const shade = c.createRadialGradient(width / 2, height / 2, size * 0.38, width / 2, height / 2, Math.hypot(width, height) / 2)
    shade.addColorStop(0, 'rgba(70,45,15,0)')
    shade.addColorStop(1, 'rgba(70,45,15,.4)')
    c.fillStyle = shade
    c.fillRect(0, 0, width, height)
  },
  spin(l) {
    const { width, middle } = l.gears[0]
    const [canvas, c] = sheet(width, width)
    c.lineCap = 'round'
    c.lineWidth = l.size * 0.01
    c.strokeStyle = '#c23b3b'
    stroke(c, [middle, middle + width * 0.12, middle + 0.5, middle * 0.7, middle, width * 0.09])
    circle(c, middle, middle, l.size * 0.011, '#c23b3b')
    return [canvas]
  },
}

export const DESIGNS = { camp, terminal, panels, circuit, retro, notebook }
