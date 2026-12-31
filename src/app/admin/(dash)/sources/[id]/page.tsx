import Link from '@/shared/ui/Link'
import { notFound } from 'next/navigation'
import { listPrograms } from '@/entities/program/web.server'
import { PauseAffectedPlaces, RecheckFeatures } from '@/features/manage-places'
import { affectedPlaces } from '@/features/manage-places/web.server'
import { featureChanges } from '@/features/manage-places/source-changes.server'
import { candidateStateLabel, changeLabel, DraftFromCandidatesForm } from '@/features/manage-sources'
import { readSnapshot, sourceRoles } from '@/features/manage-sources/web.server'
import { HttpError } from '@/shared/http/response'
import { readOperator, readOperatorRoles } from '@/shared/server/auth'

const kst = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' })
const page = 100

type Asked = { same?: string; q?: string | string[]; after?: string | string[]; changes?: string | string[] }

export default async function AdminSource({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Asked> }) {
  const actor = await readOperator()
  if (!actor?.operatorVerified) notFound()
  const roles = await readOperatorRoles(actor.accountId)
  if (!roles.some(role => sourceRoles.includes(role))) notFound()
  const { id } = await params
  const found = await readSnapshot(id).catch(error => {
    if (error instanceof HttpError) return undefined
    throw error
  })
  if (!found) notFound()
  const asked = await searchParams
  const { snapshot, candidates, changed } = found
  const gone = changed.filter(change => change.change === 'removed' && change.placeId && !change.renumbered)
  const counted = (kind: string) => changed.filter(change => change.change === kind).length
  const published = candidates.filter(candidate => candidate.state === 'published')
  const canDraft = roles.includes('quest_editor'), canRecheck = roles.includes('place_admin')
  const programs = canDraft ? await listPrograms() : []
  const excluded = Object.entries(snapshot.excluded)
  const touched = changed.flatMap(change => change.placeId && change.change !== 'added'
    ? [{ placeId: change.placeId, name: change.name, change: change.renumbered ? 'changed' as const : change.change }] : [])
  const [affected, features] = await Promise.all([canRecheck && touched.length ? affectedPlaces(touched.slice(0, 50)) : [], featureChanges(snapshot.id)])

  // A hundred at a time with the total: changes by their place in the list, candidates by row number after a name search.
  const from = Math.max(0, Math.min(changed.length, Number.parseInt(String(asked.changes ?? '0'), 10) || 0))
  const shownChanges = changed.slice(from, from + page)
  const search = String(asked.q ?? '').trim().slice(0, 120), after = Number.parseInt(String(asked.after ?? ''), 10)
  const matched = search ? candidates.filter(candidate => candidate.name.includes(search)) : candidates
  const before = Number.isFinite(after) ? matched.filter(candidate => candidate.rowNo <= after).length : 0
  const shown = matched.slice(before, before + page)
  const link = (query: Record<string, string | number | undefined>) => `/admin/sources/${snapshot.id}?` +
    new URLSearchParams(Object.entries(query).flatMap(([key, value]) => value === undefined || value === '' ? [] : [[key, String(value)]]))
  return <section className="sheet operator-sheet">
    <nav><Link href="/admin/sources">원천 자료</Link></nav>
    <h1>{snapshot.title}</h1>
    {asked.same && <p role="status">같은 파일이 이미 있어 기존 판본을 열었습니다.</p>}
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
          {gone.length > 0 && <p role="status" className="state failed">{`공개한 장소 ${gone.length}곳이 이 판본에 없습니다. 자동으로 내리지 않습니다. 장소 관리자가 현장에서 확인한 뒤 장소를 고치거나 새 발급을 멈춥니다.`}</p>}
          {changed.length ? <ul className="operator-list">{shownChanges.map(change => <li key={change.change + change.record}>
            <strong>{changeLabel[change.change]}</strong> <Link href={'/admin/sources/candidates/' + change.candidateId}>{change.name}</Link>
            {change.oldName && change.oldName !== change.name && ` · 이전 이름 ${change.oldName}`}
            {change.renumbered && ` · 같은 자리의 새 원본 번호 ${change.renumbered}`}
            {change.fields.length > 0 && ` · ${change.fields.join(', ')}`}
            {canRecheck && change.placeId && <> · <a href={'/admin/places/' + change.placeId}>공개 장소</a></>}
          </li>)}</ul> : <p>달라진 후보가 없습니다.</p>}
          {changed.length > page && <p className="back">
            {`${from + 1}–${from + shownChanges.length}번째 · `}
            {from > 0 && <a href={link({ q: search, changes: Math.max(0, from - page) })}>앞 변경</a>}{from > 0 && from + page < changed.length && ' · '}
            {from + page < changed.length && <a href={link({ q: search, changes: from + page })}>다음 변경</a>}
          </p>}
          {affected.length > 0 && <>
            <h2>공개 장소에 미치는 영향</h2>
            <p>{`없어지거나 바뀐 후보 가운데 공개한 장소 ${affected.length}곳입니다. 장소마다 들어간 열린 코스와 진행 중 미션 수를 확인하고, 현장에서 확인할 때까지 새 발급을 멈출 장소를 고르세요.`}</p>
            <PauseAffectedPlaces places={affected} />
          </>}
        </>}
        {features.length > 0 && <>
          <h2>{`장소 특징에 미치는 영향 ${features.length}개`}</h2>
          <p>현장 확인 전으로 돌린 특징은 현장 확인 할 일에 다시 나오고, 맞음으로 다시 확인할 때까지 미션 후보에서 빠집니다. 게시한 코스의 미션은 그대로이니 열린 코스의 새 발급 중지는 게시자가 정합니다.</p>
          <RecheckFeatures snapshotId={snapshot.id} features={features} canRecheck={canRecheck} />
        </>}
        <h2>{search ? `‘${search}’ 후보 ${matched.length}곳` : `장소 후보 ${candidates.length}곳`}</h2>
        <form action={`/admin/sources/${snapshot.id}`}><label className="filter">후보 이름<input type="search" name="q" defaultValue={search} maxLength={120} /></label></form>
        {shown.length ? <ul className="operator-list">{shown.map(candidate => <li key={candidate.id}>
          <Link href={'/admin/sources/candidates/' + candidate.id}>{candidate.name}</Link>
          <span>{` ${candidate.kind} · ${candidateStateLabel[candidate.state]} · ${candidate.rowNo + 1}번째 행`}</span>
        </li>)}</ul> : <p>이름에 이 글자가 든 후보가 없습니다.</p>}
        {shown.length > 0 && shown.length < matched.length && <p>{`${before + 1}–${before + shown.length}번째`}</p>}
        {(before > 0 || before + page < matched.length) && <p className="back">
          {before > 0 && <a href={link({ q: search })}>처음부터</a>}{before > 0 && before + page < matched.length && ' · '}
          {before + page < matched.length && <a href={link({ q: search, after: shown[shown.length - 1].rowNo })}>다음 후보</a>}
        </p>}
      </section>
      {canDraft && <section className="quest-preview">
        <h2>코스 초안 만들기</h2>
        {published.length ? <DraftFromCandidatesForm candidates={published.map(({ id, name }) => ({ id, name }))} programs={programs} />
          : <p>이 판본에서 공개한 장소가 없습니다. 장소 관리자가 후보를 승인하면 여기서 고를 수 있습니다.</p>}
      </section>}
    </div>
  </section>
}
