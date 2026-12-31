// 정본: [지도 전투](../../../../design/BATTLE-CANON.md#피격과-격파)
// 방송이 이름을 부르면 답한다. 답은 읽을 때까지 남겨 두고, 이어하기에서 마저 읽는다.
import { argosCopy } from '../copy/argos.js';
import { aside } from './phrases.js';

export function nameReplies(state, persist, log) {
  function reply(call) {
    const index = Math.min(call, argosCopy().replies.length - 1);
    return aside(() => [argosCopy().replies[index] ?? ''], { urgent: true, irregular: index >= 2, read() { state.repliesDue--; persist(); } });
  }
  function answer(item) {
    if (item.nameReplied || !item.callsArgos) return false;
    item.nameReplied = true;
    log.read(reply(state.nameCalls));
    state.repliesDue++;
    if (state.nameCalls < Number.MAX_SAFE_INTEGER) state.nameCalls++;
    return true;
  }
  return {
    answer,
    /** 답하지 못한 것을 다시 올린다. */
    resume() { for (let call = state.nameCalls - state.repliesDue; call < state.nameCalls; call++) log.push(reply(call)); },
    clear() { state.repliesDue = 0; },
  };
}
