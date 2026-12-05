export interface SnapshotRow {
  id: string
  dataset: string
  title: string
  fileName: string
  sha256: string
  byteSize: number
  dataDate: string | null
  rowCount: number
  receivedAt: string
  areaCode: string
  candidates: number
  pending: number
  published: number
}

export interface SnapshotDetail extends Omit<SnapshotRow, 'candidates' | 'pending' | 'published'> {
  provider: string
  url: string
  reuseScope: string
  archivePath: string
  parserVersion: string
  excluded: Record<string, number>
  receivedBy: string
}

export interface CandidateRow {
  id: string
  rowNo: number
  record: string
  name: string
  kind: string
  address: string
  latitude: number
  longitude: number
  labels: string[]
  state: 'pending' | 'published' | 'rejected'
  version: number
  label: string | null
  basis: 'second_source' | 'field_check' | null
  reason: string | null
  placeId: string | null
  placeVersionId: string | null
}

export interface CandidateDetail extends CandidateRow {
  facts: Record<string, string>
  decidedAt: string | null
  snapshotId: string
  datasetTitle: string
  dataset: string
  sha256: string
  areaCode: string
  row: Record<string, unknown> | null
  nearby: { name: string; meters: number }[]
  confirmations: { name: string; dataset: string; meters: number }[]
}

export const candidateStateLabel: Record<CandidateRow['state'], string> = {
  pending: '검수 대기',
  published: '공개함',
  rejected: '제외함',
}

export const basisLabel: Record<NonNullable<CandidateRow['basis']>, string> = {
  second_source: '두 번째 자료',
  field_check: '현장 확인',
}
