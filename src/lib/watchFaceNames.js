/**
 * watchFaceNames.js — watch faces made around the wearer's own name (l.name, never empty). Made up like watchFaceDesigns.js.
 * A name can be in any script and of any length, so it is always fitted into its place.
 */
import { clear, dice, place, spot, typed, wheel } from './watchFaceDesigns'
import { circle, FONT, label, metal, mix, plate, rgb, sheet } from './watchFaceDraw'
import { rider, riders, ring, stars } from './watchFaceIdeas'

const SCRIPT = 'bold {} "Dancing Script", "Segoe Script", cursive'
const HEAVY = '900 {} "sans-serif-black", "Arial Black", "Roboto", sans-serif'

/** A word in the middle of dx, dy, in shares of the screen. */
const word = (c, l, text, dx, dy, wide, tall, look) => label(c, text, ...spot(l, dx, dy), wide * l.size, tall * l.size, look)

/** A petalled wheel, as painted on trucks. */
function flower(c, r, petals, colours) {
  circle(c, 0, 0, r, colours[0])
  for (const [count, far, wide, style] of [[petals, 0.95, 0.3, colours[1]], [petals, 0.66, 0.22, colours[2]]]) {
    for (let i = 0; i < count; i++) {
      c.save()
      c.rotate((i + (far < 0.9 ? 0.5 : 0)) * Math.PI * 2 / count)
      c.beginPath()
      c.moveTo(0, 0)
      c.quadraticCurveTo(r * wide, -r * far * 0.6, 0, -r * far)
      c.quadraticCurveTo(-r * wide, -r * far * 0.6, 0, 0)
      c.fillStyle = style
      c.fill()
      c.restore()
    }
  }
  circle(c, 0, 0, r * 0.2, colours[3])
}

/* ── Neon: the name as a sign on a brick wall ─────────────────────── */

const TUBE = 0.455

const neon = {
  named: true,
  text: '#ffe9f4',
  layout(screen) {
    const l = place(screen, { digit: [0.145, 0.19], colon: [0.06, 0.19], rows: [[-0.32, -0.085]], date: [0, 0.2], half: [0, 0.295] })
    l.gears = [rider(l, 0, 3, [0, 0], TUBE, 0.36, 0.085)]
    return l
  },
  digit: (text, box) => typed(text, box, '#f7fbff', { paint: (c) => {
    const shade = c.createLinearGradient(0, 0, 0, box.height)
    shade.addColorStop(0, '#ffffff')
    shade.addColorStop(1, '#8fe3ff')
    c.fillStyle = shade
    c.fillRect(0, 0, box.width, box.height)
  } }),
  draw(c, l, colour) {
    const { width, height, size } = l
    c.fillStyle = '#0d0a10'
    c.fillRect(0, 0, width, height)
    const roll = dice(41)
    const [bw, bh] = [size * 0.13, size * 0.055]
    for (let row = 0; row * bh < height; row++) {
      for (let x = row % 2 ? -bw / 2 : 0; x < width; x += bw) {
        c.fillStyle = `rgba(${150 + roll() * 40},${80 + roll() * 20},${90 + roll() * 20},${0.14 + roll() * 0.12})`
        c.fillRect(x + 1, row * bh + 1, bw - 2, bh - 2)
      }
    }
    const [x, y] = spot(l, 0, -0.25)
    const light = c.createRadialGradient(x, y, 0, x, y, size * 0.6)
    light.addColorStop(0, clear(colour, 0.5))
    light.addColorStop(1, clear(colour, 0))
    c.fillStyle = light
    c.fillRect(0, 0, width, height)
    // The tube that the spark runs through
    const middle = spot(l, 0, 0)
    ring(c, ...middle, TUBE * size, size * 0.016, clear(colour, 0.2))
    ring(c, ...middle, TUBE * size, size * 0.006, clear(colour, 0.55))
    c.save()
    c.shadowColor = colour
    for (const [blur, fill] of [[0.09, colour], [0.045, colour], [0.015, mix(colour, 0.22, 255)]]) {
      c.shadowBlur = blur * size
      word(c, l, l.name, 0, -0.235, 0.56, 0.16, { font: SCRIPT, fill })
    }
    c.lineCap = 'round'
    for (const [wide, style] of [[0.014, colour], [0.005, '#ffffff']]) {
      c.beginPath()
      c.moveTo(...spot(l, -0.2, -0.127))
      c.quadraticCurveTo(...spot(l, 0.02, -0.15), ...spot(l, 0.22, -0.135))
      c.lineWidth = wide * size
      c.strokeStyle = style
      c.stroke()
    }
    c.restore()
  },
  spin: (l, colour) => riders(l, [(c) => {
    const r = TUBE * l.size
    c.lineCap = 'butt'
    for (let i = 0; i < 30; i++) {
      const from = -Math.PI / 2 - 0.34 + i * 0.34 / 30
      for (const [wide, style] of [[0.034, clear(colour, 0.012 * i)], [0.014, `rgba(255,255,255,${(i / 30) ** 2})`]]) {
        c.beginPath()
        c.arc(0, r, r, from, from + 0.34 / 30 + 0.003)
        c.lineWidth = wide * l.size
        c.strokeStyle = style
        c.stroke()
      }
    }
    circle(c, 0, 0, l.size * 0.024, clear(colour, 0.6))
    circle(c, 0, 0, l.size * 0.014, '#ffffff')
  }]),
}

