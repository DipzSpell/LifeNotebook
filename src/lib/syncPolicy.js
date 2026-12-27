/**
 * syncPolicy.js — decides which copy of the app state to load.
 *
 * meta = { base, stamp } describes the last successful sync:
 *   base  — the cloud row's updated_at at that moment
 *   stamp — state.updatedAt of what was synced
 * Local edits win only when the cloud row has not moved since `base`;
 * otherwise another device wrote to it and the cloud copy is kept.
 */
export function chooseState({ local, meta, cloudRow }) {
  if (!cloudRow?.state) return { source: local ? 'local' : 'seed', conflict: false }
  const dirty = !!local?.updatedAt && local.updatedAt !== meta?.stamp
  if (dirty && meta?.base && meta.base === cloudRow.updated_at) {
    return { source: 'local', conflict: false }
  }
  return { source: 'cloud', conflict: dirty }
}
