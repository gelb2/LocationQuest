import Link from '@/shared/ui/Link'
import { notFound } from 'next/navigation'
import { listPrograms } from '@/entities/program/web.server'
import { PauseAffectedPlaces } from '@/features/manage-places'
import { affectedPlaces } from '@/features/manage-places/web.server'
import { candidateStateLabel, changeLabel, DraftFromCandidatesForm } from '@/features/manage-sources'
import { readSnapshot, sourceRoles } from '@/features/manage-sources/web.server'
import { FilteredList } from '@/shared/ui/FilteredList'
import { HttpError } from '@/shared/http/response'
import { readActor, readOperatorRoles } from '@/shared/server/auth'

const kst = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' })

export default async function AdminSource({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ same?: string }> }) {
  const actor = await readActor()
  if (!actor?.operatorVerified) notFound()
  const roles = await readOperatorRoles(actor.accountId)
  if (!roles.some(role => sourceRoles.includes(role))) notFound()
  const found = await readSnapshot((await params).id).catch(error => {
    if (error instanceof HttpError) return undefined
    throw error
  })
  if (!found) notFound()
  const { snapshot, candidates, changed } = found
  const gone = changed.filter(change => change.change === 'removed' && change.placeId)
  const counted = (kind: string) => changed.filter(change => change.change === kind).length
  const published = candidates.filter(candidate => candidate.state === 'published')
  const canDraft = roles.includes('quest_editor')
  const programs = canDraft ? await listPrograms() : []
  const excluded = Object.entries(snapshot.excluded)
  const touched = changed.flatMap(change => change.placeId && change.change !== 'added'
    ? [{ placeId: change.placeId, name: change.name, change: change.change }] : [])
  const affected = roles.includes('place_admin') && touched.length ? await affectedPlaces(touched.slice(0, 50)) : []
  return <section className="sheet operator-sheet">
    <nav><Link href="/admin/sources">원천 자료</Link></nav>
    <h1>{snapshot.title}</h1>
    {(await searchParams).same && <p role="status">같은 파일이 이미 있어 기존 판본을 열었습니다.</p>}
    <div className="quest-workspace">
      <section>
        <ul className="operator-list">
          <li>파일 <strong>{snapshot.fileName}</strong> · {`${snapshot.byteSize.toLocaleString('ko-KR')}바이트`}</li>
          <li>SHA-256 <code className="recovery-code">{snapshot.sha256}</code></li>
          <li>원본 보관 위치 <code className="recovery-code">{snapshot.archivePath}</code> · 서버는 파일을 저장하지 않습니다.</li>
          <li>{`자료 기준일 ${snapshot.dataDate ?? '없음'} · 파서 ${snapshot.parserVersion} · 지역 ${snapshot.areaCode}`}</li>
          <li>{`행 ${snapshot.rowCount}개 · 후보 ${candidates.length}곳`}{excluded.length > 0 && ' · 제외 ' + excluded.map(([reason, count]) => `${reason} ${count}`).join(', ')}</li>
          <li>{`받은 때 ${kst.format(new Date(snapshot.receivedAt))} · `}<a href={snapshot.url} rel="noreferrer">자료 안내 ({snapshot.dataset})</a></li>
        </ul>
        {snapshot.previousId && <>
          <h2>직전 판본과 비교</h2>
          <p>{`${snapshot.previousLabel} 판본과 원본 번호로 비교했습니다. 추가 ${counted('added')} · 없어짐 ${counted('removed')} · 바뀜 ${counted('changed')}`}</p>
          {gone.length > 0 && <p role="status" className="state failed">{`공개한 장소 ${gone.length}곳이 이 판본에 없습니다. 자동으로 내리지 않습니다. 현장에서 확인한 뒤 장소 화면에서 고치거나 새 발급을 멈추세요.`}</p>}
          {changed.length ? <ul className="operator-list">{changed.map(change => <li key={change.change + change.record}>
            <strong>{changeLabel[change.change]}</strong> <Link href={'/admin/sources/candidates/' + change.candidateId}>{change.name}</Link>
            {change.oldName && change.oldName !== change.name && ` · 이전 이름 ${change.oldName}`}
            {change.fields.length > 0 && ` · ${change.fields.join(', ')}`}
            {change.placeId && <> · <a href={'/admin/places/' + change.placeId}>공개 장소</a></>}
          </li>)}</ul> : <p>달라진 후보가 없습니다.</p>}
          {affected.length > 0 && <>
            <h2>공개 장소에 미치는 영향</h2>
            <p>{`없어지거나 바뀐 후보 가운데 공개한 장소 ${affected.length}곳입니다. 장소마다 들어간 열린 코스와 진행 중 미션 수를 확인하고, 현장에서 확인할 때까지 새 발급을 멈출 장소를 고르세요.`}</p>
            <PauseAffectedPlaces places={affected} />
          </>}
        </>}
        <h2>장소 후보</h2>
        <FilteredList label="후보 찾기" rows={candidates.map(candidate => ({ key: candidate.id, text: candidate.name, row: <>
          <Link href={'/admin/sources/candidates/' + candidate.id}>{candidate.name}</Link>
          <span>{` ${candidate.kind} · ${candidateStateLabel[candidate.state]} · ${candidate.rowNo + 1}번째 행`}</span>
        </> }))} />
      </section>
      {canDraft && <section className="quest-preview">
        <h2>코스 초안 만들기</h2>
        {published.length ? <DraftFromCandidatesForm candidates={published.map(({ id, name }) => ({ id, name }))} programs={programs} />
          : <p>이 판본에서 공개한 장소가 없습니다. 장소 관리자가 후보를 승인하면 여기서 고를 수 있습니다.</p>}
      </section>}
    </div>
  </section>
}