/* ── Jersey: the name on the back, and the time as its number ─────── */

const jersey = {
  named: true,
  text: '#ffffff',
  layout(screen) {
    const l = place(screen, { digit: [0.155, 0.255], colon: [0.05, 0.255], rows: [[-0.335, -0.125]], date: [-0.1, 0.22], half: [-0.1, 0.315] })
    l.gears = [wheel(l, 0, 0.215, 0.275, 0.088)]
    return l
  },
  digit: (text, box) => typed(text, box, '#ffffff'),
  draw(c, l, colour) {
    const { width, height, size } = l
    // A stadium at night
    const sky = c.createLinearGradient(0, 0, 0, height)
    sky.addColorStop(0, '#0a1224')
    sky.addColorStop(0.55, '#15284a')
    sky.addColorStop(0.56, '#1d6b35')
    sky.addColorStop(1, '#0e3b1d')
    c.fillStyle = sky
    c.fillRect(0, 0, width, height)
    const roll = dice(5)
    for (const side of [-1, 1]) {
      const [x, y] = spot(l, side * 0.4, -0.4)
      const beam = c.createRadialGradient(x, y, 0, x, y, size * 0.3)
      beam.addColorStop(0, 'rgba(255,255,230,.6)')
      beam.addColorStop(1, 'rgba(255,255,230,0)')
      c.fillStyle = beam
      c.fillRect(0, 0, width, height)
      for (let i = 0; i < 9; i++) circle(c, x + (i % 3 - 1) * size * 0.028, y + ((i / 3 | 0) - 1) * size * 0.028, size * 0.011, '#fffef0')
    }
    for (let i = 0; i < 260; i++) circle(c, roll() * width, height * (0.3 + roll() * 0.24), size * 0.005, ['#ffd24d', '#ff8a7a', '#9fd0ff', '#ffffff'][roll() * 4 | 0] + '99')
    // The shirt
    c.save()
    c.beginPath()
    c.moveTo(...spot(l, -0.13, -0.385))
    c.quadraticCurveTo(...spot(l, 0, -0.325), ...spot(l, 0.13, -0.385))
    c.lineTo(...spot(l, 0.33, -0.325))
    c.quadraticCurveTo(...spot(l, 0.43, -0.27), ...spot(l, 0.6, 0.02))
    c.lineTo(...spot(l, 0.43, 0.09))
    c.lineTo(...spot(l, 0.395, 0.03))
    c.lineTo(...spot(l, 0.4, 0.6))
    c.lineTo(...spot(l, -0.4, 0.6))
    c.lineTo(...spot(l, -0.395, 0.03))
    c.lineTo(...spot(l, -0.43, 0.09))
    c.lineTo(...spot(l, -0.6, 0.02))
    c.quadraticCurveTo(...spot(l, -0.43, -0.27), ...spot(l, -0.33, -0.325))
    c.closePath()
    c.shadowColor = 'rgba(0,0,0,.7)'
    c.shadowBlur = size * 0.05
    const cloth = c.createLinearGradient(0, 0, width, 0)
    cloth.addColorStop(0, mix(colour, 0.3))
    cloth.addColorStop(0.5, mix(colour, 0.62))
    cloth.addColorStop(1, mix(colour, 0.3))
    c.fillStyle = cloth
    c.fill()
    c.shadowColor = 'transparent'
    c.clip()
    for (let i = -6; i < 7; i++) { // thin stripes in the cloth
      c.fillStyle = 'rgba(0,0,0,.09)'
      c.fillRect(width / 2 + (i - 0.25) * size * 0.075, 0, size * 0.036, height)
    }
    for (const side of [-1, 1]) {
      c.fillStyle = '#ffffffd9'
      c.fillRect(width / 2 + side * size * 0.38 - size * 0.007, height * 0.5, size * 0.014, height)
      c.beginPath()
      c.moveTo(...spot(l, side * 0.33, -0.325))
      c.lineTo(...spot(l, side * 0.37, 0.06))
      c.lineWidth = size * 0.006
      c.strokeStyle = 'rgba(0,0,0,.35)'
      c.stroke()
    }
    c.restore()
    for (const [wide, style] of [[0.034, '#ffffff'], [0.016, mix(colour, 0.35)]]) { // the collar
      c.beginPath()
      c.moveTo(...spot(l, -0.13, -0.385))
      c.quadraticCurveTo(...spot(l, 0, -0.325), ...spot(l, 0.13, -0.385))
      c.lineWidth = wide * size
      c.strokeStyle = style
      c.stroke()
    }
    word(c, l, l.name.toUpperCase(), 0, -0.215, 0.58, 0.105, { font: HEAVY, fill: '#ffffff', stroke: mix(colour, 0.2), line: 0.014 * size })
  },
  spin(l) { // a cricket ball
    const { width } = l.gears[0]
    const [canvas, c] = sheet(width, width)
    const r = width / 2
    c.translate(r, r)
    const skin = c.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r)
    skin.addColorStop(0, '#f2605a')
    skin.addColorStop(1, '#8c1218')
    circle(c, 0, 0, r - 1, skin)
    for (const side of [-1, 1]) {
      c.beginPath()
      c.moveTo(side * r * 0.13, -r * 0.97)
      c.lineTo(side * r * 0.13, r * 0.97)
      c.lineWidth = r * 0.05
      c.strokeStyle = '#fff3dc'
      c.stroke()
      for (let i = -6; i <= 6; i++) {
        c.beginPath()
        c.moveTo(side * r * 0.2, i * r * 0.14)
        c.lineTo(side * r * 0.36, i * r * 0.14 - r * 0.05)
        c.stroke()
      }
    }
    return [canvas]
  },
}

