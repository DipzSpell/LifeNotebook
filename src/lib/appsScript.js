/**
 * appsScript.js — talking to the scripts people run in their own Google account:
 * one in the habit sheet (sheetScript.js), one for Google Tasks (tasksScript.js).
 */
import { storage } from './storage'

const TIMEOUT = 45_000

export const isScriptUrl = (url) =>
  /^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/.test(url)

export const BAD_LINK = 'That isn’t the web app link. It starts with https://script.google.com/macros/s/ and ends with /exec.'

/** @param who what is at the other end, as in “Could not reach the sheet” */
export async function callScript({ url, key }, ask, who) {
  let answer
  try {
    // A plain text body: Apps Script can't answer the check browsers make for JSON
    const res = await fetch(url, { method: 'POST', body: JSON.stringify({ key, ...ask }), signal: AbortSignal.timeout(TIMEOUT) })
    answer = await res.text()
  } catch {
    throw new Error(`Could not reach ${who}. Check your internet, and that the script’s access is set to “Anyone”.`)
  }
  let data
  try {
    data = JSON.parse(answer)
  } catch {
    throw new Error('The link opened a Google page, not the script. Set its access to “Anyone” and deploy again.')
  }
  if (data.ok) return data
  if (data.error === 'key') throw new Error('The script has a different key. Copy it again from here, then deploy a new version.')
  if (data.error === 'service') throw new Error('The script can’t use Google Tasks yet. In the script, press + next to Services, add Google Tasks API, then deploy a new version.')
  throw new Error(`${who[0].toUpperCase()}${who.slice(1)} answered: ${data.error}`)
}

/** This device's key for a script, made before there is a connection to keep it in. */
export function scriptKey(uid, name) {
  let key = storage.get(name, uid)
  if (!key) {
    key = [...crypto.getRandomValues(new Uint8Array(20))].map(b => b.toString(16).padStart(2, '0')).join('')
    storage.set(name, key, uid)
  }
  return key
}
