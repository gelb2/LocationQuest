'use client'

import Link from '@/shared/ui/Link'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { decisions, saveDecision, signingIn, SigningInAgain, type Decision } from './decision'

export interface BoardPhoto {
  id: string
  version: number
  place: string
  action: string
  note: string
  fileId: string | null
  /** The file check, for the picture slot of a photo without a ready preview. */
  inspection?: string
}

const slot: Record<string, string> = { queued: '검사 중', bad_file: '읽을 수 없는 파일', inspection_failed: '검사 실패' }

/**
 * Photos that clearly show the same answer are picked and decided together. The bar under the list keeps one height whether photos are
 * picked or not, and a decision is saved only on a second press, so a tap meant for the next photo's box never saves one.
 */
export function PhotoBoard({ photos, ai = false }: { photos: BoardPhoto[]; ai?: boolean }) {
  const router = useRouter()
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [asking, setAsking] = useState<Decision>()
  const ready = photos.filter(photo => photo.fileId)
  const chosen = ready.filter(photo => picked.includes(photo.id))

  async function decide(decision: Decision) {
    setAsking(undefined)
    setBusy(true)
    setMessage('')
    let saved = 0, leaving = false
    try {
      for (const photo of chosen) if (await saveDecision(photo, decision)) saved += 1
      setMessage(`${decisions[decision]} ${saved}장을 저장했습니다.` + (saved < chosen.length ? ` ${chosen.length - saved}장은 다른 심사자가 먼저 판정했습니다.` : ''))
    } catch (error) {
      leaving = error instanceof SigningInAgain
      setMessage(`${saved}장을 저장했습니다. ` + (leaving ? signingIn : '나머지는 저장하지 못했습니다. 다시 누르세요.'))
    } finally {
      setPicked([])
      setBusy(false)
      if (!leaving) router.refresh()
    }
  }

  return <>
    {message && <p role="status" className="state">{message}</p>}
    <ul className="photo-board">{photos.map(photo => <li key={photo.id} className={picked.includes(photo.id) ? 'picked' : undefined}>
      {photo.fileId ? <label>
        <input type="checkbox" disabled={busy} checked={picked.includes(photo.id)} aria-label={photo.place + ' 사진 고르기'}
          onChange={event => setPicked(event.target.checked ? [...picked, photo.id] : picked.filter(id => id !== photo.id))} />
        <img src={'/api/evidence/' + photo.fileId + '/preview?size=small'} alt={photo.place + ' 접수 사진'} loading="lazy" />
      </label> : <span className="pending-photo">{slot[photo.inspection ?? ''] ?? '사진 없음'}</span>}
      <p><strong>{photo.action}</strong><br />{photo.note}</p>
      <Link href={'/admin/submissions/' + photo.id + (ai ? '?from=ai' : '')}>자세히 보기</Link>
    </li>)}</ul>
    {ready.length > 0 && <div className="board-actions">
      {asking && chosen.length > 0 ? <>
        <p role="status">{`고른 사진 ${chosen.length}장을 ${decisions[asking]}으로 저장할까요?`}</p>
        <button type="button" disabled={busy} onClick={() => decide(asking)}>{`${decisions[asking]} 저장`}</button>
        <button type="button" className="secondary" disabled={busy} onClick={() => setAsking(undefined)}>취소</button>
      </> : <>
        <button type="button" className="secondary" disabled={busy}
          onClick={() => setPicked(chosen.length === ready.length ? [] : ready.map(photo => photo.id))}>{chosen.length === ready.length ? '모두 해제' : '모두 고르기'}</button>
        {(Object.keys(decisions) as Decision[]).map(decision => <button key={decision} type="button" disabled={busy || !chosen.length}
          className={decision === 'approved' ? undefined : 'secondary'} onClick={() => setAsking(decision)}>{decisions[decision]} {chosen.length}</button>)}
      </>}
    </div>}
  </>
}
