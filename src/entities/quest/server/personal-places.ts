// 정본: [개인 코스](../../../../USER-LLM-CANON.md#개인-코스) · [서비스 화면](../../../../design/UI-CANON.md#서비스-화면)
import 'server-only'
import { db } from '@/shared/server/postgres'

/** A personal course of this account with its places, read only. Undefined for any other course. The web role reads a slot's run and
 * definition only (db/runtime-grants.sql), so the places come in a fixed order by definition, as the MCP course read lists them. */
export async function ownPersonalCourse(accountId: string, runId: string) {
  const { rows } = await db().query<{ name: string; client: string; createdAt: string; place: string; kind: string; latitude: number; longitude: number }>(
    `SELECT program.name, personal.origin_client AS client, personal.created_at AS "createdAt",
       place.name AS place, place.kind, entry.latitude, entry.longitude
     FROM personal_courses personal
     JOIN programs program USING (program_id)
     JOIN course_slots slot ON slot.run_id = personal.run_id
     JOIN quest_definitions definition ON definition.definition_id = slot.definition_id
     JOIN place_versions place ON place.place_version_id = definition.place_version_id
     JOIN place_entrance_versions entry ON entry.place_version_id = definition.place_version_id AND entry.entrance_id = definition.entrance_id
     WHERE personal.run_id = $1 AND personal.account_id = $2
     ORDER BY definition.definition_id`, [runId, accountId])
  const [first] = rows
  return first && { name: first.name, client: first.client, createdAt: first.createdAt,
    places: rows.map(({ place, kind, latitude, longitude }) => ({ name: place, kind, latitude: Number(latitude), longitude: Number(longitude) })) }
}
