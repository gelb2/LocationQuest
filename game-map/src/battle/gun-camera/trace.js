// 정본: [표적과 건카메라](../../../../design/BATTLE-CANON.md#표적과-건카메라)
// 검사용 기록(주소의 debug). 켜지 않으면 아무 일도 하지 않는다.
import { field } from '../../../../game-mode/src/field/hook.js';

const silent = { asked() {}, changed() {}, shown() {}, dispose() {} };

export function gunTrace(view, debug) {
  if (!debug) return silent;
  const history = [], groundRequests = { inside: 0, outside: 0 }, receipt = { view, history, groundRequests, shown: false };
  field.gun = receipt;
  return {
    asked(outside) { groundRequests[outside ? 'outside' : 'inside']++; },
    changed(now) {
      if (history.length) history.at(-1).end ??= now;
      if (view.target) history.push({ id: view.target.id, source: view.source, rank: view.rank, start: now });
    },
    shown(on) { receipt.shown = on; },
    dispose() { delete field.gun; },
  };
}
