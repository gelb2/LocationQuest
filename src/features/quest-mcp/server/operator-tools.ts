import 'server-only'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import {
  DraftRefusal, operatorAreas, operatorFeatures, operatorPlaces, operatorTemplates, previewMcpDraft, saveMcpDraft, type DraftPlan,
  type DraftRefusalCode,
} from '@/entities/quest/web.server'
import { limitRequests } from '@/shared/server/request-limit'
import { draftScope, type McpConfig, type TokenActor } from './authorization'
import { answered, clip, failed, link, read, secured, showLink, uuid } from './course-tools'
import { calledTool, readPayload, recordToolEvent, serveMcp } from './transport'

// The operator resource: an editor's AI app reads public places, their features and the action templates, previews a course draft
// and saves it as a CMS draft. Publishing, pausing issuance, judging photos and changing roles stay in the CMS behind its
// authenticator check. Every call is recorded with the connection and the client. [운영 MCP](../../../../USER-LLM-CANON.md#운영-mcp)

const tools = ['list_places', 'list_place_features', 'list_action_templates', 'preview_draft', 'save_draft'] as const
const area = z.string().regex(/^[a-z0-9-]{1,80}$/u)
const stop = z.strictObject({
  placeId: uuid, entranceId: uuid, kind: z.enum(['entrance-sign', 'product-price', 'feature']),
  itemId: uuid.optional(), observationId: uuid.optional(), templateId: z.string().regex(/^[a-z]+\/[a-z-]+$/u).max(60).optional(), featureId: uuid.optional(),
}).refine(each => each.kind !== 'product-price' || (each.itemId && each.observationId), { message: 'product-price needs itemId and observationId' })
  .refine(each => each.kind !== 'feature' || (each.templateId && each.featureId), { message: 'feature needs templateId and featureId' })
const draftInput = z.strictObject({
  draftId: uuid, programId: uuid, areaCode: area, title: z.string().trim().min(1).max(120), stops: z.array(stop).min(1).max(50),
})
const preview = {
  draftId: uuid, edition: z.number().int(), digest: z.string().regex(/^[0-9a-f]{64}$/u), meters: z.number(), minutes: z.number().int(),
  missions: z.array(z.strictObject({ position: z.number().int(), action: z.string().max(300), place: z.string().max(120), entrance: z.string().max(120),
    limitMinutes: z.number().int() })).max(50),
}

const refusalText: Record<DraftRefusalCode, string> = {
  UNKNOWN_PROGRAM: '그 ID의 프로그램이 없습니다. list_places를 지역 없이 불러 받은 programId를 쓰세요.',
  UNKNOWN_PLACE: '공개 장소가 아닌 ID가 있습니다. list_places가 돌려준 placeId만 쓰세요.',
  UNKNOWN_ENTRANCE: '그 장소의 검수한 입구가 아닌 ID가 있습니다. list_places가 돌려준 entranceId를 쓰세요.',
  UNKNOWN_TEMPLATE: '쓰는 중인 행동 양식이 아닙니다. list_action_templates가 돌려준 templateId를 쓰세요.',
  RULE_FAILED: 'CMS 검사를 지나지 못했습니다. blockers의 이유를 고쳐 다시 보내세요.',
  DRAFT_EXISTS: '그 draftId로 저장한 다른 초안이 있습니다. 새 draftId로 보내세요.',
  QUEST_OPERATOR_REQUIRED: '코스 편집 역할이 없습니다. 운영 화면에서 역할을 확인하세요.',
}

function described(origin: string, plan: DraftPlan, result: Awaited<ReturnType<typeof previewMcpDraft>>) {
  return {
    draftId: plan.draftId, edition: result.preview.edition, digest: result.preview.digest, meters: result.meters, minutes: result.minutes,
    missions: result.preview.missions.map((mission, index) => ({ position: index + 1, action: clip(mission.action, 300), place: clip(mission.place, 120),
      entrance: clip(mission.entrance, 120), limitMinutes: Math.ceil(mission.durationSeconds / 60) })),
    origin,
  }
}

function refused(error: unknown, url: string) {
  if (!(error instanceof DraftRefusal)) throw error
  return failed(error.code, refusalText[error.code], { ...error.details, url })
}

