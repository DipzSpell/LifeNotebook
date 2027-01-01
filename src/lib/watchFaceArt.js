/** watchFaceArt.js — draws the watch faces. Everything is a share of the screen, so that it fits every watch. */
import { faceFile, faceLayout } from './watchFace'

export const FACE_STYLES = [['mechanic', 'Mechanic'], ['analog', 'Analog'], ['gears', 'Gears'], ['ring', 'Ring'], ['photo', 'My photo']]
export const FACE_COLOURS = [['Blue', '#4da3ff'], ['Orange', '#ff9838'], ['Green', '#3ddc84'], ['Purple', '#b58cff'], ['Red', '#ff5a5f'], ['White', '#f2f4f8']]

const FONT = 'bold {} "sans-serif-condensed", "Arial Narrow", "Roboto Condensed", sans-serif'
const rgb = (hex) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
const mix = (hex, part, to = 0) => `rgb(${rgb(hex).map(v => Math.round(v * part + to * (1 - part))).join(',')})`

function sheet(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return [canvas, canvas.getContext('2d', { willReadFrequently: true })]
}

function circle(c, x, y, r, fill) {
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fillStyle = fill
  c.fill()
}

function metal(c, x, y, r, light, dark) {
  const shade = c.createLinearGradient(x - r, y - r, x + r, y + r)
  shade.addColorStop(0, light)
  shade.addColorStop(0.5, dark)
  shade.addColorStop(1, light)
  return shade
}

function gear(c, x, y, r, teeth, turn, light, dark, rim) {
  c.save()
  c.translate(x, y)
  c.rotate(turn)
  c.shadowColor = 'rgba(0,0,0,.8)'
  c.shadowBlur = r * 0.18
  c.shadowOffsetY = r * 0.06
  c.beginPath()
  const step = Math.PI * 2 / teeth
  for (let i = 0; i < teeth; i++) {
    const a = i * step
    for (const [part, far] of [[0, 0.88], [0.16, 1], [0.44, 1], [0.6, 0.88]]) c.lineTo(Math.cos(a + step * part) * r * far, Math.sin(a + step * part) * r * far)
  }
  c.closePath()
  // Openings between the spokes
  const spokes = 5
  for (let i = 0; i < spokes; i++) {
    const a = i * Math.PI * 2 / spokes
    const from = a + 0.2, to = a + Math.PI * 2 / spokes - 0.2
    c.moveTo(Math.cos(from) * r * 0.68, Math.sin(from) * r * 0.68)
    c.arc(0, 0, r * 0.68, from, to)
    c.arc(0, 0, r * 0.32, to - 0.12, from + 0.12, true)
    c.closePath()
  }
  c.fillStyle = metal(c, 0, 0, r, light, dark)
  c.fill('evenodd')
  c.shadowColor = 'transparent'
  c.lineWidth = Math.max(1, r * 0.035)
  c.strokeStyle = rim
  c.beginPath()
  c.arc(0, 0, r * 0.78, 0, Math.PI * 2)
  c.stroke()
  circle(c, 0, 0, r * 0.15, '#15171b')
  circle(c, 0, 0, r * 0.1, rim)
  c.restore()
}

function screw(c, x, y, r, turn) {
  circle(c, x, y, r, metal(c, x, y, r, '#a4a9b3', '#4d525b'))
  c.save()
  c.translate(x, y)
  c.rotate(turn)
  c.fillStyle = '#1d2025'
  c.fillRect(-r * 0.75, -r * 0.14, r * 1.5, r * 0.28)
  c.restore()
}

function plate(c, x, y, width, height, radius, fill, edge, line) {
  c.save()
  c.shadowColor = 'rgba(0,0,0,.75)'
  c.shadowBlur = height * 0.14
  c.shadowOffsetY = height * 0.05
  c.beginPath()
  c.roundRect(x, y, width, height, radius)
  c.fillStyle = fill
  c.fill()
  c.restore()
  c.lineWidth = line
  c.strokeStyle = edge
  c.stroke()
}

const at = (l, dx, dy) => [l.width / 2 + dx * l.size, l.height / 2 + dy * l.size]

