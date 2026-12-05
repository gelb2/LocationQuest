import { Icon } from '@/shared/ui/Icon'

const grades = [[1, '새내기', 'walk'], [5, '골목 탐험가', 'place'], [15, '동네 길잡이', 'flag'], [35, '광주 길잡이', 'hill'], [70, '광주 토박이', 'star']] as const

/** True when `done` places is exactly where a new title begins. */
export const newGrade = (done: number) => grades.some(([from]) => from === done)

/** The title for the number of places found, and what the next one takes. */
export function Grade({ done, fresh }: { done: number; fresh?: boolean }) {
  const index = grades.findLastIndex(([from]) => done >= from), next = grades[index + 1]
  if (index < 0) return null
  const [from, title, icon] = grades[index], emblem = <i className="pin emblem"><Icon name={icon} /></i>
  if (fresh && from === done) return <div className="grade reached">{emblem}<p>새 등급<strong>{title}</strong></p></div>
  return <div className="grade">{emblem}<div>
    <p><strong>{title}</strong>{next ? `${next[1]}까지 ${next[0] - done}곳` : ''}</p>
    {next && <progress max={next[0] - from} value={done - from} aria-label={next[1] + '까지 진행'} />}
  </div></div>
}
