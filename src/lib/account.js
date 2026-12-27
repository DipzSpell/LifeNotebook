/** account.js — everything saved for a person outside the main app state, and deleting it. */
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