/** A dark ring with the minutes, as on a diver's watch. */
function bezel(c, l, colour) {
  const { size } = l
  const [x, y] = at(l, 0, 0)
  circle(c, x, y, size * 0.5, '#0b0c0e')
  const edge = c.createRadialGradient(x, y, size * 0.4, x, y, size * 0.5)
  edge.addColorStop(0, '#26282d')
  edge.addColorStop(0.35, '#0c0d0f')
  edge.addColorStop(1, '#17191c')
  circle(c, x, y, size * 0.5, edge)
  c.save()
  c.translate(x, y)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = FONT.replace('{}', `${size * 0.056}px`)
  for (let minute = 0; minute < 60; minute++) {
    c.save()
    c.rotate(minute * Math.PI / 30)
    const numbered = minute % 10 === 0
    if (minute === 0) {
      c.beginPath()
      c.moveTo(-size * 0.022, -size * 0.476)
      c.lineTo(size * 0.022, -size * 0.476)
      c.lineTo(0, -size * 0.44)
      c.fillStyle = '#eef0f4'
      c.fill()
    } else if (numbered) {
      c.fillStyle = '#d6d9df'
      c.fillText(String(minute), 0, -size * 0.455)
    } else if (minute % 5 === 0) {
      c.fillStyle = minute % 15 === 0 ? colour : '#d6d9df'
      c.fillRect(-size * 0.005, -size * 0.476, size * 0.01, size * 0.04)
    }
    c.fillStyle = minute % 15 === 0 ? colour : '#777d88'
    c.fillRect(-size * (minute % 5 ? 0.0015 : 0.004), -size * 0.408, size * (minute % 5 ? 0.003 : 0.008), size * (minute % 5 ? 0.014 : 0.022))
    c.restore()
  }
  c.restore()
}

/** A bent steel arm through these points, with a screw at each. */
function arm(c, l, points, wide) {
  const { size } = l
  const line = (width, style) => {
    c.beginPath()
    points.forEach(([dx, dy], i) => c[i ? 'lineTo' : 'moveTo'](...at(l, dx, dy)))
    c.lineWidth = size * width
    c.strokeStyle = style
    c.stroke()
  }
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.shadowColor = 'rgba(0,0,0,.9)'
  c.shadowBlur = size * 0.02
  c.shadowOffsetY = size * 0.008
  line(wide, '#1c1d20')
  c.shadowColor = 'transparent'
  line(wide * 0.9, metal(c, ...at(l, points[0][0], points[0][1]), size * 0.2, '#8d8883', '#4b4744'))
  line(wide * 0.5, 'rgba(255,255,255,.07)')
  c.restore()
  points.forEach(([dx, dy], i) => screw(c, ...at(l, dx, dy), size * wide * 0.27, i * 0.8 + dy * 5))
}

function mechanic(c, l, colour) {
  const { width, height, size, digit, top, digitsAt, date } = l
  c.fillStyle = '#060708'
  c.fillRect(0, 0, width, height)
  bezel(c, l, colour)
  const [x, y] = at(l, 0, 0)
  const back = c.createRadialGradient(x, y, 0, x, y, size * 0.385)
  back.addColorStop(0, '#34353a')
  back.addColorStop(1, '#0d0e10')
  circle(c, x, y, size * 0.385, back)
  c.strokeStyle = 'rgba(255,255,255,.05)'
  c.lineWidth = Math.max(1, size * 0.003)
  for (let i = 3; i < 13; i++) {
    c.beginPath()
    c.arc(x, y, size * 0.03 * i, 0, Math.PI * 2)
    c.stroke()
  }
  const rim = mix(colour, 0.9)
  for (const side of [-1, 1]) {
    gear(c, ...at(l, -0.055, side * 0.285), size * 0.072, 14, 0.1, '#6c727d', '#2f333a', '#9ba1ac')
    gear(c, ...at(l, -0.165, side * 0.19), size * 0.118, 20, side * 0.1, mix(colour, 0.72), mix(colour, 0.28), rim)
    arm(c, l, [[-0.285, side * 0.125], [-0.15, side * 0.125], [-0.02, side * 0.235]], 0.062)
    // A damper at the end of the arm
    const [px, py] = at(l, 0.025, side * 0.235)
    plate(c, px - size * 0.024, py - size * 0.055, size * 0.048, size * 0.11, size * 0.014, metal(c, px, py, size * 0.05, '#35373c', '#a09b95'), '#17181b', size * 0.004)
    c.fillStyle = 'rgba(0,0,0,.45)'
    for (const k of [-1, 0, 1]) c.fillRect(px - size * 0.024, py + k * size * 0.026 - size * 0.003, size * 0.048, size * 0.006)
  }
  // The window for the date
  c.save()
  c.beginPath()
  c.moveTo(...at(l, 0.11, -0.295))
  c.quadraticCurveTo(...at(l, 0.33, -0.25), ...at(l, 0.355, 0))
  c.quadraticCurveTo(...at(l, 0.33, 0.25), ...at(l, 0.11, 0.295))
  c.quadraticCurveTo(...at(l, 0.1, 0), ...at(l, 0.11, -0.295))
  c.closePath()
  c.shadowColor = 'rgba(0,0,0,.9)'
  c.shadowBlur = size * 0.025
  c.lineJoin = 'round'
  c.lineWidth = size * 0.034
  c.strokeStyle = metal(c, ...at(l, 0.22, 0), size * 0.28, '#96918b', '#4d4946')
  c.stroke()
  c.shadowColor = 'transparent'
  c.fillStyle = '#07080b'
  c.fill()
  c.lineWidth = size * 0.005
  c.strokeStyle = '#121316'
  c.stroke()
  c.restore()
  c.fillStyle = colour
  c.fillRect(date.x, date.y + date.tall * 1.2, size * 0.17, size * 0.006)
  // The plate for the time
  const pad = size * 0.016
  const wide = digitsAt[3] + digit.width - digitsAt[0]
  const plateX = digitsAt[0] - pad
  plate(c, plateX, top - pad, wide + pad * 2 + size * 0.07, digit.height + pad * 2, size * 0.02, metal(c, plateX + wide / 2, y, wide * 0.6, '#b9b4ae', '#7d7873'), '#2a2b2e', size * 0.005)
  circle(c, x, y, size * 0.06, metal(c, x, y, size * 0.06, '#8d8883', '#3f3c3a'))
}

