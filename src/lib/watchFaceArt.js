/** watchFaceArt.js — draws the watch faces. Everything is a share of the screen, so that it fits every watch. */
import { CAPITAL, faceFile, faceLayout, TRAIL } from './watchFace'
import { DESIGNS as MADE } from './watchFaceDesigns'
import { IDEAS } from './watchFaceIdeas'
import { NAMES } from './watchFaceNames'
import { at, circle, edge, FONT, marks, metal, mix, outline, plate, rgb, screw, sheet } from './watchFaceDraw'

const DESIGNS = { ...MADE, ...IDEAS, ...NAMES }

/** [id, name, the colour it was made for] */
export const FACE_STYLES = [
  ['neon', 'Neon', '#ff5a5f'], ['jersey', 'Jersey', '#4da3ff'], ['truck', 'Truck', '#ff9838'], ['movie', 'Movie', '#ffd93b'],
  ['boarding', 'Boarding', '#4da3ff'], ['halo', 'Halo', '#b58cff'],
  ['orbit', 'Orbit', '#b58cff'], ['koi', 'Koi pond', '#3ddc84'], ['cat', 'Cat', '#ff9838'], ['mela', 'Mela', '#b58cff'],
  ['discs', 'Discs', '#4da3ff'], ['vinyl', 'Vinyl', '#ff5a5f'], ['mechanic', 'Mechanic', '#4da3ff'], ['circuit', 'Circuit', '#ff9838'], ['panels', 'Panels', '#4da3ff'], ['retro', 'Retro', '#ff9838'],
  ['terminal', 'Terminal', '#3ddc84'], ['camp', 'Camp', '#3ddc84'], ['notebook', 'Notebook', '#ffd93b'], ['analog', 'Analog', '#4da3ff'],
  ['gears', 'Gears', '#4da3ff'], ['ring', 'Ring', '#b58cff'], ['photo', 'My photo', '#4da3ff'],
]
export const hasHands = (style) => style === 'mechanic' || style === 'analog' || Boolean(DESIGNS[style]?.hands)
/** Whether it shows the wearer's name. */
export const hasName = (style) => Boolean(DESIGNS[style]?.named)
export const FACE_COLOURS = [['Blue', '#4da3ff'], ['Orange', '#ff9838'], ['Green', '#3ddc84'], ['Yellow', '#ffd93b'], ['Purple', '#b58cff'], ['Red', '#ff5a5f'], ['White', '#f2f4f8']]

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

