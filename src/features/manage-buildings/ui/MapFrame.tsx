'use client'

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { Camera, Settings } from '../contract'

export interface MapHandle { look: (camera: Camera) => void; pick: (on: boolean) => void }

/** The 3D map with the editor bridge (`editor=1`). Messages go only to this page's own origin. */
export const MapFrame = forwardRef<MapHandle, {
  itemKey: string; point: [number, number] | null; settings: Settings | null; onPicked: (key: string, tile?: string) => void }>(function MapFrame({ itemKey, point, settings, onPicked }, handle) {
  const frame = useRef<HTMLIFrameElement>(null)
  const seq = useRef(0)
  const [ready, setReady] = useState(false)
  const [drawn, setDrawn] = useState('')
  const send = (message: object) => frame.current?.contentWindow?.postMessage(message, location.origin)

  useImperativeHandle(handle, () => ({
    look: camera => send({ type: 'lq-buildings/look', key: itemKey, camera }),
    pick: on => send({ type: 'lq-buildings/pick', on }),
  }))

  useEffect(() => {
    const listen = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return
      const data = event.data as { type?: string; key?: string; tile?: string; seq?: number; use?: { kind?: string; fallback?: string | null } }
      if (data.type === 'lq-buildings/ready') setReady(true)
      else if (data.type === 'lq-buildings/picked' && data.key) onPicked(data.key, typeof data.tile === 'string' ? data.tile : undefined)
      else if (data.type === 'lq-buildings/drawn' && data.seq === seq.current) {
        const use = data.use
        setDrawn(use ? `지도에 그렸습니다 · ${use.kind === 'model' ? '전용 모형' : use.kind === 'settings' ? '설정' : '자동'}${use.fallback ? ' · 일반 건물로 대신 그림' : ''}` : '지도에 그리지 못했습니다')
      }
    }
    window.addEventListener('message', listen)
    return () => window.removeEventListener('message', listen)
  }, [onPicked])

  useEffect(() => {
    if (!ready) return
    const timer = setTimeout(() => { seq.current += 1; send({ type: 'lq-buildings/draft', key: itemKey, settings, seq: seq.current }) }, 120)
    return () => clearTimeout(timer)
  }, [ready, itemKey, settings]) // eslint-disable-line react-hooks/exhaustive-deps

  const source = `/game-map/?city=seoul&view=3d&editor=1` + (point ? `&spot=${point[0]},${point[1]}` : '')
  return <div className="bld-map">
    <iframe ref={frame} src={source} title="건물 지도" allow="fullscreen" />
    <p className="bld-map-state" role="status">{ready ? drawn || '지도가 열렸습니다.' : '지도를 여는 중'}</p>
  </div>
})
