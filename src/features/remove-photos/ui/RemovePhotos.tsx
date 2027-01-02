'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { within } from '@/shared/ui/within'
import { Say, useSay } from '@/shared/ui/Say'

type Photos = { photos: number; inReview: number }

/** Shows what goes and what stays before anything is removed. Without `photoId` it covers every photo of this participant. */
export function RemovePhotos({ photoId }: { photoId?: string }) {
  const router = useRouter()
  const say = useSay()
  const [found, setFound] = useState<Photos>()
  const [message, setMessage] = useState<{ text: string; photos?: number }>()
  const [busy, setBusy] = useState(false)

  async function send(method: 'GET' | 'DELETE', show: (left: Photos) => void) {
    setBusy(true)
    setMessage(undefined)
    try {
      const result = await fetch('/api/me/photos' + (photoId ? '?photo=' + photoId : ''), { method, signal: within(60) })
      if (!result.ok) throw new Error()
      show(await result.json())
    } catch {
      setMessage({ text: method === 'GET' ? '사진을 확인하지 못했습니다. 다시 누르세요.' : '사진을 모두 지우지 못했습니다. 다시 누르세요.' })
    } finally {
      setBusy(false)
    }
  }

  const remove = () => send('DELETE', left => {
    setFound(undefined)
    setMessage(left.photos ? { text: '검사 중인 사진 {N}장은 잠시 뒤 다시 지우세요.', photos: left.photos } : { text: '사진과 거리 기록을 지웠습니다.' })
    router.refresh()
  })
  const open = () => send('GET', photos => photos.photos ? setFound(photos) : setMessage({ text: '지울 사진이 없습니다.' }))

  return <div className="remove-photos">
    {found ? <>
      <h2><Say text="사진 {N}장을 지웁니다" values={{ N: found.photos }} /></h2>
      <p><strong><Say text="지워지는 것" /></strong> · <Say text="낸 사진, 촬영 지점까지 잰 거리" /></p>
      <p><strong><Say text="남는 것" /></strong> · <Say text="찾은 장소, 점수, 순위, 사진을 낸 시각과 판정, 같은 파일인지 확인하는 값" /></p>
      {found.inReview > 0 && <p><Say text="심사 중인 사진이 {N}장 있습니다. 제한 시간이 남은 미션은 다시 찍고, 지난 미션은 실패로 끝납니다." values={{ N: found.inReview }} /></p>}
      <p><Say text="지운 사진은 되돌릴 수 없습니다." /></p>
      <button type="button" className="wide" disabled={busy} onClick={remove}>{busy ? <Say text="지우는 중" /> : <Say text="사진 {N}장 지우기" values={{ N: found.photos }} />}</button>
      <button type="button" className="secondary wide" disabled={busy} onClick={() => setFound(undefined)}><Say text="취소" /></button>
    </> : <button type="button" className="secondary wide" disabled={busy} onClick={open}><Say text={photoId ? '이 사진 지우기' : '내 사진과 위치 기록 지우기'} /></button>}
    {message && <p role="status">{say(message.text, { N: message.photos ?? 0 })}</p>}
  </div>
}