/* ── Truck: painted like the back of an Indian truck ──────────────── */

const truck = {
  named: true,
  text: '#ffffff',
  layout(screen) {
    const l = place(screen, { digit: [0.13, 0.17], colon: [0.05, 0.17], rows: [[-0.285, -0.055]], date: [0, 0.235], half: [0, 0.325] })
    l.gears = [wheel(l, 0, -0.275, 0.255, 0.098), wheel(l, 1, 0.275, 0.255, 0.098)]
    return l
  },
  digit: (text, box) => typed(text, box, '#15161a'),
  draw(c, l, colour) {
    const { width, height, size } = l
    const back = c.createLinearGradient(0, 0, 0, height)
    back.addColorStop(0, mix(colour, 0.72))
    back.addColorStop(1, mix(colour, 0.36))
    c.fillStyle = back
    c.fillRect(0, 0, width, height)
    for (let i = 1; i < 6; i++) { // planks
      c.fillStyle = 'rgba(0,0,0,.16)'
      c.fillRect(0, height * i / 6, width, Math.max(1, size * 0.006))
    }
    // Chains of petals above and below
    const chain = (dy, style, dot) => {
      const [, y] = spot(l, 0, dy)
      for (let x = size * 0.03; x < width; x += size * 0.06) {
        for (const turn of [0, Math.PI / 2]) {
          c.beginPath()
          c.ellipse(x, y, size * 0.027, size * 0.01, turn + Math.PI / 4, 0, 7)
          c.fillStyle = style
          c.fill()
        }
        circle(c, x, y, size * 0.008, dot)
      }
    }
    chain(-0.405, '#ffe14d', '#e5294a')
    chain(0.405, '#ffe14d', '#e5294a')
    for (let i = -1; i < 14; i++) { // stripes at the very bottom
      const [, y] = spot(l, 0, 0.447)
      c.beginPath()
      c.moveTo(i * size * 0.1, height)
      c.lineTo(i * size * 0.1 + size * 0.05, height)
      c.lineTo(i * size * 0.1 + size * 0.09, y)
      c.lineTo(i * size * 0.1 + size * 0.04, y)
      c.fillStyle = '#ffe14d'
      c.fill()
    }
    // The name board
    const [x, y] = spot(l, 0, -0.27)
    const [w, h] = [size * 0.7, size * 0.2]
    plate(c, x - w / 2, y - h / 2, w, h, size * 0.05, '#123a8c', '#ffe14d', size * 0.014)
    c.beginPath()
    c.roundRect(x - w / 2 + size * 0.018, y - h / 2 + size * 0.018, w - size * 0.036, h - size * 0.036, size * 0.036)
    c.lineWidth = size * 0.005
    c.strokeStyle = '#ff7ab0'
    c.stroke()
    word(c, l, l.name, 0.008, -0.27 + 0.008, 0.58, 0.115, { font: HEAVY, fill: '#d3163c' })
    word(c, l, l.name, 0, -0.27, 0.58, 0.115, { font: HEAVY, fill: '#ffe14d', stroke: '#14161c', line: size * 0.008 })
    word(c, l, 'HORN  OK  PLEASE', 0, -0.117, 0.6, 0.05, { fill: '#ffffff', stroke: 'rgba(0,0,0,.55)', line: size * 0.008 })
    // The number plate
    const [px, py] = spot(l, 0, 0.03)
    const [pw, ph] = [size * 0.66, height * 0.17 + size * 0.045]
    plate(c, px - pw / 2, py - ph / 2, pw, ph, size * 0.025, '#ffcf1f', '#15161a', size * 0.012)
    for (const side of [-1, 1]) circle(c, px + side * pw * 0.465, py, size * 0.01, '#15161a')
  },
  spin: l => l.gears.map(({ width }, which) => {
    const [canvas, c] = sheet(width, width)
    c.translate(width / 2, width / 2)
    flower(c, width / 2 - 1, which ? 10 : 8, which ? ['#0f7a55', '#ffe14d', '#ff5a8a', '#ffffff'] : ['#123a8c', '#ff5a8a', '#ffe14d', '#ffffff'])
    return canvas
  }),
}

