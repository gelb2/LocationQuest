// 정본: [운영 MCP](../../../../../USER-LLM-CANON.md#운영-mcp)
import 'server-only'
import type { PoolClient } from 'pg'
import { db } from '@/shared/server/postgres'
import type { DraftMission } from '../../mission-spec'
import { missionSeconds, walk, walkGridReady } from '../../walk'
import { checkMissionSpec, DraftBlocked } from './mission-spec'

// A course draft an editor's AI app plans through the operator MCP. The app sends only IDs and the order: the server reads the
// place's current public version, the template's version in use and the entrance's position, measures each mission's time limit as
// course registration does (the walk from the place before plus five minutes, the first place counted as 500 m, ten minutes at
// least) and runs the CMS's own validator. Saving does all of that again inside the save's transaction: a preview's digest is not
// trusted, and the role is checked there too.

export interface DraftStop {
  placeId: string; entranceId: string; kind: DraftMission['kind']; itemId?: string; observationId?: string; templateId?: string; featureId?: string
}
export interface DraftPlan { draftId: string; programId: string; areaCode: string; title: string; stops: DraftStop[] }
export type DraftRefusalCode = 'UNKNOWN_PROGRAM' | 'UNKNOWN_PLACE' | 'UNKNOWN_ENTRANCE' | 'UNKNOWN_TEMPLATE' | 'RULE_FAILED' | 'DRAFT_EXISTS'
  | 'QUEST_OPERATOR_REQUIRED'

export class DraftRefusal extends Error {
  constructor(readonly code: DraftRefusalCode, readonly details: Record<string, unknown> = {}) {
    super(code)
  }
}

type Entrance = { placeId: string; versionId: string; entranceId: string | null; latitude: number | null; longitude: number | null }

/**
 * The plan as missions the validator reads, or a refusal naming the IDs that are not there. A paused or closed place is there: the
 * validator gives its reason. Reads only.
 */
async function missionsOf(client: Pick<PoolClient, 'query'>, plan: DraftPlan): Promise<{ missions: DraftMission[]; meters: number }> {
  const { rows: [program] } = await client.query('SELECT 1 FROM programs WHERE program_id = $1', [plan.programId])
  if (!program) throw new DraftRefusal('UNKNOWN_PROGRAM', { rejected: { programId: plan.programId } })
  const { rows } = await client.query<Entrance>(
    `SELECT chosen.place_id AS "placeId", place.current_public_version_id AS "versionId", entrance.entrance_id AS "entranceId",
       entrance.latitude, entrance.longitude
     FROM unnest($1::uuid[], $2::uuid[]) AS chosen (place_id, entrance_id)
     JOIN places place ON place.place_id = chosen.place_id AND place.current_public_version_id IS NOT NULL
     LEFT JOIN place_entrance_versions entrance ON entrance.place_version_id = place.current_public_version_id
       AND entrance.entrance_id = chosen.entrance_id AND entrance.verified_at <= statement_timestamp()`,
    [plan.stops.map(stop => stop.placeId), plan.stops.map(stop => stop.entranceId)])
  const found = new Map(rows.map(row => [row.placeId + ':' + (row.entranceId ?? ''), row]))
  const places = new Set(rows.map(row => row.placeId))
  const unknownPlaces = [...new Set(plan.stops.filter(stop => !places.has(stop.placeId)).map(stop => stop.placeId))]
  if (unknownPlaces.length) throw new DraftRefusal('UNKNOWN_PLACE', { rejected: { placeIds: unknownPlaces } })
  const unknownEntrances = [...new Set(plan.stops.filter(stop => !found.has(stop.placeId + ':' + stop.entranceId)).map(stop => stop.entranceId))]
  if (unknownEntrances.length) throw new DraftRefusal('UNKNOWN_ENTRANCE', { rejected: { entranceIds: unknownEntrances } })
  const templates = [...new Set(plan.stops.flatMap(stop => stop.kind === 'feature' && stop.templateId ? [stop.templateId] : []))]
  // A template is used at its newest version, and only while that version is in use.
  const { rows: versions } = await client.query<{ id: string; version: number }>(
    `SELECT id, version FROM (SELECT DISTINCT ON (template_id) template_id AS id, version, active FROM action_templates
       WHERE template_id = ANY ($1::text[]) ORDER BY template_id, version DESC) newest WHERE active`, [templates])
  const inUse = new Map(versions.map(row => [row.id, row.version]))
  const unknownTemplates = templates.filter(id => !inUse.has(id))
  if (unknownTemplates.length) throw new DraftRefusal('UNKNOWN_TEMPLATE', { rejected: { templateIds: unknownTemplates } })
  const points = plan.stops.map(stop => {
    const entrance = found.get(stop.placeId + ':' + stop.entranceId)!
    return { latitude: entrance.latitude!, longitude: entrance.longitude!, versionId: entrance.versionId }
  })
  await walkGridReady()
  const seconds = missionSeconds(points)
  const meters = points.reduce((sum, point, index) => sum + (index ? Math.round(walk(points[index - 1], point).meters / 10) * 10 : 0), 0)
  const missions = plan.stops.map((stop, index): DraftMission => ({
    kind: stop.kind, placeId: stop.placeId, placeVersionId: points[index].versionId, entranceId: stop.entranceId, durationSeconds: seconds[index],
    ...(stop.kind === 'product-price' && { itemId: stop.itemId, observationId: stop.observationId }),
    ...(stop.kind === 'feature' && { templateId: stop.templateId, templateVersion: inUse.get(stop.templateId!), featureId: stop.featureId }),
  }))
  return { missions, meters }
}

