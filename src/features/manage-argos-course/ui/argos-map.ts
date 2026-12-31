'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Found, Question, View } from './draft'

/** 도로 지도(editor=argos)에 묻고 답을 받는다. 지도가 열리기 전에 물은 것은 열린 뒤에 보내고, 지도를 다시 열면 답을 받지 못한 것을 다시 보낸다. */
export function useArgosMap(onSpot: (at: number[]) => void) {
  const frame = useRef<HTMLIFrameElement>(null), waiting = useRef(new Map<number, { question: Question; done: (found: Found) => void }>()), last = useRef(0), pressed = useRef(onSpot), live = useRef(false), picking = useRef(false), view = useRef<View>(undefined)
  const [ready, setReady] = useState(false), [opened, setOpened] = useState(0)
  const send = useCallback((message: object) => frame.current?.contentWindow?.postMessage(message, location.origin), [])
  useEffect(() => { pressed.current = onSpot }, [onSpot])
  useEffect(() => {
    const listen = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return
      const data = event.data as { type?: string; seq?: number; at?: number[]; found?: Found }
      if (data.type === 'lq-argos/ready') {
        live.current = true
        setReady(true)
        if (view.current) send({ type: 'lq-argos/show', ...view.current })
        if (picking.current) send({ type: 'lq-argos/pick', on: true })
        for (const [seq, { question }] of waiting.current) send({ type: 'lq-argos/ask', seq, ...question })
      } else if (data.type === 'lq-argos/spot' && data.at) {
        picking.current = false
        pressed.current(data.at)
      } else if (data.type === 'lq-argos/found' && data.seq !== undefined && data.found) {
        waiting.current.get(data.seq)?.done(data.found)
        waiting.current.delete(data.seq)
      }
    }
    window.addEventListener('message', listen)
    return () => window.removeEventListener('message', listen)
  }, [send])
  return {
    frame, ready, opened,
    ask: useCallback((question: Question) => new Promise<Found>(done => {
      const seq = last.current += 1
      waiting.current.set(seq, { question, done })
      if (live.current) send({ type: 'lq-argos/ask', seq, ...question })
    }), [send]),
    pick: useCallback((on: boolean) => {
      picking.current = on
      if (live.current) send({ type: 'lq-argos/pick', on })
    }, [send]),
    /** 새 장소와, 고른 코스의 길이나 자리 하나를 보인다. 지도가 열리기 전이면 열린 뒤에 보인다. */
    show: useCallback((next: View) => {
      view.current = next
      if (live.current) send({ type: 'lq-argos/show', ...next })
    }, [send]),
    reopen: () => { live.current = false; setReady(false); setOpened(opened + 1) },
  }
}
export type ArgosMapHandle = ReturnType<typeof useArgosMap>
