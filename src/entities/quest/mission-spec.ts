// 정본: [퀘스트 관리와 판본](../../../OPERATOR-SECURITY-CANON.md#퀘스트-관리와-판본)
/** One mission of a course draft, the same shape from the CMS form, a source-candidate draft or an AI host through MCP. */
export interface DraftMission {
  kind: 'entrance-sign' | 'product-price'
  placeId: string
  placeVersionId: string
  entranceId: string
  durationSeconds: number
  itemId?: string
  observationId?: string
}

/** A course draft's missions as the validator reads them. `id` names the course run the draft would publish as. */
export interface MissionSpec {
  id: string
  programId: string
  areaCode: string
  revision: number
  missions: DraftMission[]
}

/** One reason the publish transaction would refuse the spec. `mission` is 1-based; null is about the whole course. */
export interface DraftBlocker { mission: number | null; reason: string }

export interface QuestPreview {
  blockers: DraftBlocker[]
  digest: string
  revision: number
  edition: number
  missions: { action: string; place: string; entrance: string; durationSeconds: number }[]
}

/** Where a draft came from: the CMS form, the source-candidate rules, or an AI host through the operator MCP. */
export type DraftOrigin = 'manual' | 'rule' | 'assist-mcp'
