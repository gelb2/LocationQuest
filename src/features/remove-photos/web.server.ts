// 정본: [저장 항목과 지우는 방법](../../../PRIVACY-CANON.md#저장-항목)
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

type File = { object_key: string; preview_version: string | null }

async function removeFiles(file: File) {
  await removeEvidence(file.object_key)
  if (file.preview_version) await removePreview(file.object_key, file.preview_version)
}

/** Returns what is left, which is a photo whose file check is still running. */
export async function removeOwnPhotos(accountId: string, fileId: string | null) {
  const { rows } = await db().query<{ id: string; key: string }>('SELECT file.file_id AS id, file.object_key AS key ' + own, [accountId, fileId])
  const client = await db().connect()
  const record = (photos: typeof rows) => client.query<File>('SELECT * FROM remove_own_photos($1, $2)', [accountId, photos.map(photo => photo.id)])
  try {
    while (rows.length) {
      const photos = rows.splice(0, 20)
      await client.query('BEGIN')
      const { rows: files } = await record(photos)
      const results = await Promise.allSettled(files.map(removeFiles))
      const failed = results.find(result => result.status === 'rejected')
      if (failed) {
        // Photos that could not be removed stay as they were.
        const removed = files.filter((_, index) => results[index].status === 'fulfilled').map(file => file.object_key)
        await client.query('ROLLBACK AND CHAIN')
        await record(photos.filter(photo => removed.includes(photo.key)))
      }
      await client.query('COMMIT')
      if (failed) throw failed.reason
    }
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
  return countOwnPhotos(accountId, fileId)
}
