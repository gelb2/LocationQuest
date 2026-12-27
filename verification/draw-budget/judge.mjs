// 정본: [새 그래픽을 넣는 조건](../../design/RENDERING-STRATEGY-CANON.md#새-그래픽을-넣는-조건)
/** 같은 판을 다시 세어도 움직이는 자동차와 나무 때문에 이만큼은 다르다. 늘려도 되는 몫이 아니라 같은 값으로 보는 폭이다. */
export const same = .02;

export const total = kinds => Object.values(kinds).reduce((sum, row) => ({ triangles: sum.triangles + row.triangles, calls: sum.calls + row.calls }), { triangles: 0, calls: 0 });

/** 운영판보다 늘어난 자리와, 거기서 가장 많이 늘어난 종류 다섯. */
export function grown(production, now) {
  const found = [];
  for (const [view, kinds] of Object.entries(production)) {
    if (!now[view]) { found.push({ view, missing: true }); continue; }
    const before = total(kinds), after = total(now[view]);
    const over = ['triangles', 'calls'].filter(value => after[value] > before[value] * (1 + same));
    if (!over.length) continue;
    const more = kind => (now[view][kind]?.[over[0]] ?? 0) - (kinds[kind]?.[over[0]] ?? 0);
    const kindsUp = [...new Set([...Object.keys(kinds), ...Object.keys(now[view])])].filter(kind => more(kind) > 0).sort((a, b) => more(b) - more(a)).slice(0, 5);
    found.push({ view, over, before, after, kinds: kindsUp.map(kind => ({ kind, more: more(kind) })) });
  }
  return found;
}

/** 새 기준. 줄어든 자리는 줄어든 값으로, 나머지는 앞의 값으로 적는다. 기준은 오르지 않는다. */
export function lowered(production, now) {
  return Object.fromEntries(Object.keys({ ...production, ...now }).map(view => {
    if (!production[view]) return [view, now[view]];
    if (!now[view]) return [view, production[view]];
    const before = total(production[view]), after = total(now[view]);
    return [view, after.triangles <= before.triangles && after.calls <= before.calls ? now[view] : production[view]];
  }));
}
