'use client'

import { useState } from 'react'

const width = 1080, gap = 12, columns = 3

function load(src: string) {
  return new Promise<HTMLImageElement | null>(resolve => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = src
  })
}

function cover(context: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight), sw = w / scale, sh = h / scale
  context.drawImage(image, (image.naturalWidth - sw) / 2, (image.naturalHeight - sh) / 2, sw, sh, x, y, w, h)
}

/** Draws the finished course with the participant's own photos. The picture is made on this phone and shared only from here. */
async function draw(title: string, summary: string, map: string, spots: [number, number][], pictures: string[]) {
  const [head, ...photos] = await Promise.all([map, ...pictures].map(load))
  const side = (width - gap * (columns + 1)) / columns, tall = side * 0.75, rows = Math.ceil(photos.length / columns)
  const canvas = document.createElement('canvas')
  canvas.width = width
  const top = head ? width * head.naturalHeight / head.naturalWidth : 0
  canvas.height = top + 210 + rows * (tall + gap) + 90
  const context = canvas.getContext('2d')!
  const type = (size: number, weight: number) => { context.font = `${weight} ${size}px "Noto Sans KR", "Apple SD Gothic Neo", sans-serif` }
  context.fillStyle = '#172c31'
  context.fillRect(0, 0, width, canvas.height)
  if (head) {
    context.imageSmoothingEnabled = false
    context.drawImage(head, 0, 0, width, top)
    context.imageSmoothingEnabled = true
    context.lineWidth = 8
    context.strokeStyle = '#172c31'
    for (const [left, down] of spots) {
      const x = left / 100 * width, y = down / 100 * top
      context.beginPath()
      for (const [dx, dy] of [[0, -32], [32, 0], [0, 32], [-32, 0]]) context.lineTo(x + dx, y + dy)
      context.closePath()
      context.fillStyle = '#3f9a63'
      context.fill()
      context.stroke()
    }
  }
  context.fillStyle = '#fac84d'
  type(68, 800)
  context.fillText(title, 40, top + 100, width - 80)
  context.fillStyle = '#f6f9f6'
  type(36, 500)
  context.fillText(summary, 40, top + 165, width - 80)
  photos.forEach((photo, index) => photo && cover(context, photo,
    gap + index % columns * (side + gap), top + 210 + Math.floor(index / columns) * (tall + gap), side, tall))
  type(32, 800)
  context.fillText('LocationQuest', 40, canvas.height - 32)
  type(22, 500)
  context.textAlign = 'right'
  context.fillText('지도 자료 경기도 광주시 · © OpenStreetMap · ESA WorldCover · Copernicus', width - 40, canvas.height - 34)
  return new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.88))
}

export function FinishCard({ title, summary, map, spots, pictures }: { title: string; summary: string; map: string; spots: [number, number][]; pictures: string[] }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  return <>
    <button type="button" className="wide" disabled={busy} onClick={async () => {
      setBusy(true)
      setMessage('')
      try {
        const blob = await draw(title, summary, map, spots, pictures)
        if (!blob) throw new Error()
        const file = new File([blob], 'locationquest.jpg', { type: 'image/jpeg' })
        if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] })
        else {
          const link = document.createElement('a')
          link.href = URL.createObjectURL(file)
          link.download = file.name
          link.click()
          setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
        }
      } catch (error) {
        if ((error as Error).name !== 'AbortError') setMessage('완주 카드를 만들지 못했습니다. 다시 누르세요.')
      } finally {
        setBusy(false)
      }
    }}>{busy ? '완주 카드 만드는 중' : '완주 카드 만들기'}</button>
    {message && <p role="status">{message}</p>}
  </>
}
