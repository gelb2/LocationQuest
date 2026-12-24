// 정본: [변경·접속 기록](../../../OPERATOR-SECURITY-CANON.md#변경접속-기록)
import 'server-only'
import { findAccount } from '@/entities/account/web.server'
import { HttpError } from '@/shared/http/response'
import { db } from '@/shared/server/postgres'

export const auditKinds = {
  all: '전체', account: '운영자 계정', role: '권한', enrollment: '인증 앱(12월 6일 전)', place: '장소 발급', course: '코스 발급', publish: '코스 게시', archive: '초안 폐기',
  photo: '사진 판정', report: '장소 제보·수정 검수', candidate: '장소 후보 판정', feature: '장소 특징 현장 확인', member: '회원 이용 정지', access: '화면 열기', failure: '로그인 실패', sitegate: '접근 암호',
  copy: '아르고스 문구', building: '건물',
} as const
export type AuditKind = keyof typeof auditKinds

export interface AuditFilter { kind: AuditKind; who: string; target: string; from: string; until: string; before: string }

export interface AuditRow {
  occurredAt: string
  cursor: string
  kind: Exclude<AuditKind, 'all'>
  actorId: string | null
  actorName: string | null
  subject: string
  targetId: string | null
  detail: string | null
  flag: boolean | null
  reason: string | null
  network: string | null
}

const day = /^\d{4}-\d{2}-\d{2}$/u
const pageSize = 50

/** A day of the calendar: `2026-02-30` has the right shape and is refused. */
const realDay = (value: string) => day.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value)

function seoulDay(value: string, after = 0) {
  const time = new Date(`${value}T00:00:00+09:00`).getTime()
  if (Number.isNaN(time)) throw new HttpError(400, 'INVALID_AUDIT_FILTER')
  return new Date(time + after).toISOString()
}

/** Reads kind, who, target, from and until (Korean days, both included) and the page cursor from a query string. */
export function readAuditFilter(get: (name: string) => string | null | undefined): AuditFilter {
  const value = (name: string) => (get(name) ?? '').trim()
  const filter = { kind: (value('kind') || 'all') as AuditKind, who: value('who'), target: value('target'), from: value('from'),
    until: value('until'), before: value('before') }
  if (!Object.hasOwn(auditKinds, filter.kind) || filter.who.length > 36 || filter.target.length > 80 ||
      (filter.from && !realDay(filter.from)) || (filter.until && !realDay(filter.until)) || filter.before.length > 120 ||
      (filter.before && !/^[^|]+\|[a-z]+:[0-9a-f:-]+$/u.test(filter.before))) throw new HttpError(400, 'INVALID_AUDIT_FILTER')
  return filter
}

/** An operator's username first, then a participant's nickname or an account ID. */
async function operatorOrAccount(value: string) {
  const { rows: [row] } = await db().query<{ id: string }>('SELECT account_id AS id FROM operator_accounts WHERE username = lower(btrim($1))', [value])
  return row?.id ?? await findAccount(value)
}

/** Fifty rows, newest first, and the cursor of the next page. An unknown account gives no rows rather than everyone's. */
export async function readAudit(actorId: string, filter: AuditFilter) {
  const who = filter.who ? await operatorOrAccount(filter.who) : null
  if (who === undefined) return { rows: [] as AuditRow[], next: null, unknownWho: true }
  const [beforeAt, beforeKey] = filter.before ? filter.before.split('|') : [null, null]
  if (beforeAt && Number.isNaN(Date.parse(beforeAt))) throw new HttpError(400, 'INVALID_AUDIT_FILTER')
  const { rows } = await db().query<AuditRow>(
    `SELECT occurred_at AS "occurredAt", occurred_at::text || '|' || row_key AS cursor, kind, actor_id AS "actorId",
       actor_name AS "actorName", subject, target_id AS "targetId", detail, flag, reason, network
     FROM list_operator_audit($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [actorId, filter.kind, who, filter.target || null, filter.from ? seoulDay(filter.from) : null,
      filter.until ? seoulDay(filter.until, 86_400_000) : null, beforeAt, beforeKey, pageSize + 1],
  )
  return { rows: rows.slice(0, pageSize), next: rows.length > pageSize ? rows[pageSize - 1].cursor : null, unknownWho: false }
}
