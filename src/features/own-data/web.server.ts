// 정본: [저장 항목](../../../PRIVACY-CANON.md#저장-항목)
import 'server-only'
import { db } from '@/shared/server/postgres'

export type OwnData = {
  createdAt: Date; nickname: string | null; sns: number; agreed: boolean | null; answeredAt: Date | null
  missions: number; photos: number; reports: number; checks: { at: string; place: string; meters: number | null }[]
}

/** Everything stored about one participant that the record page does not already show. */
export async function ownData(accountId: string) {
  const { rows: [row] } = await db().query<OwnData>(
    `WITH own AS (
       SELECT issue.issue_id, place.name FROM program_participations participant JOIN quest_issues issue USING (participation_id)
       JOIN quest_definitions definition USING (definition_id) JOIN place_versions place USING (place_version_id)
       WHERE participant.account_id = $1
     )
     SELECT account.created_at AS "createdAt", credential.nickname, cardinality(account.sns_ids) AS sns,
       account.location_agreed AS agreed, account.location_answered_at AS "answeredAt",
       (SELECT count(*)::integer FROM own) AS missions,
       (SELECT count(*)::integer FROM own JOIN quest_submissions USING (issue_id) JOIN evidence_files USING (submission_id)
        WHERE inspection_state <> 'removed') AS photos,
       (SELECT count(*)::integer FROM place_submissions WHERE submitted_by = $1) AS reports,
       (SELECT coalesce(jsonb_agg(jsonb_build_object('at', located_at, 'place', name, 'meters', round(distance_m)) ORDER BY located_at DESC), '[]')
        FROM own JOIN capture_sessions USING (issue_id) WHERE located_at IS NOT NULL) AS checks
     FROM accounts account LEFT JOIN account_credentials credential USING (account_id) WHERE account.account_id = $1`, [accountId])
  return row
}

export const ownPhotoPageSize = 12

type OwnPhoto = { id: string; place: string; acceptedAt: Date; canPreview: boolean }

/** Lists stored submissions for this participant, including photos that are still being checked. */
export async function ownPhotos(accountId: string, page: number) {
  const { rows } = await db().query<OwnPhoto>(
    `SELECT file.file_id AS id, place.name AS place, submission.accepted_at AS "acceptedAt",
       file.inspection_state = 'ready' AS "canPreview"
     FROM program_participations participant JOIN quest_issues issue USING (participation_id)
     JOIN quest_definitions definition USING (definition_id) JOIN place_versions place USING (place_version_id)
     JOIN quest_submissions submission USING (issue_id) JOIN evidence_files file USING (submission_id)
     WHERE participant.account_id = $1 AND file.inspection_state <> 'removed'
     ORDER BY submission.accepted_at DESC, file.file_id DESC
     LIMIT $2 OFFSET $3`, [accountId, ownPhotoPageSize, page * ownPhotoPageSize])
  return rows
}

export async function answerLocation(accountId: string, agreed: boolean) {
  await db().query('SELECT answer_location($1, $2)', [accountId, agreed])
}

/** `photos_left` means the caller has to remove the photos before the account can close. */
export async function closeAccount(accountId: string) {
  const { rows: [row] } = await db().query<{ outcome: 'closed' | 'photos_left' | 'operator' | 'not_found' }>('SELECT close_account($1) AS outcome', [accountId])
  return row.outcome
}
