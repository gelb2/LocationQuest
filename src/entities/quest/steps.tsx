import type { ReactNode } from 'react'

/** One diamond for every place of the course. No data imports, so the course picker draws it in the browser too. */
export function Steps({ name, done, places, children }: { name: string; done: number; places: number; children?: ReactNode }) {
  return <div className="steps-done">
    <p>{children ?? `장소 ${places}곳 중 ${done}곳 찾음`}</p>
    <progress max={places || 1} value={done} aria-label={name + ' 진행'} />
    <div aria-hidden="true">
      {Array.from({ length: Math.min(places, 24) }, (_, index) => <i key={index} className={index < done ? 'on' : undefined} />)}
    </div>
  </div>
}
