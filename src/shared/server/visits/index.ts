// 정본: [방문 통계](../../../../OPERATOR-SECURITY-CANON.md#방문-통계)
import 'server-only'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { bindings, hosted, onCloudflare } from '../host.mjs'
import { Visits } from './store.mjs'

/** The name of the Durable Object that keeps the counts, beside `app` (cloudflare/worker.mjs). */
type Counter = { visitSummary(days: number): Promise<VisitCounts>; visitLimited(action: string): Promise<void> }
type Share = { key: string; opens: number }
export interface VisitDay { day: string; opens: number; browsers: number; players: number; explore: number; battle: number; heavy: number }
type Activity = { day: number; week: number; month: number }
export interface VisitCounts {
  at: number; days: VisitDay[]; browsers: number; active: Activity
  modes: { explore: Activity; battle: Activity }
  returns: { day: number; eligible: number; returned: number }[]
  families: Share[]
  usage: {
    days: { day: string; opens: number; entries: number; seconds: number; view2d: number; view3d: number; armory: number }[]
    actions: { key: 'view2d' | 'view3d' | 'armory'; times: number; entries: number; browsers: number }[]
    performance: { device: string; frames: number; ms: number; slow: number }[]
  }
  devices: Share[]; sources: Share[]; countries: Share[]; autos: { driver: number; name: number }; limited: { action: string; slots: number }[]
}

function counter() {
  const app = (bindings() as unknown as { APP: { idFromName(name: string): unknown; get(id: unknown, where: object): Counter } }).APP
  return app.get(app.idFromName('visits'), { locationHint: 'apac' })
}

// The page, the API and the request limits are separate bundles of one process.
const shared = globalThis as typeof globalThis & { lqVisits?: Visits }

/** A local server counts in a file beside its photos. Vercel and a server without that folder keep nothing. */
export function localVisits() {
  const folder = process.env.LOCATIONQUEST_LOCAL_FILES
  if (hosted() || !folder) return
  if (!shared.lqVisits) {
    mkdirSync(/* turbopackIgnore: true */ folder, { recursive: true, mode: 0o700 })
    const { DatabaseSync } = process.getBuiltinModule('node:sqlite')
    const file = new DatabaseSync(join(/* turbopackIgnore: true */ folder, 'visits.sqlite'))
    shared.lqVisits = new Visits({ exec(query, ...values) {
      const rows = file.prepare(query).all(...values) as Record<string, unknown>[]
      return { toArray: () => rows, rowsRead: rows.length }
    } })
  }
  return shared.lqVisits
}

export async function visitCounts(days: number): Promise<VisitCounts | undefined> {
  return onCloudflare ? counter().visitSummary(days) : localVisits()?.summary(days) as VisitCounts | undefined
}

const told = new Set<string>()
/** Notes that a request limit was reached: once for each action in a quarter of an hour. It never holds or breaks the answer. */
export function noteLimited(action: string) {
  const mark = action + Math.floor(Date.now() / 900_000)
  if (told.has(mark)) return
  if (told.size > 200) told.clear()
  told.add(mark)
  try {
    if (onCloudflare) void counter().visitLimited(action).catch(() => undefined)
    else localVisits()?.limited(action)
  } catch { /* The limit itself still answers */ }
}
