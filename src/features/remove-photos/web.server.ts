import 'server-only'
import { db } from '@/shared/server/postgres'
import { removeEvidence, removePreview } from '@/shared/server/object-storage'

/** The photos this account took and can still open, or one of them. */
const own = `FROM evidence_files file JOIN quest_submissions submission USING (submission_id) JOIN quest_issues issue USING (issue_id)
  JOIN program_participations participant USING (participation_id)
  WHERE participant.account_id = $1 AND ($2::uuid IS NULL OR file.file_id = $2) AND file.inspection_state <> 'removed'`

export async function countOwnPhotos(accountId: string, fileId: string | null) {
  const { rows: [count] } = await db().query<{ photos: number; inReview: number }>(
    `SELECT count(*)::integer AS photos, count(*) FILTER (WHERE submission.status = 'pending')::integer AS "inReview" ${own}`, [accountId, fileId])
  return count
}

/** Returns what is left, which is a photo whose file check is still running. */
export async function removeOwnPhotos(accountId: string, fileId: string | null) {
  const { rows } = await db().query<{ id: string }>('SELECT file.file_id AS id ' + own, [accountId, fileId])
  const client = await db().connect()
  try {
    while (rows.length) {
      await client.query('BEGIN')
      const { rows: files } = await client.query<{ object_key: string; preview_version: string | null }>(
        'SELECT * FROM remove_own_photos($1, $2)', [accountId, rows.splice(0, 20).map(row => row.id)])
      await Promise.all(files.map(file => Promise.all([removeEvidence(file.object_key),
        file.preview_version && removePreview(file.object_key, file.preview_version)])))
      await client.query('COMMIT')
    }
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
  return countOwnPhotos(accountId, fileId)
}