function analog(c, l, colour) {
  const { width, height, size } = l
  c.fillStyle = '#060708'
  c.fillRect(0, 0, width, height)
  const [x, y] = at(l, 0, 0)
  const back = c.createRadialGradient(x, y, 0, x, y, size * 0.5)
  back.addColorStop(0, mix(colour, 0.24))
  back.addColorStop(1, '#07080a')
  c.fillStyle = back
  c.fillRect(0, 0, width, height)
  marks(c, l, colour)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = '#eef0f4'
  c.font = FONT.replace('{}', `${size * 0.105}px`)
  for (let hour = 1; hour <= 12; hour++) {
    const a = hour * Math.PI / 6
    c.fillText(String(hour), ...at(l, Math.sin(a) * 0.365, -Math.cos(a) * 0.365 * height / size + 0.004))
  }
  c.textAlign = 'start'
  c.textBaseline = 'alphabetic'
  datePlate(c, l, '#0b0d11', mix(colour, 0.8))
}

/** The three hands, each pointing up in its own picture. */
function drawHands({ hands, size }, colour) {
  return hands.map(({ width, height, middle }, which) => {
    const [canvas, c] = sheet(width, height)
    const x = width / 2
    if (which === 2) {
      c.fillStyle = colour
      c.beginPath()
      c.moveTo(x - size * 0.0015, 1)
      c.lineTo(x + size * 0.0015, 1)
      c.lineTo(x + size * 0.0045, middle)
      c.lineTo(x - size * 0.0045, middle)
      c.fill()
      c.beginPath()
      c.roundRect(x - size * 0.008, middle, size * 0.016, height - middle - 1, size * 0.006)
      c.fill()
      circle(c, x, middle, width * 0.46, colour)
      circle(c, x, middle, width * 0.2, '#15171b')
      return canvas
    }
    // Steel with a slot, and a bright tip that is easy to read
    const half = width * 0.27
    const shape = (inset) => {
      c.beginPath()
      c.moveTo(x, 1 + inset * 2)
      c.lineTo(x + half - inset, middle * 0.2 + inset)
      c.lineTo(x + half * 0.62 - inset, middle)
      c.lineTo(x + half * 0.5 - inset, height - 1 - inset)
      c.lineTo(x - half * 0.5 + inset, height - 1 - inset)
      c.lineTo(x - half * 0.62 + inset, middle)
      c.lineTo(x - half + inset, middle * 0.2 + inset)
      c.closePath()
    }
    shape(0)
    c.fillStyle = '#101113'
    c.fill()
    shape(size * 0.004)
    const steel = c.createLinearGradient(x - half, 0, x + half, 0)
    steel.addColorStop(0, '#f4f5f7')
    steel.addColorStop(0.49, '#c9ccd2')
    steel.addColorStop(0.51, '#8f949d')
    steel.addColorStop(1, '#b6bac2')
    c.fillStyle = steel
    c.fill()
    c.beginPath()
    c.roundRect(x - half * 0.3, middle * 0.24, half * 0.6, middle * 0.42, half * 0.3)
    c.fillStyle = '#17191d'
    c.fill()
    circle(c, x, middle, width * 0.47, '#101113')
    circle(c, x, middle, width * 0.42, metal(c, x, middle, width * 0.42, '#d9dbe0', '#7d828c'))
    return canvas
  })
}

