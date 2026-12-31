// 정본: [방문 통계](../../../../OPERATOR-SECURITY-CANON.md#방문-통계)
import { activeUsage, pagesTable, pageUsage, savePage, visits } from './usage.mjs'
// Counts of visits in SQLite. The worker keeps it in a Durable Object (cloudflare/worker.mjs), a local
// server in a file (./index.ts). A browser is the hash of a number it made for itself. No address, no User-Agent, no referrer.

/** @typedef {{ exec(query: string, ...values: (string | number)[]): { toArray(): Record<string, any>[], rowsRead: number } }} Sql */
/** @typedef {{ browser: string, step: 'open' | 'explore' | 'battle', device: string, source: string, country: string, auto: '' | 'driver' | 'name', network: string, snapshot?: { day: string, page: string, family: string, explore: number, battle: number, view2d: number, view3d: number, armory: number, seconds: number, frames: number, ms: number, slow: number } }} Seen */

const dayMs = 86_400_000, slotMs = 900_000
/** Browser rows are kept this long. */
export const keptDays = 90
/** Opening the map this often in one day is shown as suspicious. */
export const heavyOpens = 50
/** Signals one network may send in a quarter of an hour, and all signals written in one day (the free plan writes 100,000 rows a day). */
export const limits = { network: 600, day: 30_000 }

/** The Korean calendar day of a moment, `back` days earlier. */
export const seoulDay = (now, back = 0) => new Date(now + 9 * 3_600_000 - back * dayMs).toISOString().slice(0, 10)

const tables = [
  pagesTable,
  `CREATE TABLE IF NOT EXISTS visit_days (day TEXT NOT NULL, browser TEXT NOT NULL, opens INTEGER NOT NULL, explore INTEGER NOT NULL,
     battle INTEGER NOT NULL, device TEXT NOT NULL, source TEXT NOT NULL, country TEXT NOT NULL, PRIMARY KEY (day, browser)) WITHOUT ROWID`,
  'CREATE TABLE IF NOT EXISTS visit_autos (day TEXT NOT NULL, kind TEXT NOT NULL, times INTEGER NOT NULL, PRIMARY KEY (day, kind)) WITHOUT ROWID',
  'CREATE TABLE IF NOT EXISTS visit_limits (slot INTEGER NOT NULL, action TEXT NOT NULL, PRIMARY KEY (slot, action)) WITHOUT ROWID',
  'CREATE TABLE IF NOT EXISTS visit_answers (days INTEGER PRIMARY KEY, until INTEGER NOT NULL, answer TEXT NOT NULL)',
]

export class Visits {
  /** @param {Sql} sql @param {() => number} [now] */
  constructor(sql, now = Date.now) {
    this.sql = sql
    this.now = now
    /** Signals of each network in this quarter of an hour, in memory only. */
    this.networks = new Map()
    this.slot = this.day = this.budgetDay = undefined
    this.written = 0
    this.limitedNow = new Set()
    for (const table of tables) sql.exec(table)
  }