async function editorial<T>(accountId: string, roles: string[], action: (client: PoolClient) => Promise<T>, keep: boolean) {
  const client = await db().connect()
  try {
    await client.query('BEGIN')
    const { rows: [locked] } = await client.query<{ allowed: boolean }>('SELECT lock_quest_operator($1, $2) AS allowed', [accountId, roles])
    if (!locked.allowed) throw new DraftRefusal('QUEST_OPERATOR_REQUIRED')
    const result = await action(client)
    await client.query(keep ? 'COMMIT' : 'ROLLBACK')
    return result
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}

async function checked(client: PoolClient, plan: DraftPlan) {
  const { missions, meters } = await missionsOf(client, plan)
  try {
    const { preview } = await checkMissionSpec(client, { id: plan.draftId, programId: plan.programId, areaCode: plan.areaCode, revision: 1, missions })
    // The course composer's estimate: 63 m a minute and 2 minutes a place, in fives.
    const minutes = Math.max(5, Math.ceil((meters / 63 + 2 * missions.length) / 5) * 5)
    return { missions, preview, meters, minutes }
  } catch (error) {
    if (error instanceof DraftBlocked) throw new DraftRefusal('RULE_FAILED', { blockers: error.blockers })
    throw error
  }
}

/** What the draft would be, written nowhere: the CMS's preview and digest, the walk and the course estimate. */
export async function previewMcpDraft(accountId: string, plan: DraftPlan) {
  return editorial(accountId, ['quest_editor', 'quest_publisher'], client => checked(client, plan), false)
}

/**
 * Saves the draft as `assist-mcp` with the client's name, after the whole check again. The same draft ID with the same content from
 * the same editor is the draft saved before; anything else under that ID is refused. `audit` writes the call's record in the same
 * transaction, so a saved draft always has one.
 */
export async function saveMcpDraft(accountId: string, clientName: string, plan: DraftPlan, audit: (client: PoolClient) => Promise<void>) {
  return editorial(accountId, ['quest_editor'], async client => {
    const result = await checked(client, plan)
    const missions = JSON.stringify(result.missions)
    const { rows: [saved] } = await client.query<{ revision: number }>(
      `INSERT INTO quest_course_drafts (draft_id, program_id, title, area_code, missions, created_by, updated_by, origin, origin_client)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6, $6, 'assist-mcp', $7) ON CONFLICT (draft_id) DO NOTHING RETURNING revision`,
      [plan.draftId, plan.programId, plan.title, plan.areaCode, missions, accountId, clientName.slice(0, 120)])
    if (!saved) {
      const { rows: [same] } = await client.query(
        `SELECT 1 FROM quest_course_drafts WHERE draft_id = $1 AND program_id = $2 AND title = $3 AND area_code = $4 AND missions = $5::jsonb
           AND created_by = $6 AND origin = 'assist-mcp' AND state = 'draft' AND revision = 1`,
        [plan.draftId, plan.programId, plan.title, plan.areaCode, missions, accountId])
      if (!same) throw new DraftRefusal('DRAFT_EXISTS', { rejected: { draftId: plan.draftId } })
    }
    await audit(client)
    return { ...result, outcome: saved ? 'created' as const : 'existing' as const }
  }, true)
}
