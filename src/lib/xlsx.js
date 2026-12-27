/**
 * xlsx.js — reads the cells of an Excel file (.xlsx) on the device: a zip of XML
 * files. Only values are read; formulas give the result Excel saved with them.
 */
const NOT_XLSX = 'This isn’t an .xlsx file. In Excel or Google Sheets, save it as “Excel workbook (.xlsx)” without a password.'
const MAX_COLUMNS = 200
const MAX_ROWS = 5000

/** The files in a zip: { path: () => Promise<text> } */
function unzip(buffer) {
  const view = new DataView(buffer)
  let end = buffer.byteLength - 22
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new Error(NOT_XLSX)

  const files = {}
  let at = view.getUint32(end + 16, true)
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    const method = view.getUint16(at + 10, true)
    const size = view.getUint32(at + 20, true)
    const nameLength = view.getUint16(at + 28, true)
    const start = view.getUint32(at + 42, true)
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength))
    files[name] = () => {
      const data = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true)
      const body = new Blob([new Uint8Array(buffer, data, size)])
      return new Response(method ? body.stream().pipeThrough(new DecompressionStream('deflate-raw')) : body).text()
    }
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
  }
  return files
}

const parse = (text) => new DOMParser().parseFromString(text, 'application/xml')
const all = (node, tag) => [...node.getElementsByTagNameNS('*', tag)]
/** Text of an entry, without the reading aids (rPh) of Japanese files. */
const textOf = (node) => all(node, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('')

/** 'AB12' -> [11, 27] */
function position(ref) {
  const [, letters, row] = ref.match(/^([A-Z]+)(\d+)$/)
  return [Number(row) - 1, [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1]
}

/**
 * @returns {Promise<{ name: string, rows: (string|number)[][] }[]>} the visible
 * tabs. Dates and times are Excel's day numbers, counted from 30 Dec 1899.
 */
export async function readXlsx(buffer) {
  let files
  try {
    files = unzip(buffer)
  } catch {
    throw new Error(NOT_XLSX)
  }
  if (!files['xl/workbook.xml']) throw new Error(NOT_XLSX)

  const book = parse(await files['xl/workbook.xml']())
  const links = parse(await files['xl/_rels/workbook.xml.rels']())
  const targets = Object.fromEntries(all(links, 'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target')]))
  const shared = files['xl/sharedStrings.xml'] ? all(parse(await files['xl/sharedStrings.xml']()), 'si').map(textOf) : []

  const tabs = []
  for (const sheet of all(book, 'sheet')) {
    if (/hidden/i.test(sheet.getAttribute('state'))) continue
    const target = targets[[...sheet.attributes].find(a => a.localName === 'id' && a.name !== 'id')?.value]
    const file = target && files[target.startsWith('/') ? target.slice(1) : `xl/${target}`]
    if (!file) continue
    const rows = []
    for (const cell of all(parse(await file()), 'c')) {
      const ref = cell.getAttribute('r')
      if (!ref) continue
      const [r, c] = position(ref)
      if (r >= MAX_ROWS || c >= MAX_COLUMNS) continue
      const type = cell.getAttribute('t')
      const raw = all(cell, 'v')[0]?.textContent ?? ''
      let value = raw
      if (type === 's') value = shared[Number(raw)] ?? ''
      else if (type === 'inlineStr') value = textOf(cell)
      else if (type === 'e') value = ''
      else if ((!type || type === 'n') && raw !== '') value = Number(raw)
      while (rows.length <= r) rows.push([])
      rows[r][c] = typeof value === 'string' ? value.trim() : value
    }
    tabs.push({ name: sheet.getAttribute('name').trim(), rows: rows.map(row => Array.from(row, v => v ?? '')) })
  }
  return tabs
}
