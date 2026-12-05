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

export interface EditorialPlace {
  id: string
  versionId: string
  name: string
  entrances: { id: string; label: string }[]
  items: { id: string; observationId: string; name: string; unit: string; priceKrw: number }[]
  features: { id: string; kind: string; value: string; status: string }[]
}

/** The action templates by what they ask for. [행동 양식](../../../SOURCE-PIPELINE-CANON.md#장소-특징과-행동-양식) */
export const templateLabel: Record<string, string> = {
  'sign/whole': '입구 표지', 'facility/inside': '시설이 보이게', 'pair/bridge-stream': '다리와 하천', 'sign/number': '정류장 표지 번호',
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
