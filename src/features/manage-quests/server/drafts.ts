import 'server-only'
import type { PoolClient } from 'pg'
import { listPrograms } from '@/entities/program/web.server'
import { HttpError } from '@/shared/http/response'
import { db } from '@/shared/server/postgres'
import type { AssistSave, DraftRevision, EditorialPlace, QuestDraft } from '../contract'
import { withEditorialTransaction } from './access'
import { archiveInput, createInput, editInput, readInput } from './input'

const fields = `draft_id AS id, program_id AS "programId", title, area_code AS "areaCode", missions, state,
  revision, published_run_id AS "publishedRunId", origin, origin_client AS "originClient"`

export async function readDraft(id: string, locked?: PoolClient) {
  const { rows: [draft] } = await (locked ?? db()).query<QuestDraft>(
    `SELECT ${fields} FROM quest_course_drafts WHERE draft_id = $1${locked ? ' FOR UPDATE' : ''}`, [id],
  )
  if (!draft) throw new HttpError(404, 'NOT_FOUND')
  return draft
}

export async function createDraft(actor: string, input: unknown) {
  const values = readInput(createInput, input)
  return withEditorialTransaction(actor, ['quest_editor'], async client => {
    const { rows: [saved] } = await client.query<QuestDraft>(
      `INSERT INTO quest_course_drafts (draft_id, program_id, title, area_code, missions, created_by, updated_by, origin)
       SELECT $1, program_id, $3, $4, '[]'::jsonb, $5, $5, 'manual' FROM programs WHERE program_id = $2
       ON CONFLICT (draft_id) DO NOTHING RETURNING ${fields}`, [values.id, values.programId, values.title, values.areaCode, actor],
    )
    if (saved) return { draft: saved, status: 201 }
    const { rows: [same] } = await client.query<QuestDraft>(`SELECT ${fields} FROM quest_course_drafts
      WHERE draft_id = $1 AND program_id = $2 AND title = $3 AND area_code = $4 AND created_by = $5
        AND state = 'draft' AND revision = 1`, [values.id, values.programId, values.title, values.areaCode, actor])
    if (same) return { draft: same, status: 200 }
    throw new HttpError(409, 'DRAFT_CREATE_CONFLICT')
  })
}

export async function editDraft(actor: string, id: string, input: unknown) {
  const values = readInput(editInput, input)
  return withEditorialTransaction(actor, ['quest_editor'], async client => {
    const old = await readDraft(id, client)
    if (old.state !== 'draft' || old.revision !== values.revision) throw new HttpError(409, 'DRAFT_CHANGED')
    const { rows: [draft] } = await client.query<QuestDraft>(
      `UPDATE quest_course_drafts SET title = $2, missions = $3, revision = revision + 1,
       updated_by = $4, updated_at = clock_timestamp() WHERE draft_id = $1 RETURNING ${fields}`,
      [id, values.title, JSON.stringify(values.missions), actor],
    )
    return draft
  })
}

export async function archiveDraft(actor: string, id: string, input: unknown) {
  const { revision } = readInput(archiveInput, input)
  return withEditorialTransaction(actor, ['quest_editor'], async client => {
    const old = await readDraft(id, client)
    if (old.state !== 'draft' || old.revision !== revision) throw new HttpError(409, 'DRAFT_CHANGED')
    await client.query(`UPDATE quest_course_drafts SET state = 'archived', revision = revision + 1,
      updated_by = $2, updated_at = clock_timestamp() WHERE draft_id = $1`, [id, actor])
    return { outcome: 'archived' }
  })
}

const coursePage = 50

/**
 * Drafts being edited (the 50 changed last, with how many there are) and published courses newest edition first, fifty after the
 * course `after`, with the total, so an older course can still be found and stopped. OPERATOR-SECURITY-CANON.md#운영-목록
 */