/** A dark frame with the minutes, as on a diver's watch. */
function bezel(c, l, colour) {
  const { width, height, size, round } = l
  const sheen = c.createLinearGradient(0, 0, width, height)
  sheen.addColorStop(0, '#202227')
  sheen.addColorStop(0.5, '#0b0c0e')
  sheen.addColorStop(1, '#1b1d21')
  outline(c, l, 0)
  c.fillStyle = sheen
  c.fill()
  outline(c, l, 0.094)
  c.lineWidth = size * 0.006
  c.strokeStyle = '#3b3e45'
  c.stroke()
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = FONT.replace('{}', `${size * 0.06}px`)
  const mark = (angle, from, to, wide, style) => {
    c.beginPath()
    c.moveTo(...edge(l, angle, from))
    c.lineTo(...edge(l, angle, to))
    c.lineWidth = size * wide
    c.strokeStyle = style
    c.stroke()
  }
  for (let minute = 0; minute < 60; minute++) {
    const angle = minute * Math.PI / 30
    const [x, y] = edge(l, angle, 0.049)
    const main = minute % 15 === 0
    if (minute === 0) {
      c.beginPath()
      c.moveTo(x - size * 0.024, y - size * 0.02)
      c.lineTo(x + size * 0.024, y - size * 0.02)
      c.lineTo(x, y + size * 0.022)
      c.fillStyle = '#eef0f4'
      c.fill()
    } else if (minute % 10 === 0) {
      c.save()
      c.translate(x, y)
      if (round) c.rotate(angle)
      c.fillStyle = '#d6d9df'
      c.fillText(String(minute), 0, size * 0.003)
      c.restore()
    } else if (minute % 5 === 0) mark(angle, 0.03, 0.07, 0.011, main ? colour : '#d6d9df')
    mark(angle, 0.1, minute % 5 ? 0.114 : 0.122, minute % 5 ? 0.0035 : 0.008, main ? colour : '#8a909b')
  }
  c.textAlign = 'start'
  c.textBaseline = 'alphabetic'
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

/** The big gear and the small one, each in its own picture. */
function gearPictures(l, colour) {
  return [0, 1].map(which => {
    const { width, middle } = l.gears.find(one => one.which === which)
    const [canvas, c] = sheet(width, width)
    if (which === 0) gear(c, middle, middle, middle - 1, 20, 0, mix(colour, 0.78), mix(colour, 0.32), mix(colour, 0.95))
    else gear(c, middle, middle, middle - 1, 14, 0, '#7b818d', '#363a42', '#a9afba')
    return canvas
  })
}

/** What lies above the gears: arms, dampers and the plate for the time. */
function mechanicOver(c, l) {
  const { size, digit, top, digitsAt } = l
  for (const side of [-1, 1]) {
    arm(c, l, [[-0.3, side * 0.128], [-0.16, side * 0.128], [-0.03, side * 0.225]], 0.06)
    const [px, py] = at(l, 0.018, side * 0.225)
    plate(c, px - size * 0.024, py - size * 0.055, size * 0.048, size * 0.11, size * 0.014, metal(c, px, py, size * 0.05, '#35373c', '#a09b95'), '#17181b', size * 0.004)
    c.fillStyle = 'rgba(0,0,0,.45)'
    for (const k of [-1, 0, 1]) c.fillRect(px - size * 0.024, py + k * size * 0.026 - size * 0.003, size * 0.048, size * 0.006)
  }
  const [x, y] = at(l, 0, 0)
  const pad = size * 0.016
  const wide = digitsAt[3] + digit.width - digitsAt[0]
  const plateX = digitsAt[0] - pad
  plate(c, plateX, top - pad, wide + pad * 2 + size * 0.07, digit.height + pad * 2, size * 0.02, metal(c, plateX + wide / 2, y, wide * 0.6, '#b9b4ae', '#7d7873'), '#2a2b2e', size * 0.005)
  circle(c, x, y, size * 0.058, metal(c, x, y, size * 0.06, '#8d8883', '#3f3c3a'))
}

function mechanic(c, l, colour) {
  const { width, height, size, date } = l
  c.fillStyle = '#060708'
  c.fillRect(0, 0, width, height)
  bezel(c, l, colour)
  const [x, y] = at(l, 0, 0)
  const back = c.createRadialGradient(x, y, 0, x, y, height * 0.42)
  back.addColorStop(0, '#383a40')
  back.addColorStop(1, '#0d0e10')
  outline(c, l, 0.13)
  c.fillStyle = back
  c.fill()
  c.save()
  c.clip()
  c.strokeStyle = 'rgba(255,255,255,.05)'
  c.lineWidth = Math.max(1, size * 0.003)
  for (let i = 3; i < 20; i++) {
    c.beginPath()
    c.arc(x, y, size * 0.03 * i, 0, Math.PI * 2)
    c.stroke()
  }
  c.restore()
  // The window for the date follows the frame on its right
  c.save()
  c.beginPath()
  const left = x + size * 0.1
  const right = Array.from({ length: 181 }, (_, i) => edge(l, i * Math.PI / 180, 0.16)).filter(([px]) => px >= left)
  right.forEach(one => c.lineTo(...one))
  c.quadraticCurveTo(left - size * 0.005, y, ...right[0])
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
  c.restore()
  c.fillStyle = colour
  c.fillRect(date.weekday[0] - size * 0.09, y - size * 0.003, size * 0.18, size * 0.006)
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
    const [px, py] = edge(l, hour * Math.PI / 6, 0.135)
    c.fillText(String(hour), px, py + size * 0.004)
  }
  c.textAlign = 'start'
  c.textBaseline = 'alphabetic'
  datePlate(c, l, '#0b0d11', mix(colour, 0.8))
}

