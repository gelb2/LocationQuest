import Link from '@/shared/ui/Link'
import { notFound } from 'next/navigation'
import { basisLabel, candidateStateLabel, CandidateDecisionForm } from '@/features/manage-sources'
import { readCandidate, sourceRoles } from '@/features/manage-sources/web.server'
import { HttpError } from '@/shared/http/response'
import { readOperator, readOperatorRoles } from '@/shared/server/auth'

export default async function AdminCandidate({ params }: { params: Promise<{ id: string }> }) {
  const actor = await readOperator()
  if (!actor?.operatorVerified) notFound()
  const roles = await readOperatorRoles(actor.accountId)
  if (!roles.some(role => sourceRoles.includes(role))) notFound()
  const candidate = await readCandidate((await params).id).catch(error => {
    if (error instanceof HttpError) return undefined
    throw error
  })
  if (!candidate) notFound()
  const canReview = roles.includes('place_admin')
  const second = candidate.confirmations.filter(other => other.meters <= 15)
  const sameName = candidate.nearby.filter(near => near.name.replace(/\s/gu, '').toLowerCase() === candidate.name.replace(/\s/gu, '').toLowerCase() && near.meters <= 100)
  return <section className="sheet operator-sheet">
    <nav><Link href={'/admin/sources/' + candidate.snapshotId}>{candidate.datasetTitle}</Link></nav>
    <h1>{candidate.name}</h1>
    <div className="quest-workspace">
      <section>
        <ul className="operator-list">
          <li>{`${candidate.kind} · ${candidateStateLabel[candidate.state]}`}</li>
          <li>{candidate.address}</li>
          <li>{`촬영 지점 ${candidate.latitude.toFixed(6)}, ${candidate.longitude.toFixed(6)}`}</li>
          <li>원본 번호 <code className="recovery-code">{candidate.record}</code></li>
          <li>{`파일의 ${candidate.rowNo + 1}번째 행 · SHA-256 `}<code className="recovery-code">{candidate.sha256.slice(0, 12)}</code></li>
          {candidate.state !== 'pending' && <li>{candidate.state === 'published'
            ? `공개함 · ${candidate.label} · ${candidate.basis ? basisLabel[candidate.basis] : ''} · ${candidate.reason}`
            : `제외함 · ${candidate.reason}`}{canReview && candidate.placeId && <> · <a href={'/admin/places/' + candidate.placeId}>공개 장소</a></>}</li>}
        </ul>
        <h2>두 번째 자료</h2>
        {candidate.confirmations.length ? <ul className="operator-list">{candidate.confirmations.map(other =>
          <li key={other.dataset + other.name + other.meters}>{`${other.name} · ${other.dataset} · ${other.meters}m`}</li>)}</ul>
          : <p>다른 자료에서 같은 종류·이름의 후보를 15m 안에 찾지 못했습니다.</p>}
        <h2>가까운 공개 장소</h2>
        {candidate.nearby.length ? <ul className="operator-list">{candidate.nearby.map(near =>
          <li key={near.name + near.meters}>{`${near.name} · ${near.meters}m`}</li>)}</ul> : <p>가까운 공개 장소가 없습니다.</p>}
        {candidate.state === 'pending' && sameName.length > 0 && <p role="status">같은 이름의 공개 장소가 100m 안에 있어 승인할 수 없습니다. 기존 장소를 고치거나 이 후보를 제외하세요.</p>}
        <h2>원래 행</h2>
        {candidate.row ? <ul className="operator-list">{Object.entries(candidate.row).map(([key, value]) =>
          <li key={key}><strong>{key}</strong> {String(value)}</li>)}</ul> : <p>원래 행을 읽지 못했습니다.</p>}
      </section>
      {candidate.state === 'pending' && canReview && <section className="quest-preview">
        <CandidateDecisionForm id={candidate.id} version={candidate.version} labels={candidate.labels} canConfirm={second.length > 0} canPublish={!sameName.length} />
      </section>}
    </div>
  </section>
}
