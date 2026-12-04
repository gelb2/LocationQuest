import type { RankingEntry } from './server/ranking-repository'

/** Places found, with earlier finishers first on a tie. */
export function Ranking({ entries }: { entries: RankingEntry[] }) {
  if (!entries.length) return <p>아직 찾은 사람이 없습니다.</p>
  return <ol className="ranking">{entries.map(entry => <li key={entry.rank + entry.name} className={entry.me ? 'me' : undefined} value={entry.rank}>
    <span className="place-no">{entry.rank}</span><span>{entry.name}{entry.me && ' (나)'}</span><strong>{entry.done}곳</strong>
  </li>)}</ol>
}
