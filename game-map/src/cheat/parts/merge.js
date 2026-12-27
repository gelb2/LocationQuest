// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 치트 창구의 조각을 하나로 합친다. 이름이 겹치면 뒤의 것이 앞의 것을 말없이 덮으므로 여는 자리에서 멈춘다.
(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:merge');

/** 읽을 때마다 새로 셈하는 속성(get)도 그대로 옮긴다. */
export function mergeParts(...parts) {
  const all = {}, twice = [];
  for (const part of parts) for (const [name, one] of Object.entries(Object.getOwnPropertyDescriptors(part))) { if (Object.hasOwn(all, name)) twice.push(name); all[name] = one; }
  if (twice.length) throw new Error('치트 창구의 이름이 겹친다: ' + twice.join(', '));
  return Object.defineProperties({}, all);
}
