// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 한 장의 스크립트를 일마다 나눠 잰다. 게임이 이름으로 부르는 함수를 재는 동안만 감싸고 되돌린다. 게임의 코드에는 시계를 넣지 않는다.

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:shares');

export function openShares(jobs, { cost = () => globalThis.__battle?.cost?.argos, now = () => performance.now(), foes } = {}) {
  let undo = [], spent, stack, frames;
  function timed(name, plain) {
    return function (...args) {
      const from = now(), own = { inside: 0 };
      stack.push(own);
      try { return plain.apply(this, args); } finally {
        const took = now() - from;
        stack.pop();
        if (stack.length) stack.at(-1).inside += took;
        spent[name] = (spent[name] ?? 0) + took - own.inside;
      }
    };
  }
  function wrap(name, owner, key, make = plain => timed(name, plain)) {
    if (typeof owner[key] !== 'function') return;
    const own = Object.hasOwn(owner, key), plain = owner[key];
    owner[key] = make(plain);
    undo.push(() => { if (own) owner[key] = plain; else delete owner[key]; });
  }
  function stop() {
    for (const back of undo.toReversed()) back();
    undo = [];
    const out = Object.fromEntries(Object.entries(spent ?? {}).map(([name, ms]) => [name, Math.round(ms / Math.max(1, frames) * 1000) / 1000]));
    spent = undefined;
    return out;
  }
  return {
    start() {
      if (undo.length) stop();
      spent = {}; stack = []; frames = 0;
      for (const [name, owner, keys] of jobs) for (const key of keys) wrap(name, owner, key);
      // 적을 옮기고 겨누고 쏘게 하는 한 걸음은 적의 목록을 도는 forEach 안에 있다(acts.js 의 foeStep 과 같은 자리).
      wrap('적의 걸음', foes, 'forEach', plain => { const mine = timed('적의 걸음', plain); return function (each, self) { return (String(each).includes('hpGroup') ? mine : plain).call(this, each, self); }; });
      // 로그와 HUD 의 시간은 게임이 debug 에서 직접 잰다. 걸음의 나머지에서 빼서 따로 적는다.
      const step = jobs.find(([, , keys]) => keys[0] === 'step' && keys.length === 1);
      if (step) wrap(step[0], step[1], 'step', plain => function (...args) {
        try { return plain.apply(this, args); } finally { frames++; const hud = cost(); if (hud > 0) { spent['로그와 HUD'] = (spent['로그와 HUD'] ?? 0) + hud; spent[step[0]] -= hud; } }
      });
    },
    /** 되돌리고, 일마다 한 장에 든 ms 를 준다. */
    stop,
  };
}
