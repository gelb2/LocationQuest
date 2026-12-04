import { durationLabel } from '@/shared/ui/quest-time'
import type { Runner } from './server/race-repository'

/** Friends on one course. The time since the first mission says something from the second place on. */
export function Race({ runners, places }: { runners: Runner[]; places: number }) {
  return <ol className="ranking race">{runners.map(({ name, me, finds }, index) => <li key={index} className={me ? 'me' : undefined}>
    <span>{name}{me && ' (나)'}</span>
    <strong>{finds.length > 1 ? `${finds.length}곳 · ${durationLabel(finds.at(-1)!)}` : finds.length ? '1곳' : '시작 전'}</strong>
    <progress max={places || 1} value={finds.length} aria-label={name + ' 진행'} />
  </li>)}</ol>
}

/** How the newest find compares with the friend closest in time. */
export function raceGap(runners: Runner[]) {
  const mine = runners.find(runner => runner.me)?.finds ?? [], at = mine.length - 1
  const others = runners.filter(runner => !runner.me && runner.finds.length > 0)
  if (at < 1 || !others.length) return
  const away = (runner: Runner) => Math.abs((runner.finds[at] ?? Infinity) - mine[at])
  const friend = others.reduce((closest, runner) => away(runner) < away(closest) ? runner : closest)
  if (friend.finds.length <= at) return `${friend.name}보다 ${mine.length - friend.finds.length}곳 앞섭니다.`
  const gap = friend.finds[at] - mine[at]
  return gap ? `${mine.length}번째 장소까지 ${friend.name}보다 ${durationLabel(Math.abs(gap))} ${gap > 0 ? '빠릅니다' : '늦습니다'}.` : undefined
}