/** Minute marks along the edge, whatever its shape. */
function marks(c, { width, height, round, size }, colour) {
  for (let i = 0; i < 60; i++) {
    const a = i * Math.PI / 30
    const big = i % 5 === 0
    const [dx, dy] = [Math.sin(a), -Math.cos(a)]
    const edge = round ? size / 2 : Math.min(width / 2 / Math.max(Math.abs(dx), 1e-6), height / 2 / Math.max(Math.abs(dy), 1e-6))
    const far = edge - size * 0.022
    const near = far - size * (big ? 0.05 : 0.024)
    c.beginPath()
    c.moveTo(width / 2 + dx * near, height / 2 + dy * near)
    c.lineTo(width / 2 + dx * far, height / 2 + dy * far)
    c.lineWidth = size * (big ? 0.012 : 0.005)
    c.strokeStyle = i % 15 === 0 ? colour : big ? '#e6e8ec' : '#7c828d'
    c.stroke()
  }
}

/** Plates behind the time and the date. */
function plates(c, l, colour, glass) {
  const { size, width, digit, top } = l
  const fill = glass ? 'rgba(6,8,12,.62)' : '#0b0d11'
  const edge = glass ? mix(colour, 0.8) : '#6d737e'
  const line = Math.max(1, size * 0.006)
  const pad = digit.height * 0.16
  const wide = size * 0.8
  plate(c, (width - wide) / 2, top - pad, wide, digit.height + pad * 2, size * 0.04, fill, edge, line)
  datePlate(c, l, fill, edge)
}

function datePlate(c, { date, size }, fill, edge) {
  plate(c, date.x - size * 0.045, date.y - date.tall * 0.3, date.width + size * 0.09, date.tall * 1.65, size * 0.03, fill, edge, Math.max(1, size * 0.006))
}

function gears(c, l, colour) {
  const { width, height, size } = l
  const [x, y] = [width / 2, height / 2]
  const back = c.createRadialGradient(x, y, size * 0.05, x, y, Math.max(width, height) * 0.62)
  back.addColorStop(0, '#30343b')
  back.addColorStop(1, '#0a0b0d')
  c.fillStyle = back
  c.fillRect(0, 0, width, height)
  c.strokeStyle = 'rgba(255,255,255,.035)'
  c.lineWidth = Math.max(1, size * 0.004)
  for (let i = 1; i < 16; i++) {
    c.beginPath()
    c.arc(x, y, size * 0.03 * i, 0, Math.PI * 2)
    c.stroke()
  }
  const rim = mix(colour, 0.85)
  gear(c, ...at(l, 0.2, -0.2), size * 0.155, 22, 0.1, '#585e69', '#2b2f36', '#8c929d')
  gear(c, ...at(l, -0.15, -0.22), size * 0.19, 28, 0, mix(colour, 0.75), mix(colour, 0.3), rim)
  gear(c, ...at(l, -0.27, 0.2), size * 0.13, 18, 0.2, '#8b909b', '#3a3e46', rim)
  gear(c, ...at(l, 0.27, 0.22), size * 0.15, 22, 0.05, mix(colour, 0.7), mix(colour, 0.28), rim)
  gear(c, ...at(l, 0.03, 0.34), size * 0.11, 16, 0, '#6c727d', '#2f333a', '#9ba1ac')
  marks(c, l, colour)
  plates(c, l, colour)
  const { digit, top } = l
  for (const side of [-1, 1]) for (const end of [0, 1]) screw(c, x + side * size * 0.372, top + digit.height * end, size * 0.014, side + end)
}

function ring(c, l, colour) {
  const { width, height, size, round } = l
  c.fillStyle = '#050608'
  c.fillRect(0, 0, width, height)
  const glow = c.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, size * 0.5)
  glow.addColorStop(0, mix(colour, 0.26))
  glow.addColorStop(1, '#050608')
  c.fillStyle = glow
  c.fillRect(0, 0, width, height)
  marks(c, l, colour)
  const inset = size * 0.095
  c.beginPath()
  if (round) c.arc(width / 2, height / 2, size / 2 - inset, 0, Math.PI * 2)
  else c.roundRect(inset, inset, width - inset * 2, height - inset * 2, size * 0.12)
  c.lineWidth = size * 0.012
  c.strokeStyle = colour
  c.stroke()
}

