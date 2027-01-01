/**
 * watchFace.js — a watch face as the file that a Fastrack (EA) watch takes:
 * a head of 184 bytes, a table that says what goes where, and the pictures.
 * The watch draws the time and date on top of the background by itself, and turns the
 * hands. The layout of a hand is described in docs/PROTOCOL-APEX.md of NullDonut/openboat.
 */
const HEAD = 184
const TABLE = 8192
const PICTURE = 1, HAND = 2, TEXT = 5, DIGIT = 6 // kinds of parts
const DAY = 8, WEEKDAY = 9, AM_PM = 20 // kinds of text

// What the watch's own lettering looks like, by the width of its screen: [width of the box, size, height in pixels]
const LETTERS = { 240: [50, 2, 16], 320: [90, 4, 26], 356: [100, 4, 40], 368: [125, 4, 40], 390: [130, 5, 45], 410: [130, 5, 45], 412: [130, 5, 45], 466: [100, 4, 36] }
const AM_PM_LETTERS = { 240: [30, 1, 12], 320: [40, 2, 16], 368: [40, 2, 16], 412: [60, 4, 24], 466: [60, 4, 24] } // the others have none

const even = (n) => Math.round(n / 2) * 2

/** Hands: how wide, how far up from the middle, and how far down past it, as shares of the screen. */
const HANDS = [[0.07, 0.235, 0.05], [0.06, 0.345, 0.06], [0.034, 0.385, 0.1]]

/** Where everything goes on this watch's screen. `style` is one of FACE_STYLES. */
export function faceLayout({ width, height, round }, style) {
  const size = Math.min(width, height)
  const hands = style === 'mechanic' || style === 'analog' ? HANDS.map(([wide, up, down]) => {
    const w = even(size * wide)
    const top = Math.round(size * up)
    return { width: w, height: even(top + size * down), x: Math.round((width - w) / 2), y: Math.round(height / 2) - top, middle: top }
  }) : []
  if (style === 'mechanic') return mechanicLayout({ width, height, round, size, hands })
  const digit = { width: even(size * 0.112), height: even(size * 0.19) }
  const colon = { width: even(size * 0.05), height: digit.height }
  const left = Math.round((width - digit.width * 4 - colon.width) / 2)
  const top = Math.round(height * 0.5 - digit.height * 0.62)
  const [box, letters, tall] = LETTERS[width] || [Math.round(width * 0.28), 4, Math.round(width * 0.09)]
  const gap = Math.round(tall * 2.6) // from the weekday to the day
  const dateWidth = gap + tall * 1.2
  const date = { x: Math.round((width - dateWidth) / 2), y: Math.round(style === 'analog' ? height / 2 + size * 0.15 : top + digit.height * 1.42), box, letters, tall, gap, down: 0, width: dateWidth }
  const small = AM_PM_LETTERS[width]
  const at = [left, left + digit.width, left + digit.width * 2 + colon.width, left + digit.width * 3 + colon.width]
  const half = small && { x: at[3] + digit.width + 4, y: top + digit.height - Math.round(small[2] * 1.5), box: small[0], letters: small[1], tall: small[2] }
  return { width, height, round, size, digital: style !== 'analog', digit, colon, top, digitsAt: at, colonAt: left + digit.width * 2, date, half: style !== 'analog' && half, hands }
}

/** The time on a plate on the left, weekday over day in a window on the right. */
function mechanicLayout(screen) {
  const { width, height, size } = screen
  const digit = { width: even(size * 0.066), height: even(size * 0.116) }
  const colon = { width: even(size * 0.03), height: digit.height }
  const left = Math.round(width / 2 - size * 0.352)
  const [box, letters, tall] = LETTERS[width] || [Math.round(width * 0.28), 4, Math.round(width * 0.09)]
  const x = Math.round(width / 2 + size * 0.135)
  const small = AM_PM_LETTERS[width]
  const y = Math.round(height / 2 - tall * 1.3)
  return {
    ...screen, digital: true, digit, colon, top: Math.round(height / 2 - digit.height / 2), colonAt: left + digit.width * 2,
    digitsAt: [0, 1, 2, 3].map(i => left + digit.width * i + (i > 1 ? colon.width : 0)),
    date: { x, y, box, letters, tall, gap: 0, down: Math.round(tall * 1.4), width: tall * 2.2 },
    half: small && { x, y: Math.round(y + tall * 2.75), box: small[0], letters: small[1], tall: small[2] },
  }
}

