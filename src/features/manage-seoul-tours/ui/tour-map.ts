'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Walk } from '@/shared/seoul-tours/contract.mjs'
import type { Reason } from './draft'

type Question = { spot: number[] } | { leg: number[][] }
export type Found = { reason: Reason } | Walk | { at: number[] }

/** 지도(editor=tours)에 묻고 답을 받는다. 지도가 열리기 전에 물은 것은 열린 뒤에 보내고, 지도를 다시 열면 답을 받지 못한 것을 다시 보낸다. */
export function useTourMap(onSpot: (at: number[]) => void) {
  const frame = useRef<HTMLIFrameElement>(null), waiting = useRef(new Map<number, { question: Question; done: (found: Found) => void }>()), last = useRef(0), pressed = useRef(onSpot), live = useRef(false)
  const [ready, setReady] = useState(false), [opened, setOpened] = useState(0)
  const send = useCallback((message: object) => frame.current?.contentWindow?.postMessage(message, location.origin), [])
  useEffect(() => { pressed.current = onSpot }, [onSpot])
  useEffect(() => {
    const listen = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return
      const data = event.data as { type?: string; seq?: number; at?: number[]; found?: Found }
      if (data.type === 'lq-tours/ready') {
        live.current = true
        setReady(true)
        for (const [seq, { question }] of waiting.current) send({ type: 'lq-tours/ask', seq, ...question })
      } else if (data.type === 'lq-tours/spot' && data.at) pressed.current(data.at)
      else if (data.type === 'lq-tours/found' && data.seq !== undefined && data.found) {
        waiting.current.get(data.seq)?.done(data.found)
        waiting.current.delete(data.seq)
      }
    }
    window.addEventListener('message', listen)
    return () => window.removeEventListener('message', listen)
  }, [send])
  const ask = useCallback((question: Question) => new Promise<Found>(done => {
    const seq = last.current += 1
    waiting.current.set(seq, { question, done })
    if (live.current) send({ type: 'lq-tours/ask', seq, ...question })
  }), [send])
  return {
    frame, ready, opened, ask,
    pick: useCallback((on: boolean) => send({ type: 'lq-tours/pick', on }), [send]),
    look: useCallback((at: number[]) => send({ type: 'lq-tours/look', at }), [send]),
    reopen: () => { live.current = false; setReady(false); setOpened(opened + 1) },
  }
}
export type TourMapHandle = ReturnType<typeof useTourMap>