function photo(c, l, colour, picture) {
  const { width, height } = l
  c.fillStyle = '#101216'
  c.fillRect(0, 0, width, height)
  if (picture) {
    const times = Math.max(width / picture.width, height / picture.height)
    c.drawImage(picture, (width - picture.width * times) / 2, (height - picture.height * times) / 2, picture.width * times, picture.height * times)
  }
  plates(c, l, colour, true)
}

const DRAW = { mechanic, analog, gears, ring, photo }

/** A letter in the middle of its own little picture, never wider than that. */
function letter(text, { width, height }, colour) {
  const [canvas, c] = sheet(width, height)
  c.font = FONT.replace('{}', `${height}px`)
  const { width: wide, actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = c.measureText(text)
  const tall = text === ':' ? height * 0.72 : up + down
  const times = Math.min(height * 0.94 / tall, 1.4)
  c.translate(width / 2, height / 2)
  c.scale(Math.min(times, width * 0.94 / wide), times)
  c.fillStyle = colour
  c.fillText(text, -wide / 2, (up - down) / 2)
  return canvas
}

/** Cut to the shape of the screen. */
function shaped(from, width, height, corner) {
  const [canvas, c] = sheet(width, height)
  c.beginPath()
  c.roundRect(0, 0, width, height, corner)
  c.clip()
  c.drawImage(from, 0, 0, width, height)
  return canvas
}

/** The canvases of a face. `shown` is how it looks at 10:08:36 on a Wednesday. */
export function drawFace(screen, { style, colour, picture }) {
  const layout = faceLayout(screen, style)
  const { width, height, round, size, digit, colon, date, half } = layout
  const [whole, c] = sheet(width, height)
  DRAW[style](c, layout, colour, picture)
  const background = round ? (() => {
    const side = screen.newer ? size - size % 2 : size
    const [square, s] = sheet(side, side)
    s.drawImage(whole, (side - width) / 2, (side - height) / 2)
    return shaped(square, side, side, side / 2)
  })() : shaped(whole, screen.newer ? width - width % 2 : width, screen.newer ? height - height % 2 : height, 0)

  const ink = style === 'mechanic' ? '#0b0c0e' : colour
  const digits = layout.digital ? Array.from({ length: 10 }, (_, i) => letter(String(i), digit, ink)) : []
  const dots = layout.digital && letter(':', colon, style === 'mechanic' ? ink : '#f2f4f8')
  const hands = drawHands(layout, colour)
  const [shown, s] = sheet(width, height)
  s.drawImage(background, (width - background.width) >> 1, (height - background.height) >> 1)
  if (layout.digital) {
    [1, 0, 0, 8].forEach((n, i) => s.drawImage(digits[n], layout.digitsAt[i], layout.top))
    s.drawImage(dots, layout.colonAt, layout.top)
  }
  s.fillStyle = '#f2f4f8'
  s.textBaseline = 'top'
  s.font = FONT.replace('{}', `${date.tall}px`)
  s.fillText('WED', date.x, date.y)
  s.fillText('20', date.x + date.gap, date.y + date.down)
  if (half) {
    s.font = FONT.replace('{}', `${half.tall}px`)
    s.fillText('AM', half.x, half.y)
  }
  const seconds = 10 * 3600 + 8 * 60 + 36
  layout.hands.forEach((hand, i) => {
    s.save()
    s.translate(hand.x + hand.width / 2, hand.y + hand.middle)
    s.rotate(seconds / [43200, 3600, 60][i] * Math.PI * 2)
    s.drawImage(hands[i], -hand.width / 2, -hand.middle)
    s.restore()
  })
  return { layout, background, digits, colon: dots, hands, shown }
}

const pixels = (canvas) => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)

/** The file for this watch. */
export function makeFace(screen, choice) {
  const { layout, background, digits, colon, hands, shown } = drawFace(screen, choice)
  const preview = shaped(shown, screen.previewWidth, screen.previewHeight, screen.previewCorner)
  return faceFile({
    layout, background: pixels(background), preview: pixels(preview), digits: digits.map(pixels), colon: colon && pixels(colon), hands: hands.map(pixels), colour: [242, 244, 248], newer: screen.newer,
  })
}
