export type QuestState = 'issued' | 'in_review' | 'approved' | 'failed' | 'needs_resubmission' | 'expired' | 'cancelled'

export type QuestView = {
  issueId: string
  state: QuestState
  stateVersion: number
  action: string
  place: string
  entrance: string
  deadlineAt: string
  serverNow: string
  latestReceiptAt?: string
}
