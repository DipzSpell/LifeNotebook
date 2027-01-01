/** watchFaceDraw.js — the small parts that the watch faces are drawn with. `l` is the layout of a face. */

export const FONT = 'bold {} "sans-serif-condensed", "Arial Narrow", "Roboto Condensed", sans-serif'
export const rgb = (hex) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
export const mix = (hex, part, to = 0) => `rgb(${rgb(hex).map(v => Math.round(v * part + to * (1 - part))).join(',')})`

export function sheet(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return [canvas, canvas.getContext('2d', { willReadFrequently: true })]
}

/** Text around the middle of x, y (or from x, with align 'left'), as big as fits in wide × tall. Any script. */
export function label(c, text, x, y, wide, tall, { font = FONT, fill, stroke, line = 0, align = 'center' }) {
  c.save()
  c.textAlign = align
  c.textBaseline = 'alphabetic'
  c.font = font.replace('{}', '100px')
  const { width, actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = c.measureText(text)
  const capital = c.measureText('H').actualBoundingBoxAscent
  // By its capitals, so that a name without tall letters isn't huge
  const times = Math.min(wide / Math.max(width, 1), tall / Math.max(capital, up, up * 0.6 + down))
  c.translate(x, y + (Math.max(up, capital) - (down > capital * 0.1 ? down : 0)) / 2 * times)
  c.font = font.replace('{}', `${100 * times}px`)
  if (stroke) {
    c.lineJoin = 'round'
    c.lineWidth = line * 2
    c.strokeStyle = stroke
    c.strokeText(text, 0, 0)
  }
  c.fillStyle = fill
  c.fillText(text, 0, 0)
  c.restore()
}

export function circle(c, x, y, r, fill) {
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fillStyle = fill
  c.fill()
}

export function metal(c, x, y, r, light, dark) {
  const shade = c.createLinearGradient(x - r, y - r, x + r, y + r)
  shade.addColorStop(0, light)
  shade.addColorStop(0.5, dark)
  shade.addColorStop(1, light)
  return shade
}

export function screw(c, x, y, r, turn) {
  circle(c, x, y, r, metal(c, x, y, r, '#a4a9b3', '#4d525b'))
  c.save()
  c.translate(x, y)
  c.rotate(turn)
  c.fillStyle = '#1d2025'
  c.fillRect(-r * 0.75, -r * 0.14, r * 1.5, r * 0.28)
  c.restore()
}

export function plate(c, x, y, width, height, radius, fill, edge, line) {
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

export const at = (l, dx, dy) => [l.width / 2 + dx * l.size, l.height / 2 + dy * l.size * (l.stretch || 1)]

/** The point this far inside the edge of the screen, in this direction (0 is up). Rectangles have round corners. */
export function edge({ width, height, size, round }, angle, inset) {
  const [dx, dy] = [Math.sin(angle), -Math.cos(angle)]
  const power = round ? 2 : 5
  const far = (Math.abs(dx) / (width / 2 - inset * size)) ** power + (Math.abs(dy) / (height / 2 - inset * size)) ** power
  const r = far ** (-1 / power)
  return [width / 2 + dx * r, height / 2 + dy * r]
}

export function outline(c, l, inset) {
  c.beginPath()
  for (let i = 0; i < 360; i++) c.lineTo(...edge(l, i * Math.PI / 180, inset))
  c.closePath()
}

/** Minute marks along the edge, whatever its shape. */
export function marks(c, l, colour) {
  for (let i = 0; i < 60; i++) {
    const big = i % 5 === 0
    c.beginPath()
    c.moveTo(...edge(l, i * Math.PI / 30, big ? 0.072 : 0.046))
    c.lineTo(...edge(l, i * Math.PI / 30, 0.022))
    c.lineWidth = l.size * (big ? 0.012 : 0.005)
    c.strokeStyle = i % 15 === 0 ? colour : big ? '#e6e8ec' : '#7c828d'
    c.stroke()
  }
}
