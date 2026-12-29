/** crashText.js — keeps what a crash report needs and drops what people wrote. */

// Not mistakes in LNbook: no internet, browser add-ons, and an open page that is older than the website
const NOT_OURS = /ResizeObserver|^Script error|Failed to fetch|Load failed|NetworkError|network error|AbortError|dynamically imported module|Importing a module|preload CSS/i

/** An error's own text can quote someone's data, so quoted parts, emails and long numbers go. */
export function cleanMessage(text) {
  const line = String(text ?? '').trim().split('\n')[0]
  if (/JSON/.test(line)) return 'Invalid JSON' // these quote the text itself
  return line
    .replace(/\?\S*/g, '')
    .replace(/\((reading|setting) '([\w$]+)'\)/g, '($1 $2)') // the name of a field in the code
    .replace(/"[^"]*("|$)/g, '"…"')
    .replace(/(^|\W)'[^']*('(?!\w)|$)/g, "$1'…'")
    .replace(/\S+@\S+/g, '…')
    .replace(/\d{4,}/g, '#')
    .slice(0, 300)
}

/** Only the places in the code, from a browser or from Android. The other lines repeat the message. */
export const cleanStack = (stack) => String(stack ?? '').split('\n')
  .map(line => line.trim().replace(/^(Caused by: [\w.$]+).*/, '$1').replace(/https?:\/\/[^\s)]*\//g, '').replace(/\?[^\s:)]*/g, ''))
  .filter(line => /^(at |Caused by: )|^[^\s@]*@\S+:\d+$/.test(line))
  .slice(0, 25).join('\n')

/** Anything that was thrown → { message, stack }, or null when it isn't worth a report. */
export function describeError(error) {
  const text = typeof error === 'string' ? error : error?.message
  if (!text || NOT_OURS.test(`${error.name ?? ''} ${text}`) || NOT_OURS.test(text) || /-extension:\/\//.test(error.stack ?? '')) return null
  const name = error.name && error.name !== 'Error' ? `${error.name}: ` : ''
  return { message: name + cleanMessage(text), stack: cleanStack(error.stack) }
}