function registerOperatorTools(server: McpServer, config: McpConfig, actor: TokenActor) {
  const { accountId } = actor
  // The operator screens each answer links to (user instruction 2026-12-07).
  const placesUrl = config.origin + '/admin/places', composeUrl = config.origin + '/admin/quests/compose', draftsUrl = config.origin + '/admin/quests'
  server.registerTool('list_places', {
    title: '공개 장소 읽기',
    description: '지역 없이 부르면 공개 장소가 있는 지역과 초안을 넣을 프로그램을, 지역을 주면 그 지역의 공개 장소와 검수한 입구, 가격을 확인한 상품, 현장 확인한 특징 수를 100곳까지 돌려줍니다. 장소마다 운영 화면 url이 있습니다.' + showLink,
    _meta: secured(draftScope),
    inputSchema: z.strictObject({ areaCode: area.optional(), kind: z.string().min(1).max(40).optional() }),
    outputSchema: z.strictObject({
      areas: z.array(z.strictObject({ areaCode: z.string().max(80), places: z.number().int() })).max(100).optional(),
      programs: z.array(z.strictObject({ programId: uuid, name: z.string().max(120).nullable() })).max(50).optional(),
      areaCode: z.string().max(80).optional(), more: z.boolean().optional(), url: link,
      places: z.array(z.strictObject({
        placeId: uuid, name: z.string().max(120), kind: z.string().max(40), checkedFeatures: z.number().int(), url: link,
        entrances: z.array(z.strictObject({ entranceId: uuid, label: z.string().max(80) })).max(10),
        items: z.array(z.strictObject({ itemId: uuid, observationId: uuid, name: z.string().max(80), unit: z.string().max(20), priceKrw: z.number() })).max(10),
      })).max(100).optional(),
    }),
    annotations: read,
  }, async ({ areaCode, kind }) => {
    if (!areaCode) {
      const value = await operatorAreas()
      return answered({ ...value, url: placesUrl }, value.areas.map(each => `${each.areaCode} · ${each.places}곳`).join('\n'))
    }
    const found = await operatorPlaces(areaCode, kind ?? null)
    const places = found.places.map(place => ({ ...place, url: placesUrl + '/' + place.placeId }))
    return answered({ areaCode, places, more: found.more, url: placesUrl },
      places.length ? places.map(place => `${place.name} (${place.kind}) · ${place.url}`).join('\n') : '공개 장소가 없습니다.')
  })

  server.registerTool('list_place_features', {
    title: '장소 특징 읽기',
    description: '장소마다 특징의 종류·값·확인 상태와 읽어 온 원천 파일(데이터셋, 제목, 원본 번호, SHA-256 앞 12자)을 돌려줍니다. 미션에는 확인 상태가 field_check인 특징만 씁니다. 특징마다 그 장소의 운영 화면 url이 있습니다.' + showLink,
    _meta: secured(draftScope),
    inputSchema: z.strictObject({ placeIds: z.array(uuid).min(1).max(20) }),
    outputSchema: z.strictObject({
      features: z.array(z.strictObject({
        featureId: uuid, placeId: uuid, kind: z.string().max(20), value: z.string().max(60), status: z.string().max(20),
        sources: z.array(z.strictObject({ dataset: z.string().max(10), title: z.string().max(120), record: z.string().max(120), sha256: z.string().max(12) })).max(4),
        url: link,
      })).max(200),
      url: link,
    }),
    annotations: read,
  }, async ({ placeIds }) => {
    const features = (await operatorFeatures(placeIds)).map(each => ({ ...each, url: placesUrl + '/' + each.placeId }))
    return answered({ features, url: placesUrl + '/checks' },
      features.length ? features.map(each => `${each.kind} · ${each.value} · ${each.status} · ${each.url}`).join('\n') : '특징이 없습니다.')
  })

  server.registerTool('list_action_templates', {
    title: '행동 양식 읽기',
    description: '쓰는 중인 행동 양식을 가장 새 판본으로 돌려줍니다. 특징 미션은 양식의 needs와 같은 종류의 field_check 특징으로 만듭니다. 입구 표지(entrance-sign)와 상품 가격(product-price) 미션은 양식 없이 입구와 상품으로 만듭니다. url은 CMS의 새 코스 화면입니다.' + showLink,
    _meta: secured(draftScope),
    inputSchema: z.strictObject({}),
    outputSchema: z.strictObject({
      templates: z.array(z.strictObject({ templateId: z.string().max(60), version: z.number().int(), needs: z.string().max(20), copy: z.string().max(200),
        judging: z.string().max(40), difficulty: z.number().int() })).max(50),
      url: link,
    }),
    annotations: read,
  }, async () => {
    const templates = await operatorTemplates()
    return answered({ templates, url: composeUrl }, templates.map(each => `${each.templateId} v${each.version} · ${each.copy}`).join('\n'))
  })

  const describe = '장소 ID, 검수한 입구 ID, 미션 종류(entrance-sign, product-price는 itemId·observationId, feature는 templateId·featureId)를 순서대로 보냅니다. '
    + '서버가 장소의 공개 판본, 양식의 판본, 앞 장소에서 걷는 시간에 5분을 더한 제한 시간을 정하고 CMS와 같은 검사를 돌립니다. draftId는 새 UUID로 정하고 save_draft에 같은 값을 씁니다.'
  server.registerTool('preview_draft', {
    title: '코스 초안 미리보기',
    description: '코스 초안이 CMS 검사를 지나는지와 서버가 만든 미션 문구·제한 시간·미리보기 해시를 돌려줍니다. 아무것도 저장하지 않습니다. url은 CMS의 새 코스 화면입니다. ' + describe + showLink,
    _meta: secured(draftScope),
    inputSchema: draftInput,
    outputSchema: z.strictObject({ ...preview, address: z.string().max(300), url: link }),
    annotations: read,
  }, async plan => {
    try {
      const result = await previewMcpDraft(accountId, plan)
      const { origin, ...value } = described(config.origin, plan, result)
      return answered({ ...value, address: origin + '/admin/quests', url: composeUrl }, value.missions.map(each => `${each.position}. ${each.action} · ${each.limitMinutes}분`).join('\n'))
    } catch (error) {
      return refused(error, composeUrl)
    }
  })

  server.registerTool('save_draft', {
    title: '코스 초안 저장',
    description: '코스 초안을 CMS에 저장합니다. 저장 직전에 미리보기와 같은 검사를 처음부터 다시 돌리고, 지나지 못하면 저장하지 않습니다. 게시하지 않습니다. 게시는 게시 권한자가 CMS에서 합니다. url은 저장한 초안의 CMS 화면입니다. ' + describe + showLink,
    _meta: secured(draftScope),
    inputSchema: draftInput,
    outputSchema: z.strictObject({ ...preview, outcome: z.enum(['created', 'existing']), revision: z.number().int(), address: z.string().max(300), url: link }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async plan => {
    try {
      const result = await saveMcpDraft(accountId, actor.client, plan, async client => {
        const { rows: [{ kept }] } = await client.query<{ kept: boolean }>('SELECT record_mcp_tool_event($1, $2, $3, $4, $5, $6, $7, $8) AS kept',
          ['operator', 'save_draft', 'ok', null, actor.clientId, actor.grantId, accountId, plan.draftId])
        if (!kept) throw new Error('The save could not be recorded')
      })
      const { origin, ...value } = described(config.origin, plan, result)
      const address = origin + '/admin/quests/' + plan.draftId
      return answered({ ...value, outcome: result.outcome, revision: 1, address, url: address },
        (result.outcome === 'existing' ? '같은 초안이 이미 있습니다. ' : '초안을 저장했습니다. ') + 'CMS에서 확인하고 게시합니다.')
    } catch (error) {
      return refused(error, draftsUrl)
    }
  })
}

/** One request to the operator resource. Tool calls are counted per account: reading 20 a minute, previews and saves 60 an hour. */
export async function handleOperatorMcp(request: Request, config: McpConfig, actor: TokenActor) {
  const parsedBody = await readPayload(request)
  const calling = calledTool(parsedBody)
  if (calling !== undefined) {
    await limitRequests('mcp_read', actor.accountId)
    if (calling === 'preview_draft' || calling === 'save_draft') await limitRequests('mcp_plan', actor.accountId)
  }
  return serveMcp(request, parsedBody, server => registerOperatorTools(server, config, actor), async (tool, event) => {
    // A saved draft's record was written with the draft.
    if (tool === 'save_draft' && event.outcome === 'ok') return
    if ((tools as readonly string[]).includes(tool)) await recordToolEvent('operator', actor, tool, event)
  }, config.origin + '/admin/quests')
}