  #turn() {
    const now = this.now(), slot = Math.floor(now / slotMs), day = seoulDay(now), budgetDay = Math.floor(now / dayMs)
    if (slot !== this.slot) { this.slot = slot; this.networks.clear(); this.limitedNow.clear() }
    // The plan's day starts at 00:00 UTC.
    if (budgetDay !== this.budgetDay) { this.budgetDay = budgetDay; this.written = 0 }
    if (day === this.day) return
    this.day = day
    this.sql.exec('DELETE FROM visit_pages WHERE day < ?', seoulDay(now, keptDays - 1))
    this.sql.exec('DELETE FROM visit_days WHERE day < ?', seoulDay(now, keptDays - 1))
    this.sql.exec('DELETE FROM visit_autos WHERE day < ?', seoulDay(now, keptDays - 1))
    this.sql.exec('DELETE FROM visit_limits WHERE slot < ?', slot - 7 * 96)
  }

  /** @param {Seen} seen @returns {'kept' | 'limited' | 'full'} */
  visit(seen) {
    this.#turn()
    const sent = (this.networks.get(seen.network) ?? 0) + 1
    if (sent > limits.network) { this.limited('visits'); return 'limited' }
    // Ten thousand networks in a quarter of an hour: the rest is held by the day's limit.
    if (sent > 1 || this.networks.size < 10_000) this.networks.set(seen.network, sent)
    if (this.written >= limits.day) { this.limited('visits'); return 'full' }
    this.written++
    if (seen.auto) {
      if (seen.step === 'open') this.sql.exec('INSERT INTO visit_autos VALUES (?, ?, 1) ON CONFLICT DO UPDATE SET times = times + 1', this.day, seen.auto)
      return 'kept'
    }
    if (seen.snapshot) {
      if (seen.snapshot.day === this.day) savePage(this.sql, seen)
      return 'kept'
    }
    const [open, explore, battle] = ['open', 'explore', 'battle'].map(step => Number(seen.step === step))
    this.sql.exec(`INSERT INTO visit_days VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT DO UPDATE SET opens = opens + excluded.opens, explore = explore + excluded.explore, battle = battle + excluded.battle`,
    this.day, seen.browser, open, explore, battle, seen.device, seen.source, seen.country)
    return 'kept'
  }

  /** A request limit was reached. Each action is written once in a quarter of an hour, however often it is reached. */
  limited(action) {
    this.#turn()
    if (this.limitedNow.has(action)) return
    this.limitedNow.add(action)
    this.sql.exec('INSERT OR IGNORE INTO visit_limits VALUES (?, ?)', this.slot, action)
  }

  /** Totals only, for the operator screen. */
  summary(days) {
    this.#turn()
    const now = this.now(), [kept] = this.sql.exec('SELECT until, answer FROM visit_answers WHERE days = ?', days).toArray()
    const cached = kept && kept.until > now && JSON.parse(kept.answer)
    const counts = cached?.usage && seoulDay(cached.at) === this.day ? cached : this.#count(days, now)
    const limited = this.sql.exec('SELECT action, count(*) AS slots FROM visit_limits WHERE slot > ? GROUP BY action ORDER BY slots DESC, action', this.slot - 96).toArray()
    return { ...counts, limited }
  }

  #count(days, now) {
    const today = seoulDay(now), first = seoulDay(now, days - 1)
    let read = 0
    const ask = (query, ...values) => {
      const cursor = this.sql.exec(query, ...values), rows = cursor.toArray()
      read += cursor.rowsRead
      return rows
    }
    const byDay = new Map(ask(`${visits}, daily AS (
      SELECT day, browser, sum(opens) AS opens, sum(explore) AS explore, sum(battle) AS battle
      FROM visits WHERE day >= ? GROUP BY day, browser)
      SELECT day, sum(opens) AS opens, count(*) AS browsers, sum(explore + battle > 0) AS players, sum(explore) AS explore,
        sum(battle) AS battle, sum(opens >= ${heavyOpens}) AS heavy FROM daily GROUP BY day`, first).map(row => [row.day, row]))
    const activity = activeUsage(ask, today)
    const usage = pageUsage(ask, first)
    const [{ browsers }] = ask(`${visits} SELECT count(DISTINCT browser) AS browsers FROM visits WHERE day >= ?`, first)
    const groups = ask(`${visits} SELECT device, source, country, family, sum(opens) AS opens FROM visits
      WHERE day >= ? GROUP BY device, source, country, family`, first)
    const totals = name => {
      const sums = new Map()
      for (const row of groups) sums.set(row[name], (sums.get(row[name]) ?? 0) + row.opens)
      return [...sums].map(([key, opens]) => ({ key, opens })).filter(row => row.opens > 0).sort((a, b) => b.opens - a.opens || (a.key < b.key ? -1 : 1))
    }
    const autos = ask('SELECT kind, sum(times) AS times FROM visit_autos WHERE day >= ? GROUP BY kind', first)
    const counts = {
      at: now, days: Array.from({ length: days }, (_, index) => {
        const day = seoulDay(now, days - 1 - index)
        return byDay.get(day) ?? { day, opens: 0, browsers: 0, players: 0, explore: 0, battle: 0, heavy: 0 }
      }),
      browsers, ...activity, usage, families: totals('family'), devices: totals('device'), sources: totals('source'), countries: totals('country'),
      autos: { driver: autos.find(row => row.kind === 'driver')?.times ?? 0, name: autos.find(row => row.kind === 'name')?.times ?? 0 },
    }
    // The free plan reads five million rows a day. An answer that read more is kept longer, so a day of asking stays under it.
    this.sql.exec('INSERT OR REPLACE INTO visit_answers VALUES (?, ?, ?)', days, now + 60_000 + read * 60, JSON.stringify(counts))
    return counts
  }
}
