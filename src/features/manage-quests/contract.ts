import type { DraftMission, DraftOrigin } from '@/entities/quest/mission-spec'

export type { DraftBlocker, DraftMission, DraftOrigin, QuestPreview } from '@/entities/quest/mission-spec'

export interface QuestDraft {
  id: string
  programId: string
  title: string
  areaCode: string
  missions: DraftMission[]
  state: 'draft' | 'published' | 'archived'
  revision: number
  publishedRunId: string | null
  /** Null for drafts saved before the origin was kept. */
  origin: DraftOrigin | null
  originClient: string | null
}

/**
 * How an AI app saved a draft through the operator MCP: the connection it used (its editor and approval), when, and whether the
 * connection has ended at its 12 hours or was cut. [운영 MCP 초안 계약](../../../OPERATOR-SECURITY-CANON.md#운영-mcp-초안-계약)
 */
export interface AssistSave {
  grantId: string
  editor: string
  approvedAt: string
  savedAt: string
  endsAt: string | null
  ended: boolean
  revokedAt: string | null
}

export interface EditorialPlace {
  id: string
  versionId: string
  name: string
  entrances: { id: string; label: string }[]
  items: { id: string; observationId: string; name: string; unit: string; priceKrw: number }[]
  features: { id: string; kind: string; value: string; status: string }[]
}

/** One mission the rules propose for a chosen place, in the shape it goes into the draft. */
export interface MissionCandidate {
  templateId: string
  mission: DraftMission
  action: string
  feature: { kind: string; value: string; status: string; sources: { title: string; record: string; sha256: string }[] } | null
}

/** The rule candidates for the chosen places, in their order. [규칙 미션 후보](../../../SOURCE-PIPELINE-CANON.md#규칙-미션-후보) */
export interface MissionCandidates {
  seed: string
  places: {
    placeId: string
    name: string | null
    reason: string | null
    candidates: MissionCandidate[]
    unchecked: { templateId: string; kind: string; value: string; status: string; reason: string }[]
  }[]
}

/** The action templates by what they ask for. [행동 양식](../../../SOURCE-PIPELINE-CANON.md#장소-특징과-행동-양식) */
export const templateLabel: Record<string, string> = {
  'sign/whole': '입구 표지', 'facility/inside': '시설이 보이게', 'pair/bridge-stream': '다리와 하천', 'sign/number': '정류장 표지 번호',
  'time/sunset': '해 질 무렵 하늘', 'view/below': '내려다보이는 풍경',
}

export interface DraftRevision {
  revision: number
  state: QuestDraft['state']
  title: string
  missions: number
  actorId: string
  actorName: string | null
  updatedAt: string
}