/* ── Movie: a clapper board; the hour is the scene, the minute the take ── */

const movie = {
  named: true,
  text: '#f3f0e6',
  layout(screen) {
    const l = place(screen, { digit: [0.15, 0.195], colon: [0.05, 0.195], rows: [[-0.335, 0.015], [0.035, 0.015]], colonAt: [-0.025, 0.015], date: [-0.09, 0.285], half: [-0.09, 0.372] })
    l.gears = [wheel(l, 0, 0.215, 0.33, 0.1)]
    return l
  },
  digit: (text, box) => typed(text, box, '#ffffff'),
  draw(c, l, colour) {
    const { width, height, size } = l
    c.fillStyle = '#0b0b0e'
    c.fillRect(0, 0, width, height)
    const [lx, ly] = spot(l, 0, -0.5)
    const lamp = c.createRadialGradient(lx, ly, 0, lx, ly, size * 0.8)
    lamp.addColorStop(0, clear(colour, 0.65))
    lamp.addColorStop(1, clear(colour, 0))
    c.fillStyle = lamp
    c.fillRect(0, 0, width, height)
    // The two bars with their stripes, the upper one open
    const [left, hinge] = spot(l, -0.5, -0.275)
    const tall = size * 0.085
    for (const [turn, lean] of [[-0.1, 1], [0, -1]]) {
      c.save()
      c.translate(left, hinge)
      c.rotate(turn)
      c.beginPath()
      c.rect(-size * 0.1, turn ? -tall : 0, size * 1.3, tall)
      c.fillStyle = '#f5f3ec'
      c.fill()
      c.clip()
      c.fillStyle = '#17181c'
      for (let i = -1; i < 10; i++) {
        const x = i * size * 0.14
        const y = turn ? -tall : 0
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + size * 0.07, y)
        c.lineTo(x + size * (0.07 + lean * 0.05), y + tall)
        c.lineTo(x + size * lean * 0.05, y + tall)
        c.fill()
      }
      c.restore()
    }
    circle(c, left + size * 0.05, hinge, size * 0.018, '#c9ccd2')
    // The slate with its lines
    const top = hinge + tall
    c.fillStyle = metal(c, width / 2, height * 0.6, size * 0.5, '#24262c', '#1a1b20')
    c.fillRect(0, top, width, height)
    c.fillStyle = 'rgba(255,255,255,.55)'
    const line = Math.max(1, size * 0.005)
    c.fillRect(0, spot(l, 0, -0.045)[1], width, line)
    c.fillRect(0, spot(l, 0, 0.228)[1], width, line)
    const faint = { fill: mix(colour, 0.9, 255) }
    word(c, l, 'A FILM BY', 0, top / height - 0.5 + 0.024, 0.3, l.round ? 0.024 : 0.03, faint)
    word(c, l, l.name.toUpperCase(), 0, l.round ? -0.09 : -0.098, 0.74, l.round ? 0.066 : 0.088, { fill: '#ffffff' })
    word(c, l, 'SCENE', -0.185, -0.014, 0.3, 0.034, faint)
    word(c, l, 'TAKE', 0.185, -0.014, 0.3, 0.034, faint)
  },
  spin(l, colour) { // a reel of film
    const { width } = l.gears[0]
    const [canvas, c] = sheet(width, width)
    const r = width / 2
    c.translate(r, r)
    circle(c, 0, 0, r - 1, mix(colour, 0.5))
    circle(c, 0, 0, r * 0.9, metal(c, 0, 0, r, '#eceef2', '#9aa0ab'))
    for (let i = 0; i < 5; i++) circle(c, Math.sin(i * Math.PI * 0.4) * r * 0.54, -Math.cos(i * Math.PI * 0.4) * r * 0.54, r * 0.24, i ? '#1a1b20' : mix(colour, 0.9))
    circle(c, 0, 0, r * 0.13, '#1a1b20')
    return [canvas]
  },
}

