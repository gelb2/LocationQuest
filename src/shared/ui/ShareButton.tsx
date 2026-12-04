'use client'

import { useState } from 'react'

/** Opens the phone's share sheet, or copies the address where there is none. */
export function ShareButton({ path, text, children }: { path: string; text: string; children: string }) {
  const [message, setMessage] = useState('')
  return <>
    <button type="button" className="secondary wide" onClick={async () => {
      const url = location.origin + path
      try {
        if (navigator.share) return await navigator.share({ text, url })
        await navigator.clipboard.writeText(text + ' ' + url)
        setMessage('주소를 복사했습니다.')
      } catch (error) {
        if ((error as Error).name !== 'AbortError') setMessage('공유하지 못했습니다. 주소창의 주소를 복사하세요.')
      }
    }}>{children}</button>
    {message && <p role="status">{message}</p>}
  </>
}
