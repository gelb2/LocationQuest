// 정본: [저장 데이터와 상태 전이](../../../TIMED-QUEST-EVIDENCE-CANON.md#3-저장-데이터와-상태-전이)
import 'server-only'
import sharp from 'sharp'
import { db } from '@/shared/server/postgres'
import { readPreview } from '@/shared/server/object-storage'
import { HttpError } from '@/shared/http/response'

/** `small` is for lists, where a photo is about 110 CSS pixels wide. */
export async function ownedPreview(accountId: string, fileId: string, operatorVerified: boolean, small: boolean) {
  const { rows: [row] } = await db().query<{ object_key: string; preview_version: string }>(
    `SELECT file.object_key, file.preview_version
     FROM evidence_files file JOIN quest_submissions submission USING (submission_id)
     JOIN quest_issues issue USING (issue_id)
     JOIN program_participations participant USING (participation_id)
     WHERE file.file_id = $1 AND file.inspection_state = 'ready' AND
       (participant.account_id = $2 OR ($3 AND EXISTS (
         SELECT 1 FROM account_roles WHERE account_id = $2 AND role = 'quest_reviewer'
       )))`,
    [fileId, accountId, operatorVerified],
  )
  if (!row) throw new HttpError(404, 'NOT_FOUND')
  const preview = await readPreview(row.object_key, row.preview_version)
  return small ? await sharp(preview).resize({ width: 360, withoutEnlargement: true }).webp({ quality: 72 }).toBuffer() : preview
}
