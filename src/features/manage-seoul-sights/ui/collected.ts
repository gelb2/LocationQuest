'use client'
import { useEffect, useState } from 'react'
import type { SightBook, SightEntry } from '@/shared/seoul-sights/overlay.mjs'

const listed = (entries: unknown) => (Array.isArray(entries) ? entries : []).filter((entry): entry is SightEntry => typeof entry?.id === 'string')

/** 날마다 모은 자료. 지도가 받는 파일을 브라우저가 그대로 받는다. */
export function useCollected() {
  const [book, setBook] = useState<SightBook>()
  const [failed, setFailed] = useState(false)
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    const stop = new AbortController()
    async function read() {
      try {
        const response = await fetch('/seoul-events/map.json', { cache: 'no-cache', signal: stop.signal })
        const file = await response.json() as { received?: string; events?: unknown; places?: unknown }
        if (!response.ok || !Array.isArray(file.events)) throw new Error('모은 자료 ' + response.status)
        setBook({ received: file.received, events: listed(file.events), places: listed(file.places) })
      } catch { if (!stop.signal.aborted) setFailed(true) }
    }
    void read()
    return () => stop.abort()
  }, [turn])
  return { book, failed, again() { setFailed(false); setTurn(turn + 1) } }
}
