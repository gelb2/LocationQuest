'use client'
import { useState } from 'react'
import { Say, useSay } from '@/shared/ui/Say'

/** The MCP address as text to select, and a button that copies it exactly. */
export function CopyAddress({ address }: { address: string }) {
  const say = useSay()
  const [message, setMessage] = useState('')
  return <div className="mcp-address">
    <code>{address}</code>
    <button type="button" className="secondary wide" onClick={async () => {
      try {
        await navigator.clipboard.writeText(address)
        setMessage('연결 주소를 복사했습니다.')
      } catch {
        setMessage('복사하지 못했습니다. 위 주소를 길게 눌러 복사하세요.')
      }
    }}><Say text="주소 복사" /></button>
    {message && <p role="status">{say(message)}</p>}
  </div>
}
