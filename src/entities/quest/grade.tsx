const grades = [[1, '새내기'], [5, '골목 탐험가'], [15, '동네 길잡이'], [35, '광주 길잡이'], [70, '광주 토박이']] as const

/** The title for the number of places found, and what the next one takes. */
export function Grade({ done, fresh }: { done: number; fresh?: boolean }) {
  const index = grades.findLastIndex(([from]) => done >= from), next = grades[index + 1]
  if (index < 0) return null
  const [from, title] = grades[index]
  if (fresh && from === done) return <p className="grade reached">새 등급<strong>{title}</strong></p>
  return <div className="grade">
    <p><strong>{title}</strong>{next ? ` · ${next[1]}까지 ${next[0] - done}곳` : ''}</p>
    {next && <progress max={next[0] - from} value={done - from} aria-label={next[1] + '까지 진행'} />}
  </div>
}
