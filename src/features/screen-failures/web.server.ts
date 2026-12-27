// 정본: [LocationQuest PRD LQ-06](../../../PRD.md#첫-시험-범위) · 안내: [현장 시험의 화면 오류](../../../FIELD-CHECK-GUIDE.md#현장-시험)
import 'server-only'
import { setTimeout as sleep } from 'node:timers/promises'
import { browserName } from '@/shared/browser-name'
import { failureKinds, failureScreens, type FailureKind } from '@/shared/failures'
import { HttpError } from '@/shared/http/response'
import { db } from '@/shared/server/postgres'

let waiting = new Map<string, number>()
let last: Promise<void> = Promise.resolve()
let next: typeof last | undefined

async function save() {
  await sleep(2000)
  next = undefined
  const rows = [...waiting].map(([row, times]) => ({ ...JSON.parse(row), times }))
  waiting = new Map()
  await db().query('SELECT count_failures($1)', [JSON.stringify(rows)])
}

/** Each server writes once in two seconds at most, however many phones fail together. */
export function recordFailures(agent: string, failures: unknown) {
  if (!Array.isArray(failures) || !failures.length || failures.length > 20) throw new HttpError(400, 'INVALID_BODY')
  const { name: browser } = browserName(agent)
  const rows = failures.map(failure => {
    // The map is a static page without the build time. It belongs to this build.
    const [kind, screen, version = process.env.LQ_BUILD!] = String(failure).split(' ')
    if (!Object.hasOwn(failureKinds, kind) || !Object.hasOwn(failureScreens, screen) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/u.test(version)) throw new HttpError(400, 'INVALID_BODY')
    // Only this build is named. Any other is one line, so made-up builds cannot fill the day's 500 lines.
    return JSON.stringify({ kind, screen, browser, version: version === process.env.LQ_BUILD ? version : 'other' })
  })
  for (const row of rows) if (waiting.has(row) || waiting.size < 200) waiting.set(row, (waiting.get(row) ?? 0) + 1)
  return next ??= last = last.catch(() => undefined).then(save)
}

export type ScreenFailure = { kind: FailureKind; screen: keyof typeof failureScreens; browser: string; version: string; times: number; lastAt: Date }

export async function screenFailures() {
  const [{ rows: totals }, { rows: recent }] = await Promise.all([
    db().query<{ kind: FailureKind; today: number; week: number; month: number }>(
      `SELECT kind, coalesce(sum(times) FILTER (WHERE day = today), 0)::integer AS today,
         coalesce(sum(times) FILTER (WHERE day > today - 7), 0)::integer AS week, sum(times)::integer AS month
       FROM screen_failures, (SELECT (statement_timestamp() AT TIME ZONE 'Asia/Seoul')::date AS today) clock
       GROUP BY kind ORDER BY month DESC, kind`),
    db().query<ScreenFailure>('SELECT kind, screen, browser, version, times, last_at AS "lastAt" FROM screen_failures ORDER BY last_at DESC, kind LIMIT 50'),
  ])
  return { totals, recent }
}
