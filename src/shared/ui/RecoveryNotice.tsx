'use client'
// 정본: [익명 계정](../../../WEB-ARCHITECTURE-CANON.md#익명-계정)
import { useEffect, useState } from 'react'

const key = 'lq-recovery-code'

/** Kept in this tab until the notice is closed: sign-up goes straight on to the next screen, which shows the code once. */
export function keepRecoveryCode(code: string) {
  try { sessionStorage.setItem(key, code) } catch { /* storage off: the notice cannot follow, the account still works */ }
}

/** The recovery code of a sign-up that just happened, over whatever screen came next. Closing it is the last time it is shown. */
export function RecoveryNotice() {
  const [code, setCode] = useState<string | null>(null)
  const [told, setTold] = useState('')
  useEffect(() => {
    const read = () => { try { setCode(sessionStorage.getItem(key)) } catch { /* storage off */ } }
    read()
    window.addEventListener('lq-account', read)
    return () => window.removeEventListener('lq-account', read)
  }, [])
  if (!code) return null
  const close = () => {
    try { sessionStorage.removeItem(key) } catch { /* storage off */ }
    setCode(null)
  }
  return <section className="recovery" role="status" aria-label="복구코드">
    <p>가입했습니다. 비밀번호를 잊으면 이 복구코드로 새로 정합니다. 닫으면 내 기록에서도 다시 볼 수 없으니 지금 적어 두세요.</p>
    <p><strong className="recovery-code">{code}</strong></p>
    <p className="pair">
      <button type="button" onClick={() => navigator.clipboard.writeText(code).then(() => setTold('복사했습니다. 메모에 붙여 넣으세요.'),
        () => setTold('복사하지 못했습니다. 코드를 적어 두세요.'))}>코드 복사</button>
      <button type="button" className="secondary" onClick={close}>닫기</button>
    </p>
    {told && <p>{told}</p>}
  </section>
}
