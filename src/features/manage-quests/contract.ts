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
