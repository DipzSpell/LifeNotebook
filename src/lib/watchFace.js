/**
 * watchFace.js — a watch face as the file that a Fastrack (EA) watch takes:
 * a head of 184 bytes, a table that says what goes where, and the pictures.
 * The watch draws the time and date on top of the background by itself, and turns the
 * hands. The layout of a hand is described in docs/PROTOCOL-APEX.md of NullDonut/openboat.
 */
const HEAD = 184
const TABLE = 8192
const PICTURE = 1, HAND = 2, TEXT = 5, DIGIT = 6 // kinds of parts
const SECONDS = 3 // after the hours and minutes
const DAY = 8, WEEKDAY = 9, AM_PM = 20 // kinds of text

// What the watch's own lettering looks like, by the width of its screen: [width of the box, size, height in pixels].
// It centres a text in its box, and the capitals start right at the top of it. 320 was measured on a real watch.
const LETTERS = { 240: [50, 2, 18], 320: [90, 4, 29], 356: [100, 4, 40], 368: [125, 4, 40], 390: [130, 5, 45], 410: [130, 5, 45], 412: [130, 5, 45], 466: [100, 4, 36] }
const AM_PM_LETTERS = { 240: [30, 1, 15], 320: [40, 2, 21], 368: [40, 2, 21], 412: [60, 4, 30], 466: [60, 4, 30] } // the others have none
export const CAPITAL = 0.73 // how tall a capital is, of the height of the lettering

export const lettersFor = (width) => {
  const [box, letters, tall] = LETTERS[width] || [Math.round(width * 0.28), 4, Math.round(width * 0.09)]
  return { box, letters, tall }
}
export const smallFor = (width) => AM_PM_LETTERS[width] && { box: AM_PM_LETTERS[width][0], letters: AM_PM_LETTERS[width][1], tall: AM_PM_LETTERS[width][2] }

export const even = (n) => Math.round(n / 2) * 2

/** Hands: how wide, how far up from the middle, and how far down past it, as shares of the screen. */
const HANDS = [[0.07, 0.235, 0.05], [0.06, 0.345, 0.06], [0.034, 0.385, 0.02]] // the second hand ends at the middle

/** The glow behind the second hand: how far back it reaches. */
export const TRAIL = 24 * Math.PI / 180

export const handsFor = ({ width, height }, trail) => HANDS.map(([wide, up, down], i) => {
  const size = Math.min(width, height)
  // As wide on the empty side, since the watch turns a hand around the middle of its picture
  const w = even(size * (trail && i === 2 ? up * Math.sin(TRAIL) * 2 + 0.01 : wide))
  const top = Math.round(size * up)
  return { width: w, height: even(top + size * down), x: Math.round((width - w) / 2), y: Math.round(height / 2) - top, middle: top, hub: size * wide }
})

/** Where everything goes on this watch's screen. `style` is one of FACE_STYLES; with `trail` the second hand leaves a glow. */
export function faceLayout({ width, height, round }, style, trail) {
  const size = Math.min(width, height)
  const hands = style === 'mechanic' || style === 'analog' ? handsFor({ width, height }, trail) : []
  if (style === 'mechanic') return mechanicLayout({ width, height, round, size, hands })
  const digit = { width: even(size * 0.112), height: even(size * 0.19) }
  const colon = { width: even(size * 0.05), height: digit.height }
  const left = Math.round((width - digit.width * 4 - colon.width) / 2)
  const top = Math.round(height * 0.5 - digit.height * 0.62)
  const text = lettersFor(width)
  const y = Math.round(style === 'analog' ? height / 2 + size * 0.16 : top + digit.height * 1.45)
  const date = { ...text, weekday: [Math.round(width / 2 - text.tall * 0.75), y], day: [Math.round(width / 2 + text.tall * 1.25), y], width: text.tall * 3.7 }
  const small = smallFor(width)
  const at = [left, left + digit.width, left + digit.width * 2 + colon.width, left + digit.width * 3 + colon.width]
  const half = small && { ...small, at: [at[3] + digit.width + Math.round(small.tall * 0.85), top + digit.height - Math.round(small.tall * 1.2)] }
  return { width, height, round, size, digital: style !== 'analog', digit, colon, top, digitsAt: at, colonAt: left + digit.width * 2, date, half: style !== 'analog' && half, hands }
}