/** A glow that fades away behind the hand, so that its steps look softer. */
function glow(c, { width, height, middle }, size, colour) {
  const image = c.createImageData(width, height)
  const ink = rgb(colour)
  const [inner, outer] = [size * 0.05, middle - 2]
  for (let y = 0; y < middle; y++) {
    for (let x = 0; x < width / 2; x++) {
      const [dx, dy] = [width / 2 - x - 0.5, middle - y - 0.5]
      const r = Math.hypot(dx, dy)
      const left = 1 - Math.atan2(dx, dy) / TRAIL
      if (left <= 0 || r <= inner || r >= outer) continue
      const rim = Math.min(1, outer - r) * Math.min(1, (r - inner) / (size * 0.12))
      image.data.set([...ink, Math.round(165 * left ** 1.6 * rim)], (y * width + x) * 4)
    }
  }
  c.putImageData(image, 0, 0)
}

/** The three hands, each pointing up in its own picture. */
function drawHands({ hands, size }, colour, trail) {
  return hands.map(({ width, height, middle, hub }, which) => {
    const [canvas, c] = sheet(width, height)
    const x = width / 2
    if (which === 2) {
      if (trail) trail(c, { width, height, middle }, colour)
      c.fillStyle = colour
      c.beginPath()
      c.moveTo(x - size * 0.0015, 1)
      c.lineTo(x + size * 0.0015, 1)
      c.lineTo(x + size * 0.0045, middle)
      c.lineTo(x - size * 0.0045, middle)
      c.fill()
      circle(c, x, middle, hub * 0.46, colour)
      circle(c, x, middle, hub * 0.2, '#15171b')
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

function datePlate(c, { date, size, width }, fill, edge) {
  const wide = date.width + size * 0.07
  plate(c, (width - wide) / 2, date.day[1] - date.tall * 0.36, wide, date.tall * (CAPITAL + 0.72), size * 0.03, fill, edge, Math.max(1, size * 0.006))
}

function gears(c, l, colour) {
  const { width, height, size } = l
  const spread = { ...l, stretch: height / size }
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
  gear(c, ...at(spread, 0.2, -0.2), size * 0.155, 22, 0.1, '#585e69', '#2b2f36', '#8c929d')
  gear(c, ...at(spread, -0.15, -0.22), size * 0.19, 28, 0, mix(colour, 0.75), mix(colour, 0.3), rim)
  gear(c, ...at(spread, -0.27, 0.2), size * 0.13, 18, 0.2, '#8b909b', '#3a3e46', rim)
  gear(c, ...at(spread, 0.27, 0.22), size * 0.15, 22, 0.05, mix(colour, 0.7), mix(colour, 0.28), rim)
  gear(c, ...at(spread, 0.03, 0.34), size * 0.11, 16, 0, '#6c727d', '#2f333a', '#9ba1ac')
  marks(c, l, colour)
  plates(c, l, colour)
  const { digit, top } = l
  for (const side of [-1, 1]) for (const end of [0, 1]) screw(c, x + side * size * 0.372, top + digit.height * end, size * 0.014, side + end)
}

function ring(c, l, colour) {
  const { width, height, size } = l
  c.fillStyle = '#050608'
  c.fillRect(0, 0, width, height)
  const glow = c.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, size * 0.5)
  glow.addColorStop(0, mix(colour, 0.26))
  glow.addColorStop(1, '#050608')
  c.fillStyle = glow
  c.fillRect(0, 0, width, height)
  marks(c, l, colour)
  outline(c, l, 0.095)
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

/**
 * The canvases of a face, and `paint(c, now)`, which shows it as the watch will at that time.
 * With `turn` the gears turn with the seconds; otherwise they are part of the background.
 * `name` is written on the designs that have a place for it. With `trail` the second hand leaves a glow.
 */
export function drawFace(screen, { style, colour, picture, turn, trail, name }) {
  const design = DESIGNS[style]
  const layout = design ? design.layout(screen, trail) : faceLayout(screen, style, trail)
  layout.name = name?.trim() || 'LNbook'
  const { width, height, round, size, digit, colon, date, half } = layout
  const [whole, c] = sheet(width, height)
  ;(design?.draw || DRAW[style])(c, layout, colour, picture)
  const turning = (to, one, drawn, angle) => {
    to.save()
    to.translate(one.x + one.width / 2, one.y + one.middle)
    to.rotate(angle)
    to.drawImage(drawn, -one.width / 2, -one.middle)
    to.restore()
  }
  let gears = null, over = null
  if (design?.spin) {
    gears = design.spin(layout, colour)
    if (design.over) {
      const [part, p] = sheet(layout.over.width, layout.over.height)
      p.translate(-layout.over.x, -layout.over.y)
      design.over(p, layout, colour)
      over = part
    }
  } else if (layout.gears) {
    const [all, a] = sheet(width, height)
    mechanicOver(a, layout)
    const wheels = gearPictures(layout, colour)
    if (turn) {
      gears = wheels
      const [part, p] = sheet(layout.over.width, layout.over.height)
      p.drawImage(all, -layout.over.x, -layout.over.y)
      over = part
    } else {
      layout.gears.forEach(one => turning(c, one, wheels[one.which], 0))
      c.drawImage(all, 0, 0)
    }
  }
  const background = round ? (() => {
    const side = screen.newer ? size - size % 2 : size
    const [square, s] = sheet(side, side)
    s.drawImage(whole, (side - width) / 2, (side - height) / 2)
    return shaped(square, side, side, side / 2)
  })() : shaped(whole, screen.newer ? width - width % 2 : width, screen.newer ? height - height % 2 : height, 0)

  const ink = style === 'mechanic' ? '#0b0c0e' : colour
  const ten = (draw) => Array.from({ length: 10 }, (_, i) => draw(String(i)))
  const digits = design ? ten(n => design.digit(n, digit, colour)) : layout.digital ? ten(n => letter(n, digit, ink)) : []
  const minutes = design?.minute && ten(n => design.minute(n, digit, colour)) // when they look different from the hours
  const dots = design ? design.digit(':', colon, colour) : layout.digital && letter(':', colon, style === 'mechanic' ? ink : '#f2f4f8')
  const hands = (design?.hands || drawHands)(layout, colour, trail && ((to, one, ink) => glow(to, one, size, ink)))
  const text = design?.text || '#f2f4f8'

  const paint = (to, now) => {
    const [h, m, s] = [now.getHours(), now.getMinutes(), now.getSeconds()]
    const angle = (part) => part * Math.PI * 2
    to.clearRect(0, 0, width, height)
    to.drawImage(background, (width - background.width) >> 1, (height - background.height) >> 1)
    const parts = [(h % 12 + m / 60) / 12, (m + s / 60) / 60, s / 60]
    if (gears) {
      layout.gears.forEach(one => turning(to, one, gears[one.which], angle(parts[(one.hand || 3) - 1])))
      if (over) to.drawImage(over, layout.over.x, layout.over.y)
    }
    if (layout.digital) {
      const hour = half ? h % 12 || 12 : h
      ;[hour / 10 | 0, hour % 10, m / 10 | 0, m % 10].forEach((n, i) => to.drawImage((i > 1 && minutes || digits)[n], layout.digitsAt[i], layout.tops?.[i] ?? layout.top))
      to.drawImage(dots, layout.colonAt, layout.colonTop ?? layout.top)
    }
    to.fillStyle = text
    to.textAlign = 'center'
    const write = (text, [x, y], tall) => {
      to.font = FONT.replace('{}', `${tall}px`)
      to.fillText(text, x, y + tall * CAPITAL)
    }
    write(['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][now.getDay()], date.weekday, date.tall)
    write(String(now.getDate()).padStart(2, '0'), date.day, date.tall)
    if (half) write(h < 12 ? 'AM' : 'PM', half.at, half.tall)
    layout.hands.forEach((one, i) => turning(to, one, hands[i], angle(parts[i])))
  }
  return { layout, background, digits, minutes, colon: dots, hands, gears, over, text, paint }
}

const pixels = (canvas) => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)

/** The file for this watch. */
export function makeFace(screen, choice) {
  const { layout, background, digits, minutes, colon, hands, gears, over, text, paint } = drawFace(screen, choice)
  const [shown, c] = sheet(screen.width, screen.height)
  paint(c, new Date(2027, 0, 20, 10, 8, 36))
  const preview = shaped(shown, screen.previewWidth, screen.previewHeight, screen.previewCorner)
  return faceFile({
    layout, background: pixels(background), preview: pixels(preview), digits: digits.map(pixels), minutes: minutes?.map(pixels), colon: colon && pixels(colon), hands: hands.map(pixels),
    gears: gears?.map(pixels), over: over && pixels(over), colour: rgb(text), newer: screen.newer,
  })
}
