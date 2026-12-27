import Link from '@/shared/ui/Link'
import { notFound } from 'next/navigation'
import { DistrictStatus, SourceUploadForm } from '@/features/manage-sources'
import { datasets } from '@/features/manage-sources/datasets'
import { listSnapshots, sourceAreas, sourceRoles } from '@/features/manage-sources/web.server'
import { districtStatus } from '@/features/manage-sources/districts/status.server'
import { readOperator, readOperatorRoles } from '@/shared/server/auth'

const kst = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' })

export default async function AdminSources() {
  const actor = await readOperator()
  if (!actor?.operatorVerified) notFound()
  const roles = await readOperatorRoles(actor.accountId)
  if (!roles.some(role => sourceRoles.includes(role))) notFound()
  const canUpload = roles.includes('place_admin')
  const [snapshots, areaCodes, districts] = await Promise.all([listSnapshots(), sourceAreas(), districtStatus()])
  return <section className="sheet operator-sheet">
    <h1>원천 자료</h1>
    <div className="quest-workspace">
      <section>
        <h2>올린 판본</h2>
        {snapshots.length ? <ul className="operator-list">{snapshots.map(snapshot => <li key={snapshot.id}>
          <Link href={'/admin/sources/' + snapshot.id}>{snapshot.title}</Link>
          <div>{`${snapshot.fileName} · 자료 기준일 ${snapshot.dataDate ?? '없음'} · ${kst.format(new Date(snapshot.receivedAt))}`}</div>
          <div>{`후보 ${snapshot.candidates}곳 · 검수 대기 ${snapshot.pending}곳 · 공개 ${snapshot.published}곳`}</div>
          {snapshot.previousId && <div>{`직전 판본보다 추가 ${snapshot.added} · 없어짐 ${snapshot.removed} · 바뀜 ${snapshot.changed}`}{snapshot.gone > 0 && <> · <strong>{`공개한 장소 ${snapshot.gone}곳이 없음`}</strong></>}</div>}
          <div>SHA-256 <code className="recovery-code">{snapshot.sha256.slice(0, 12)}</code></div>
        </li>)}</ul> : <p>올린 원천 자료가 없습니다.</p>}
      </section>
      {canUpload && <section className="quest-preview">
        <h2>파일 올리기</h2>
        <p>공공데이터포털 표준데이터의 광주시 행을 저장한 JSON 파일이나 광주시 공간정보 ZIP 파일을 올립니다. 서버가 해시를 재고 규칙으로 장소 후보를 만들고, 같은 데이터셋의 직전 판본과 비교합니다. 파일은 저장하지 않으니 원본은 맥의 원천 보관 폴더에 같은 이름으로 둡니다.</p>
        <SourceUploadForm datasets={datasets.map(({ id, title }) => ({ id, title }))} areas={areaCodes} />
      </section>}
    </div>
    <DistrictStatus status={districts} />
  </section>
}
