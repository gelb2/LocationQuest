// 정본: [클라우드플레어 워커](../INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커)
// What Next.js keeps between requests (the visitors' home, the visitors' rows), in the storage of the one AppServer. Pages made by the
// build are files beside the worker. One object answers every request, so a tag marked here counts for the next request at once.
const context = () => globalThis[Symbol.for('__cloudflare-context__')]
const storage = () => context()?.ctx.storage?.kv
const pageKey = (key, type = 'cache') => `page:${process.env.OPEN_NEXT_BUILD_ID}:${type}:${key}`
/** A value of the object's storage holds 2 MB at most; a page is written as text. */
const largest = 1_900_000

async function builtPage(key) {
  const path = ['cdn-cgi', '_lq', 'pages', ...`${key}.cache`.split('/').filter(Boolean)]
  if (path.some(part => part === '.' || part === '..')) return null
  const answer = await context().env.ASSETS.fetch('http://assets.local/' + path.map(encodeURIComponent).join('/'), { redirect: 'manual' })
  if (!answer.ok) { await answer.body?.cancel(); return null }
  return { value: await answer.json(), lastModified: globalThis.__BUILD_TIMESTAMP_MS__ }
}

export const incrementalCache = {
  name: 'lq-object-storage',
  async get(key, type) {
    const kept = storage()?.get(pageKey(key, type))
    if (kept) {
      const value = JSON.parse(kept.text), seconds = value.revalidate
      // Past its time the page is made again for this request: no queue and no second server to make it behind the answer.
      return typeof seconds === 'number' && Date.now() > kept.at + seconds * 1000 ? null : { value, lastModified: kept.at }
    }
    return type === undefined || type === 'cache' ? builtPage(key) : null
  },
  async set(key, value, type) {
    const text = JSON.stringify(value), store = storage()
    if (!store || text.length * 2 > largest) return
    // The pages of earlier builds go when a build keeps its first.
    const mine = `page:${process.env.OPEN_NEXT_BUILD_ID}:`
    if (store.get('build') !== mine) {
      for (const [old] of store.list({ prefix: 'page:' })) store.delete(old)
      store.put('build', mine)
    }
    store.put(pageKey(key, type), { text, at: Date.now() })
  },
  async delete(key) { storage()?.delete(pageKey(key)) },
}

const markOf = tag => storage()?.get('tag:' + tag)

export const tagCache = {
  name: 'lq-object-storage-tags',
  mode: 'nextMode',
  async getLastRevalidated(tags) { return Math.max(0, ...tags.map(tag => markOf(tag)?.at ?? 0)) },
  async hasBeenRevalidated(tags, since = Date.now()) {
    const now = Date.now()
    return tags.some(tag => {
      const mark = markOf(tag)
      return mark && (mark.expire === undefined ? mark.at >= since : mark.expire <= now && mark.expire >= since)
    })
  },
  async writeTags(tags) {
    const at = Date.now()
    for (const each of tags) storage()?.put('tag:' + (each.tag ?? each), { at, ...(each.expire !== undefined && { expire: each.expire }) })
  },
}
