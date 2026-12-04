export interface DraftMission {
  kind: 'entrance-sign' | 'product-price'
  placeId: string
  placeVersionId: string
  entranceId: string
  durationSeconds: number
  itemId?: string
  observationId?: string
}

export interface QuestDraft {
  id: string
  programId: string
  title: string
  areaCode: string
  missions: DraftMission[]
  state: 'draft' | 'published' | 'archived'
  revision: number
  publishedRunId: string | null
}

export interface EditorialPlace {
  id: string
  versionId: string
  name: string
  entrances: { id: string; label: string }[]
  items: { id: string; observationId: string; name: string; unit: string; priceKrw: number }[]
}

export interface QuestPreview {
  digest: string
  revision: number
  edition: number
  missions: { action: string; place: string; entrance: string; durationSeconds: number }[]
}
