// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 치트 빌드에서는 전체 순회와 일반 빌드의 순회를 번갈아 잰다.
import { walked } from '../../battle/batch.js';
import { watched } from '../../battle/cut.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:idle-lists');

export function openIdleLists({ count }) {
  walked.full = watched.full = true;
  function clear() { walked.entries = watched.slots = undefined; }
  const skipped = size => { if (size) count(size); };
  return {
    has: () => true,
    start() {
      walked.full = watched.full = false;
      walked.entries = watched.slots = skipped;
      return () => { clear(); walked.full = watched.full = true; };
    },
    close() { clear(); walked.full = watched.full = false; },
  };
}