export async function listQuestWork(after?: string) {
  const [drafts, courses, programs, areas] = await Promise.all([
    db().query<Pick<QuestDraft, 'id' | 'title' | 'areaCode' | 'state' | 'revision' | 'origin' | 'originClient'> & { total: number }>(
      `SELECT draft_id AS id, title, area_code AS "areaCode", state, revision, origin, origin_client AS "originClient",
        count(*) OVER ()::integer AS total FROM quest_course_drafts WHERE state = 'draft' ORDER BY updated_at DESC, draft_id DESC LIMIT 50`),
    db().query<{ total: number; before: number; rows: { id: string; version: number; title: string | null; paused: boolean;
      distributionVersion: number }[] }>(
      `WITH listed AS (
         SELECT course.run_id AS id, course.course_version AS version, draft.title, course.paused_at IS NOT NULL AS paused,
           course.distribution_version AS "distributionVersion" FROM course_runs course
         LEFT JOIN quest_course_drafts draft ON draft.published_run_id = course.run_id),
       mark AS (SELECT version, id FROM listed WHERE id = $1::uuid)
       SELECT (SELECT count(*)::integer FROM listed) AS total,
         (SELECT count(*)::integer FROM listed, mark WHERE listed.version > mark.version OR (listed.version = mark.version AND listed.id <= mark.id)) AS before,
         coalesce((SELECT json_agg(page ORDER BY page.version DESC, page.id) FROM (
           SELECT listed.* FROM listed WHERE $1::uuid IS NULL OR listed.version < (SELECT version FROM mark)
             OR (listed.version = (SELECT version FROM mark) AND listed.id > (SELECT id FROM mark))
           ORDER BY listed.version DESC, listed.id LIMIT $2) page), '[]') AS rows`, [after ?? null, coursePage + 1]),
    listPrograms(),
    db().query<{ code: string }>(`SELECT DISTINCT version.area_code AS code FROM places place JOIN place_versions version
      ON version.place_version_id = place.current_public_version_id WHERE place.status = 'active' ORDER BY code LIMIT 100`),
  ])
  const found = courses.rows[0], rows = found.rows.slice(0, coursePage)
  const saves = await assistSaves(drafts.rows.filter(draft => draft.origin === 'assist-mcp').map(draft => draft.id))
  return {
    drafts: drafts.rows.map(draft => ({ ...draft, assist: saves.get(draft.id) ?? null })), draftTotal: drafts.rows[0]?.total ?? 0, programs, areas: areas.rows,
    courses: rows, courseTotal: found.total, courseBefore: found.before,
    nextCourse: found.rows.length > coursePage ? rows[rows.length - 1].id : undefined,
  }
}

export async function placeOptions(areaCode: string) {
  const { rows } = await db().query<EditorialPlace>(
    `SELECT place.place_id AS id, v.place_version_id AS "versionId", v.name,
       ARRAY(SELECT jsonb_build_object('id', entrance_id, 'label', label) FROM place_entrance_versions
         WHERE place_version_id = v.place_version_id AND verified_at <= statement_timestamp() ORDER BY label, entrance_id LIMIT 30) AS entrances,
       ARRAY(SELECT jsonb_build_object('id', item_id, 'observationId', observation_id,
         'name', coalesce(o.item_name, i.name), 'unit', o.unit, 'priceKrw', o.value_krw)
         FROM place_observations o JOIN place_items i USING (place_id, item_id)
         WHERE o.place_version_id = v.place_version_id AND i.active AND o.observed_at <= statement_timestamp()
           AND o.valid_until > statement_timestamp() ORDER BY o.observed_at DESC, observation_id LIMIT 30) AS items,
       ARRAY(SELECT jsonb_build_object('id', feature_id, 'kind', kind, 'value', value, 'status', status) FROM place_features
         WHERE place_id = place.place_id ORDER BY kind, value, feature_id LIMIT 30) AS features
     FROM places place JOIN place_versions v ON v.place_version_id = place.current_public_version_id
     WHERE place.status = 'active' AND v.area_code = $1 ORDER BY v.name, place.place_id LIMIT 500`, [areaCode],
  )
  return rows
}

/**
 * The operator MCP saves of these drafts: the first recorded save of each with its connection, the editor who approved it, and whether
 * the connection has ended. The save and its record are written in one transaction, so a draft saved through MCP has one.
 */
export async function assistSaves(ids: string[]) {
  if (!ids.length) return new Map<string, AssistSave>()
  const { rows } = await db().query<AssistSave & { draftId: string }>(
    `SELECT DISTINCT ON (e.draft_id) e.draft_id AS "draftId", g.grant_id AS "grantId",
       coalesce(n.nickname, g.account_id::text) AS editor, g.created_at AS "approvedAt", e.created_at AS "savedAt",
       g.expires_at AS "endsAt", coalesce(g.expires_at <= clock_timestamp(), false) AS ended, g.revoked_at AS "revokedAt"
     FROM mcp_tool_events e JOIN mcp_grants g ON g.grant_id = e.grant_id LEFT JOIN account_credentials n ON n.account_id = g.account_id
     WHERE e.draft_id = ANY ($1::uuid[]) AND e.resource = 'operator' AND e.tool = 'save_draft' AND e.outcome = 'ok'
     ORDER BY e.draft_id, e.created_at, e.event_id`, [ids])
  return new Map(rows.map(({ draftId, ...save }) => [draftId, save]))
}

/** Every saved revision of a draft, newest first, kept by the database in the same transaction as the save. */
export async function draftRevisions(id: string) {
  const { rows } = await db().query<DraftRevision>(
    `SELECT revision, state, title, jsonb_array_length(missions)::integer AS missions, updated_by AS "actorId",
       (SELECT nickname FROM account_credentials WHERE account_id = updated_by) AS "actorName", updated_at AS "updatedAt"
     FROM quest_course_draft_revisions WHERE draft_id = $1 ORDER BY revision DESC LIMIT 100`, [id])
  return rows
}