/* ── Boarding: a ticket in the wearer's name, with a plane around the world ── */

const WORLD = [0.225, -0.165]

const boarding = {
  named: true,
  text: '#1b2438',
  layout(screen) {
    const l = place(screen, { digit: [0.145, 0.195], colon: [0.05, 0.195], rows: [[-0.315, -0.01]], date: [-0.13, 0.278], half: [0.2, 0.278] })
    l.gears = [rider(l, 0, 3, WORLD, 0.093, 0.075, 0.06)]
    return l
  },
  digit: (text, box) => typed(text, box, '#1b2438'),
  draw(c, l, colour) {
    const { width, height, size } = l
    const sky = c.createLinearGradient(0, 0, 0, height)
    sky.addColorStop(0, mix(colour, 0.55))
    sky.addColorStop(1, mix(colour, 0.75, 255))
    c.fillStyle = sky
    c.fillRect(0, 0, width, height)
    const [x, y] = spot(l, -0.435, -0.415)
    const [right, bottom] = spot(l, 0.435, 0.425)
    const [w, h] = [right - x, bottom - y]
    const [, tear] = spot(l, 0, 0.215)
    // The card, with a notch on each side where it tears
    c.save()
    c.shadowColor = 'rgba(0,0,0,.45)'
    c.shadowBlur = size * 0.04
    c.beginPath()
    c.roundRect(x, y, w, h, size * 0.05)
    for (const side of [x, right]) {
      c.moveTo(side + size * 0.026, tear)
      c.arc(side, tear, size * 0.026, 0, Math.PI * 2)
    }
    c.fillStyle = '#fbfaf5'
    c.fill('evenodd')
    c.restore()
    c.save()
    c.beginPath()
    c.roundRect(x, y, w, h, size * 0.05)
    c.clip()
    c.fillStyle = mix(colour, 0.62)
    c.fillRect(x, y, w, spot(l, 0, -0.3)[1] - y)
    c.restore()
    for (const side of [x, right]) circle(c, side, tear, size * 0.026, mix(colour, 0.68, 120))
    word(c, l, 'BOARDING PASS', 0, -0.354, 0.5, 0.05, { fill: '#ffffff' })
    c.setLineDash([size * 0.02, size * 0.016])
    c.beginPath()
    c.moveTo(x + size * 0.04, tear)
    c.lineTo(right - size * 0.04, tear)
    c.lineWidth = size * 0.006
    c.strokeStyle = '#b6bac6'
    c.stroke()
    c.setLineDash([])
    const faint = { fill: '#767e92', align: 'left' }
    word(c, l, 'PASSENGER', -0.345, -0.247, 0.3, 0.032, faint)
    word(c, l, l.name.toUpperCase(), -0.345, -0.17, 0.41, 0.085, { fill: '#1b2438', align: 'left' })
    word(c, l, 'BOARDING TIME', -0.345, -0.05, 0.4, 0.032, faint)
    // The world
    const [wx, wy] = spot(l, ...WORLD)
    const r = size * 0.066
    ring(c, wx, wy, size * 0.093, Math.max(1, size * 0.004), clear(colour, 0.6))
    const sea = c.createRadialGradient(wx - r * 0.4, wy - r * 0.4, 0, wx, wy, r)
    sea.addColorStop(0, '#9bdcff')
    sea.addColorStop(1, '#2c7bd0')
    circle(c, wx, wy, r, sea)
    c.save()
    c.beginPath()
    c.arc(wx, wy, r, 0, 7)
    c.clip()
    for (const [px, py, pr] of [[-0.5, -0.35, 0.42], [-0.3, 0.35, 0.3], [0.45, -0.25, 0.5], [0.55, 0.5, 0.26], [0, -0.95, 0.3]]) circle(c, wx + px * r, wy + py * r, pr * r, '#54b765')
    c.restore()
    // A bar code made from the name
    const roll = dice([...l.name].reduce((n, one) => n * 31 % 99991 + one.codePointAt(0), 7))
    const [from, line] = spot(l, -0.27, 0.338)
    for (let at = from; at < width / 2 + size * 0.27;) {
      const wide = Math.max(1, Math.round(size * (0.004 + roll() * 0.009)))
      c.fillStyle = '#1b2438'
      c.fillRect(Math.round(at), line, wide, height * 0.055)
      at += wide + Math.max(1, size * (0.004 + roll() * 0.008))
    }
  },
  spin: l => riders(l, [(c) => { // the plane, from above
    const k = l.size * 0.0062
    c.fillStyle = '#1b2438'
    c.beginPath()
    c.ellipse(0, 0, k * 5, k * 0.95, 0, 0, 7)
    c.fill()
    for (const side of [-1, 1]) {
      c.beginPath()
      c.moveTo(k * 1.6, 0)
      c.lineTo(-k * 1.6, side * k * 4.4)
      c.lineTo(-k * 2.6, side * k * 4.4)
      c.lineTo(-k * 0.9, 0)
      c.fill()
      c.beginPath()
      c.moveTo(-k * 3.2, 0)
      c.lineTo(-k * 4.9, side * k * 1.9)
      c.lineTo(-k * 5.4, side * k * 1.9)
      c.lineTo(-k * 4.7, 0)
      c.fill()
    }
  }]),
}