/** The time on a plate on the left, weekday over day in a window on the right, and gears that turn with the seconds. */
function mechanicLayout(screen) {
  const { width, height, size } = screen
  const [x, y] = [width / 2, height / 2]
  const digit = { width: even(size * 0.066), height: even(size * 0.116) }
  const colon = { width: even(size * 0.03), height: digit.height }
  const left = Math.round(x - size * 0.352)
  const text = lettersFor(width)
  const small = smallFor(width)
  const middle = Math.round(x + size * 0.232)
  const gap = Math.round(size * 0.035)
  const capital = Math.round(text.tall * CAPITAL)
  const stretch = height / size
  const gear = (which, share, dx, dy) => {
    const side = even(size * share * 2 + 2)
    return { which, width: side, height: side, x: Math.round(x + dx * size - side / 2), y: Math.round(y + dy * stretch * size - side / 2), middle: side / 2 }
  }
  const over = { x: Math.round(x - size * 0.385), y: Math.round(y - size * 0.33 * stretch), width: even(size * 0.45), height: even(size * 0.66 * stretch) }
  return {
    ...screen, digital: true, stretch, digit, colon, top: Math.round(y - digit.height / 2), colonAt: left + digit.width * 2,
    digitsAt: [0, 1, 2, 3].map(i => left + digit.width * i + (i > 1 ? colon.width : 0)),
    date: { ...text, weekday: [middle, Math.round(y - gap - capital)], day: [middle, Math.round(y + gap)] },
    half: small && { ...small, at: [middle, Math.round(y + gap * 2 + capital)] },
    gears: [-1, 1].flatMap(side => [gear(1, 0.078, -0.06, side * 0.27), gear(0, 0.125, -0.175, side * 0.2)]), over,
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

/**
 * `gears` are the pictures for layout.gears, and `over` is what covers them; without them they belong to the background.
 * `minutes` are digits of their own for the minutes, if they look different from `digits`.
 * `colour` is [red, green, blue] for the date; the digits are pictures and have their own.
 */
export function faceFile({ layout, background, preview, digits, minutes, colon, hands = [], gears, over, colour, newer, now = Date.now() }) {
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
  const minutesFrom = minutes?.map(one => add(one))
  const colonFrom = layout.digital && add(colon)
  const handsFrom = hands.map(one => add(one))
  const gearsFrom = gears?.map(one => add(one))
  const overFrom = over && add(over)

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
    const at = part(DIGIT, which, layout.digitsAt[which - 1], layout.tops?.[which - 1] ?? layout.top, 132)
    ;(which > 2 && minutesFrom || digitsFrom).forEach((from, i) => table.setUint32(at + 8 + i * 4, from, true))
  }
  const text = (what, [middle, y], { box, letters }) => {
    const at = part(TEXT, what, middle - (box >> 1), y, 32)
    ;[box, ...colour, 2, letters].forEach((v, i) => table.setUint8(at + 6 + i, v))
  }
  picture((layout.width - background.width) >> 1, (layout.height - background.height) >> 1, backgroundAt)
  const turning = (which, { x, y, width, height, middle }, from) => {
    const at = part(HAND, which, x, y, 24)
    table.setUint32(at + 8, from, true)
    ;[height, width, 0, 360, width / 2, middle].forEach((v, k) => table.setUint16(at + 12 + k * 2, v, true))
  }
  if (gears) { // a gear is a hand in another place, mostly for the seconds
    layout.gears.forEach(one => turning(one.hand || SECONDS, one, gearsFrom[one.which]))
    if (over) picture(layout.over.x, layout.over.y, overFrom)
  }
  if (layout.digital) {
    digit(1)
    digit(2)
    picture(layout.colonAt, layout.colonTop ?? layout.top, colonFrom)
    digit(3)
    digit(4)
  }
  const { date, half } = layout
  text(WEEKDAY, date.weekday, date)
  text(DAY, date.day, date)
  if (half) text(AM_PM, half.at, half)
  else if (layout.digital) { // an empty one, as its own app does for these screens
    kinds.push(TEXT)
    row += 32
  }
  // Last, so that they turn above everything else
  layout.hands.forEach((hand, i) => turning(i + 1, hand, handsFrom[i]))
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
