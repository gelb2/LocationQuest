// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 게임은 한 장마다 묶음에 맡긴 물체를 멈춘 잔해까지 모두 훑고(battle/batch.js 의 `sync`), 절단 조각의 자리 1,164칸을 빈 칸까지 모두 살핀다(battle/cut.js 의 `restCuts`).
// 켜면 움직이는 물체와 쓰는 칸만 훑는다. 멈춘 묶음에 더하거나 뺀 것이 있는 장에는 게임처럼 모두 훑으므로 적는 값과 차례가 같다.
import { walked } from '../../battle/batch.js';
import { watched } from '../../battle/cut.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:idle-lists');

export function openIdleLists({ count }) {
  const books = new Map(), pools = new Map();
  /** 움직이는 물체만 따로 적은 표. 게임이 표에 넣고 뺄 때 함께 고치므로 차례는 게임의 표와 같다. */
  function bookOf(roots) {
    if (books.has(roots)) return books.get(roots);
    const live = new Map(), { set, delete: drop } = Map.prototype;
    for (const [root, entry] of roots) if (!entry.still) live.set(root, entry);
    roots.set = (root, entry) => { if (entry.still) live.delete(root); else live.set(root, entry); return set.call(roots, root, entry); };
    roots.delete = root => { live.delete(root); return drop.call(roots, root); };
    books.set(roots, live);
    return live;
  }
  function entries(roots, sets) {
    const live = bookOf(roots);
    for (const { still, dirty } of sets.values()) if (still && dirty) return;
    count(roots.size - live.size);
    return live.values();
  }
  /** 지금 쓰는 칸과, 앞 장까지 쓰다가 돌려준 칸. 돌려준 칸은 한 번 더 살펴야 게임이 멈춘 표시를 지운다. */
  function slots(pool) {
    const { items, first, next, prev } = pool;
    let kept = pools.get(pool);
    const whole = !kept;
    if (whole) pools.set(pool, kept = { now: [], then: [], list: [] });
    const { now: then, then: now, list } = kept;
    let n = 0, m = 0;
    for (let i = first; i !== -1; i = next[i]) { now[n++] = i; list[m++] = items[i]; }
    for (let k = 0; k < then.length; k++) if (prev[then[k]] === -2) list[m++] = items[then[k]];
    now.length = n; list.length = m;
    kept.now = now; kept.then = then;
    // 켠 뒤 첫 장은 모두 살핀다. 켜기 직전에 돌려준 칸이 있다.
    if (whole) return items;
    count(items.length - m);
    return list;
  }
  return {
    has: () => true,
    start() {
      walked.entries = entries; watched.slots = slots;
      return () => {
        walked.entries = watched.slots = undefined;
        for (const roots of books.keys()) { delete roots.set; delete roots.delete; }
        books.clear(); pools.clear();
      };
    },
  };
}