/* ── Halo: the name goes around the time; the bright one shows the second ── */

/** What a person sees as one letter, so that joined scripts are not broken. */
const letters = (text) => (typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter().segment(text)].map(one => one.segment) : [...text])

const halo = {
  named: true,
  text: '#e9ecf5',
  layout(screen) {
    const l = place(screen, { digit: [0.112, 0.15], colon: [0.045, 0.15], rows: [[-0.2465, -0.075]], date: [0, 0.14], half: [0, -0.125] })
    l.gears = [{ ...wheel(l, 0, 0, 0, 0.465), hand: 3 }]
    return l
  },
  digit: (text, box) => typed(text, box, '#ffffff'),
  draw(c, l, colour) {
    const { width, height, size } = l
    c.fillStyle = '#05060b'
    c.fillRect(0, 0, width, height)
    const [x, y] = spot(l, 0, 0)
    const light = c.createRadialGradient(x, y, size * 0.05, x, y, height * 0.6)
    light.addColorStop(0, clear(colour, 0.42))
    light.addColorStop(0.6, clear(colour, 0.1))
    light.addColorStop(1, clear(colour, 0.25))
    c.fillStyle = light
    c.fillRect(0, 0, width, height)
    stars(c, l, 60, 19)
    for (let i = 0; i < 60; i++) {
      const a = i * Math.PI / 30
      c.beginPath()
      c.moveTo(x + Math.sin(a) * size * (i % 5 ? 0.337 : 0.322), y - Math.cos(a) * size * (i % 5 ? 0.337 : 0.322))
      c.lineTo(x + Math.sin(a) * size * 0.35, y - Math.cos(a) * size * 0.35)
      c.lineWidth = size * (i % 5 ? 0.004 : 0.008)
      c.strokeStyle = i % 5 ? 'rgba(255,255,255,.35)' : mix(colour, 0.9, 255)
      c.stroke()
    }
  },
  spin(l, colour) {
    const { width } = l.gears[0]
    const [canvas, c] = sheet(width, width)
    const r = l.size * 0.408
    const tall = l.size * 0.082
    c.translate(width / 2, width / 2)
    c.font = FONT.replace('{}', `${tall}px`)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const parts = letters(l.name.toUpperCase())
    const wides = parts.map(one => c.measureText(one).width * 1.06)
    const whole = wides.reduce((a, b) => a + b, 0)
    const gap = tall * 0.9
    const times = Math.max(1, Math.floor(Math.PI * 2 * r / (whole + gap)))
    const step = Math.PI * 2 / times
    const squeeze = Math.min(1, (Math.PI * 2 * r - gap) / whole) // a very long name
    const ink = rgb(colour)
    for (let i = 0; i < times; i++) {
      // The first one ends at the top of the minute; those behind it fade away
      const part = i === 0 ? 1 : 0.62 * (1 - i / times) + 0.16
      c.fillStyle = i === 0 ? '#ffffff' : `rgba(${ink.join(',')},${part})`
      let along = -whole * squeeze / 2
      wides.forEach((wide, k) => {
        const a = -i * step + (along + wide * squeeze / 2) / r
        along += wide * squeeze
        c.save()
        c.rotate(a)
        c.translate(0, -r)
        c.scale(squeeze, 1)
        c.fillText(parts[k], 0, 0)
        c.restore()
      })
      const a = -i * step - step / 2
      circle(c, Math.sin(a) * r, -Math.cos(a) * r, tall * 0.11, `rgba(${ink.join(',')},${part})`)
    }
    return [canvas]
  },
}

export const NAMES = { neon, jersey, truck, movie, boarding, halo }
