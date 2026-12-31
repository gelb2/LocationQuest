// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 무엇을 어떤 차례로 끌지 짠다. 게임을 부르지 않는다. 씨앗이 같으면 차례도 같다.
(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:plan');

/** 씨앗으로 고정한 난수. */
export function dice(seed) {
  let state = seed >>> 0;
  return () => { state = state + 0x6d2b79f5 >>> 0; let t = Math.imul(state ^ state >>> 15, 1 | state); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export function shuffled(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const k = Math.floor(random() * (i + 1)); [out[i], out[k]] = [out[k], out[i]]; }
  return out;
}

/** `sizes` 의 크기대로 묶음을 만든다. 적게 나온 것부터 고르고, 그 안에서는 앞서 함께 꺼진 적이 적은 것을 고른다. */
function drawOnce(ids, sizes, random) {
  const times = new Map(ids.map(id => [id, 0])), met = new Map(), pair = (a, b) => a < b ? a + '|' + b : b + '|' + a, sets = [];
  for (const size of sizes) {
    const set = [];
    while (set.length < size) {
      let best = [], least = Infinity;
      for (const id of ids) {
        if (set.includes(id)) continue;
        const score = times.get(id) * 1000 + set.reduce((n, other) => n + (met.get(pair(id, other)) ?? 0), 0);
        if (score < least) { least = score; best = [id]; } else if (score === least) best.push(id);
      }
      const pick = best[Math.floor(random() * best.length)];
      for (const other of set) met.set(pair(pick, other), (met.get(pair(pick, other)) ?? 0) + 1);
      times.set(pick, times.get(pick) + 1);
      set.push(pick);
    }
    sets.push(ids.filter(id => set.includes(id)));
  }
  const together = [...met.values()];
  return { sets, score: Math.max(0, ...together) * 1000 + together.reduce((n, each) => n + each * each, 0) };
}
/** 둘씩, 셋씩 끄는 묶음. 항목마다 나오는 수가 같거나 하나 차이이고, 두 항목이 늘 함께 꺼지지 않는다. 항목이 적으면 다 끄는 묶음이 되지 않게 크기를 줄인다. */
export function mixes(ids, seed, { pairs = ids.length, triples = ids.length } = {}) {
  const random = dice(seed), sizes = [...ids.length > 2 ? Array(pairs).fill(2) : [], ...ids.length > 3 ? Array(triples).fill(3) : []];
  let best = { sets: [], score: Infinity };
  for (let i = 0; i < 60 && sizes.length; i++) { const made = drawOnce(ids, sizes, random); if (made.score < best.score) best = made; }
  return best.sets;
}

const base = () => ({ kind: 'base', off: [] });
/** 한 바퀴의 구간. 모두 켠 구간을 처음과 끝, 그 사이 `every` 구간마다 둔다. `whole` 이면 모두 끈 구간을, `adding` 이면 그 구간과 함께 모두 끄고 하나만 켠 구간을 더한다. */
export function lap(ids, seed, { every = 8, whole = true, adding = false, pairs, triples } = {}) {
  const random = dice(seed ^ 0x51ed27), rows = shuffled([...ids.map(id => ({ kind: 'one', off: [id] })), ...mixes(ids, seed, { pairs, triples }).map(off => ({ kind: 'mix', off })), ...adding && ids.length > 1 ? ids.map(id => ({ kind: 'add', on: id, off: ids.filter(other => other !== id) })) : []], random);
  if ((whole || adding) && ids.length > 1) rows.splice(rows.length >> 1, 0, { kind: 'all', off: [...ids] });
  const parts = Math.max(1, Math.round(rows.length / every)), out = [base()];
  for (let i = 0; i < parts; i++) out.push(...rows.slice(Math.round(rows.length * i / parts), Math.round(rows.length * (i + 1) / parts)), base());
  return out;
}
/** 정순 한 바퀴와 그 차례를 뒤집은 한 바퀴. 열로 한쪽으로 밀리는 몫이 두 바퀴에서 서로 지워진다. */
export function laps(ids, seed, options) {
  const first = lap(ids, seed, options);
  return [first.map(each => ({ ...each, lap: 1 })), first.toReversed().map(each => ({ ...each, lap: 2 }))];
}
/** 신뢰구간이 넓은 항목만 한 번씩 더 끈다. 켠 구간을 셋마다 끼운다. */
export function more(ids, seed, round) {
  const list = shuffled(ids, dice(seed + round * 7919));
  return list.flatMap((id, i) => [...i % 3 ? [] : [base()], { kind: 'more', off: [id] }]).map(each => ({ ...each, lap: 2 + round }));
}