/** One picture. `pixels` are red, green, blue and alpha, as a canvas gives them. `at` is where it will start among the pictures. */
export function pictureBytes({ width, height, data: pixels }, at, { clear, newer }) {
  const count = width * height
  const start = newer ? 20 : 4
  const each = clear ? (newer ? 4 : 3) : 2
  const out = new Uint8Array(start + count * each)
  const head = new DataView(out.buffer)
  const kind = newer ? (clear ? 4 : 21) : (clear ? 5 : 4)
  head.setUint32(0, (height << 21 | width << 10 | kind) >>> 0, true)
  if (newer) {
    head.setUint32(4, count * each, true)
    head.setUint32(8, at + start, true)
  }
  for (let i = 0, from = 0, to = start; i < count; i++, from += 4, to += each) {
    if (newer && clear) {
      for (let k = 0; k < 4; k++) out[to + k] = pixels[from + k]
      continue
    }
    const colour = (pixels[from] >> 3) << 11 | (pixels[from + 1] >> 2) << 5 | pixels[from + 2] >> 3
    head.setUint16(to, colour, newer)
    if (clear) out[to + 2] = pixels[from + 3]
  }
  return out
}

/** `colour` is [red, green, blue] for the date; the digits are pictures and have their own. */
export function faceFile({ layout, background, preview, digits, colon, hands = [], colour, newer, now = Date.now() }) {
  const pictures = []
  let length = 0
  const add = (picture, clear = true) => {
    const at = length
    const bytes = pictureBytes(picture, at, { clear, newer })
    pictures.push(bytes)
    length += bytes.length
    return at
  }
  add(preview, false) // has to be the first
  const backgroundAt = add(background)
  const digitsFrom = layout.digital ? digits.map(one => add(one)) : []
  const colonFrom = layout.digital && add(colon)
  const handsFrom = hands.map(one => add(one))

  const head = new Uint8Array(HEAD)
  if (newer) head.set(new TextEncoder().encode('5526'), 18)
  else head.set([0, 0, 0xA0, 6]) // where older watches keep it
  head.set(new TextEncoder().encode(String(now)).slice(0, 32), 108) // its name on the watch

  const table = new DataView(new ArrayBuffer(TABLE))
  let row = 0
  const kinds = []
  const part = (kind, what, x, y, size) => {
    kinds.push(kind)
    table.setUint8(row, kind)
    table.setUint8(row + 1, what)
    table.setInt16(row + 2, x, true)
    table.setInt16(row + 4, y, true)
    row += size
    return row - size
  }
  const picture = (x, y, from) => table.setUint32(part(PICTURE, 0, x, y, 12) + 8, from, true)
  const digit = (which) => {
    const at = part(DIGIT, which, layout.digitsAt[which - 1], layout.top, 132)
    digitsFrom.forEach((from, i) => table.setUint32(at + 8 + i * 4, from, true))
  }
  const text = (what, x, y, box, letters) => {
    const at = part(TEXT, what, x, y, 32)
    ;[box, ...colour, 2, letters].forEach((v, i) => table.setUint8(at + 6 + i, v))
  }
  picture((layout.width - background.width) >> 1, (layout.height - background.height) >> 1, backgroundAt)
  if (layout.digital) {
    digit(1)
    digit(2)
    picture(layout.colonAt, layout.top, colonFrom)
    digit(3)
    digit(4)
  }
  const { date, half } = layout
  text(WEEKDAY, date.x, date.y, date.box, date.letters)
  text(DAY, date.x + date.gap, date.y + date.down, date.box, date.letters)
  if (half) text(AM_PM, half.x, half.y, half.box, half.letters)
  else if (layout.digital) { // an empty one, as its own app does for these screens
    kinds.push(TEXT)
    row += 32
  }
  // Last, so that they turn above everything else
  layout.hands.forEach((hand, i) => {
    const at = part(HAND, i + 1, hand.x, hand.y, 24)
    table.setUint32(at + 8, handsFrom[i], true)
    ;[hand.height, hand.width, 0, 360, hand.width / 2, hand.middle].forEach((v, k) => table.setUint16(at + 12 + k * 2, v, true))
  })
  head.set(kinds, 144)

  const file = new Uint8Array(HEAD + TABLE + length)
  file.set(head)
  file.set(new Uint8Array(table.buffer), HEAD)
  let at = HEAD + TABLE
  for (const one of pictures) {
    file.set(one, at)
    at += one.length
  }
  return file
}

/** The places for faces that were put on the watch, from its answer to 'face'. */
export function facePlaces(said) {
  const ids = Array.from({ length: 10 }, (_, i) => said[`place${i}`])
  const last = ids.findLastIndex(Boolean)
  return ids.slice(0, last + 1).map((id, i) => ({ id, number: i + 1, now: Boolean(id) && id === said.current })).filter(p => p.id)
}
