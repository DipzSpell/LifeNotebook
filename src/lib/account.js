/** account.js — everything saved for a person outside the main app state: reading, putting back and deleting it. */
import { supabase } from './supabase'

const TABLES = ['journal_entries', 'notebooks', 'trades', 'health_readings']
// This project's database never got that table, so nothing is stored in it
const isMissing = (error) => ['42P01', 'PGRST205'].includes(error?.code)

/** { journal_entries: [...], trades: [...], … } */
export async function loadRecords(uid) {
  const records = {}
  for (const table of TABLES) {
    records[table] = []
    // The server sends at most 1000 rows at a time
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from(table).select('*').eq('user_id', uid).order('id').range(from, from + 999)
      if (error && !isMissing(error)) throw error
      records[table].push(...(data ?? []))
      if ((data?.length ?? 0) < 1000) break
    }
  }
  return records
}

/** The same row always gets the same new id, so a second try finds the first one's rows. */
async function ownId(uid, id) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${uid}:${id}`)))
  const hex = Array.from(hash.slice(0, 16), byte => byte.toString(16).padStart(2, '0')).join('')
  return hex.replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12})$/, '$1-$2-8$3-a$4-$5')
}

/** Adds rows from loadRecords() to this account, over the ones that are there already. */
export async function saveRecords(uid, records) {
  for (const table of TABLES) {
    const saved = Array.isArray(records[table]) ? records[table] : []
    const rows = await Promise.all(saved.map(async (row) => {
      // One journal entry a day, so the day says which one it is
      if (table === 'journal_entries') {
        const { id: _id, ...entry } = row
        return { ...entry, user_id: uid }
      }
      // Another account's rows may still be there under their own ids
      return { ...row, id: row.user_id === uid ? row.id : await ownId(uid, row.id), user_id: uid }
    }))
    for (let from = 0; from < rows.length; from += 500) {
      const { error } = await supabase.from(table).upsert(rows.slice(from, from + 500), { onConflict: table === 'journal_entries' ? 'user_id,entry_date' : 'id' })
      if (isMissing(error)) break
      if (error) throw error
    }
  }
}

export async function deleteRecords(uid) {
  for (const table of [...TABLES, 'user_states']) {
    // supabase-js reports failures in `error` instead of throwing
    const { error } = await supabase.from(table).delete().eq('user_id', uid)
    if (error && !isMissing(error)) throw error
  }
}

/** Needs delete_account_migration.sql. */
export async function deleteAccount() {
  const { error } = await supabase.rpc('delete_my_account')
  if (error?.code === 'PGRST202') throw new Error('Deleting accounts isn’t switched on yet. Send us an email and we’ll do it for you.')
  if (error) throw error
}
