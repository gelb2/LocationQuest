'use client'

import { useState } from 'react'

/**
 * Opens the phone's share sheet, or copies the address. Desktop Chrome has a share function that can still refuse, so any failure
 * other than closing the sheet goes on to copying.
 */
export function ShareButton({ path, text, children }: { path: string; text: string; children: string }) {
  const [message, setMessage] = useState('')
  return <>
    <button type="button" className="secondary wide" onClick={async () => {
      const url = location.origin + path
      setMessage('')
      try {
        if (navigator.share && (!navigator.canShare || navigator.canShare({ text, url }))) return await navigator.share({ text, url })
      } catch (error) {
        if ((error as Error).name === 'AbortError') return
      }
      try {
        await navigator.clipboard.writeText(text + ' ' + url)
        setMessage('주소를 복사했습니다.')
      } catch {
        setMessage('주소를 복사하지 못했습니다. 주소창의 주소를 복사하세요.')
      }
    }}>{children}</button>
    {message && <p role="status">{message}</p>}
  </>
}
