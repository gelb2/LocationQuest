import { formatQuestTime } from '@/shared/ui/quest-time'
import { ChangeDecision } from './ChangeDecision'
import { decisions, type Decision } from './decision'

type Decided = { version: number; changeTo: 'approved' | 'failed' | null; history: { decision: Decision; reason: string; reviewer: string; at: string }[] }

/** Every decision on one photo, oldest first, and the form that turns the last one around. `owner` keeps what that form typed. */
export function DecisionHistory({ id, item, owner }: { id: string; item: Decided; owner: string }) {
  return <>
    <h2>판정 이력</h2>
    <ol className="rows">{item.history.map(entry => <li key={entry.at}>
      <span><strong>{decisions[entry.decision]}</strong> · {entry.reviewer} · {formatQuestTime(entry.at)}<br />{entry.reason}</span>
    </li>)}</ol>
    {item.changeTo && <ChangeDecision key={item.version} id={id} version={item.version} to={item.changeTo} owner={owner} />}
  </>
}
