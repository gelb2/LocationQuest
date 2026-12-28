// 정본: [방문 통계](../../../../OPERATOR-SECURITY-CANON.md#방문-통계)
// Keep pre-upgrade rows intact. Group across both formats before counting a browser.
export const pagesTable = `CREATE TABLE IF NOT EXISTS visit_pages (
  day TEXT NOT NULL, browser TEXT NOT NULL, page TEXT NOT NULL,
  device TEXT NOT NULL, source TEXT NOT NULL, country TEXT NOT NULL, family TEXT NOT NULL,
  explore INTEGER NOT NULL, battle INTEGER NOT NULL, view2d INTEGER NOT NULL, view3d INTEGER NOT NULL, armory INTEGER NOT NULL,
  seconds INTEGER NOT NULL, frames INTEGER NOT NULL, ms INTEGER NOT NULL, slow INTEGER NOT NULL,
  PRIMARY KEY (day, browser, page)) WITHOUT ROWID`

export function savePage(sql, seen) {
  const { browser, device, source, country, snapshot: s } = seen
  // A delayed open cannot undo entry. Take all frame counters from the same sample.
  sql.exec(`INSERT INTO visit_pages VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT DO UPDATE SET explore = max(explore, excluded.explore), battle = max(battle, excluded.battle),
      view2d = max(view2d, excluded.view2d), view3d = max(view3d, excluded.view3d), armory = max(armory, excluded.armory), seconds = max(seconds, excluded.seconds),
      ms = CASE WHEN excluded.frames > frames THEN excluded.ms ELSE ms END,
      slow = CASE WHEN excluded.frames > frames THEN excluded.slow ELSE slow END,
      frames = max(frames, excluded.frames)`, s.day, browser, s.page, device, source, country, s.family,
  s.explore, s.battle, s.view2d, s.view3d, s.armory, s.seconds, s.frames, s.ms, s.slow)
}

export const visits = `WITH visits AS (
  SELECT day, browser, opens, explore, battle, device, source, country, 'unknown' AS family FROM visit_days
  UNION ALL SELECT day, browser, 1, explore, battle, device, source, country, family FROM visit_pages
)`

/** One row per active browser. Eligibility ends yesterday, even when the operator selects seven days. */
export function activeUsage(ask, today) {
  const offsets = [1, 7, 30]
  const windows = { day: 0, week: 6, month: 29 }
  const modes = ['active', 'explore', 'battle']
  const sums = modes.flatMap(mode => Object.entries(windows).map(([key, back]) =>
    `count(*) FILTER (WHERE ${mode} <= ${back}) AS ${mode}_${key}`))
  for (const n of offsets) {
    const eligible = `age BETWEEN ${n + 1} AND ${n + 30}`
    sums.push(`count(*) FILTER (WHERE ${eligible}) AS eligible${n}`,
      `count(*) FILTER (WHERE ${eligible} AND d${n}) AS returned${n}`)
  }
  const [row] = ask(`${visits}, days AS (
      SELECT browser, julianday(?) - julianday(day) AS ago, explore, battle
      FROM visits WHERE explore + battle > 0
    ), history AS (
      SELECT *, max(ago) OVER (PARTITION BY browser) AS age FROM days
    ), people AS (
      SELECT browser, max(age) AS age, min(ago) AS active, min(ago) FILTER (WHERE explore > 0) AS explore,
        min(ago) FILTER (WHERE battle > 0) AS battle, ${offsets.map(n => `max(age - ago = ${n}) AS d${n}`).join(', ')}
      FROM history GROUP BY browser
    ) SELECT ${sums.join(', ')} FROM people`, today)
  const counts = mode => Object.fromEntries(Object.keys(windows).map(key => [key, row[mode + '_' + key]]))
  return {
    active: counts('active'), modes: { explore: counts('explore'), battle: counts('battle') },
    returns: offsets.map(day => ({ day, eligible: row['eligible' + day], returned: row['returned' + day] })),
  }
}

/** Legacy rows cannot tell whether two mode entries were in the same visit. */
export function pageUsage(ask, first) {
  const days = ask(`SELECT day, count(*) AS opens, sum(explore OR battle) AS entries, sum(seconds) AS seconds,
    sum(view2d) AS view2d, sum(view3d) AS view3d, sum(armory) AS armory FROM visit_pages WHERE day >= ? GROUP BY day ORDER BY day DESC`, first)
  const buttons = ['view2d', 'view3d', 'armory']
  const [totals] = ask(`SELECT ${buttons.map(key => `count(*) FILTER (WHERE ${key} > 0) AS ${key}_entries,
    count(DISTINCT browser) FILTER (WHERE ${key} > 0) AS ${key}_browsers`).join(', ')}
    FROM visit_pages WHERE day >= ?`, first)
  const actions = buttons.map(key => ({
    key, times: days.reduce((sum, day) => sum + day[key], 0),
    entries: totals[key + '_entries'], browsers: totals[key + '_browsers'],
  }))
  const performance = ask(`SELECT device, sum(frames) AS frames, sum(ms) AS ms, sum(slow) AS slow
    FROM visit_pages WHERE day >= ? AND frames > 0 GROUP BY device ORDER BY device`, first)
  return { days, actions, performance }
}
