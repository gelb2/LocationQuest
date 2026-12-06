'use client'

import { useState, type MouseEvent } from 'react'
import { signInAgainIfNeeded } from '@/shared/ui/operator-sign-in'
import { answerOf, requestProblem, serverError } from '@/shared/ui/request-problem'
import { within } from '@/shared/ui/within'

/**
 * The report's CSV. The file is asked for first, so an expired authenticator code opens the sign-in (which comes back to this report)
 * instead of saving the error as a file. [프로그램 운영 보고서](../../../../OPERATOR-SECURITY-CANON.md#프로그램-운영-보고서)
 */
export function ReportDownload({ href }: { href: string }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function download(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch(href, { signal: within(30) })
      if (!response.ok) {
        const { code } = await answerOf(response)
        if (signInAgainIfNeeded(response.status, code)) return
        setMessage(response.status >= 500 ? serverError : '보고서를 만들지 못했습니다. 프로그램과 기간을 다시 고르세요.')
        return
      }
      const name = /filename="([^"]+)"/u.exec(response.headers.get('Content-Disposition') ?? '')?.[1] ?? 'program-report.csv'
      const url = URL.createObjectURL(await response.blob())
      const link = Object.assign(document.createElement('a'), { href: url, download: name })
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch (error) {
      setMessage(requestProblem(error))
    } finally {
      setBusy(false)
    }
  }

  return <p>
    <a href={href} download onClick={download} aria-busy={busy}>{busy ? 'CSV 만드는 중' : 'CSV 내려받기'}</a>
    {message && <span role="status"> {message}</span>}
  </p>
}
