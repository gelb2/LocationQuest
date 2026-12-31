// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해)
// 거리 단계를 바꾸는 스위치의 셈을 표로 적는다. 단계가 한꺼번에 바뀌면 0.25초 동안 앞 단계와 새 단계를 함께 그린다.
const cell = value => value ?? '—', tenth = value => Math.round(value * 10) / 10;
/** 구간마다의 값을 장의 수만큼 무겁게 더한다. */
const over = (list, count, value) => { const frames = list.reduce((sum, each) => sum + count(each), 0); return frames ? tenth(list.reduce((sum, each) => sum + (value(each) ?? 0) * count(each), 0) / frames) : null; };

/** 적과 잔해, 호위전차의 단계를 바꾸는 항목(gate/lod-acts.js). */
const steps = /^(?:units|enemies|wrecks|escorts)\.(?:eye|lowest|half|card)$/;

/** `rows` 는 잰 항목이다. 단계를 바꾸는 항목을 재지 않았거나 셈이 없는 옛 결과에는 줄이 없다. */
export function lodLines(spans, rows) {
  const lines = [], add = (name, list) => {
    if (!list.length) return;
    const sum = value => list.reduce((all, each) => all + value(each), 0), twice = ({ twice: { frames } }) => frames, plain = ({ plain: { frames } }) => frames, whole = each => twice(each) + plain(each);
    const shares = kind => [0, 1, 2].map(i => cell(over(list, whole, ({ levels }) => levels[kind][i]))).join(' / '), most = key => Math.max(...list.map(({ twice: each }) => each[key]));
    lines.push(`| ${name} | ${sum(({ changed }) => changed.enemies)} · ${sum(({ changed }) => changed.wrecks)} | ${sum(twice)} / ${sum(whole)} | ${cell(over(list, twice, each => each.twice.meshes))} (${most('most')}) | ${cell(over(list, twice, each => each.twice.calls))} (${most('callsMost')}) | ${cell(over(list, plain, each => each.plain.calls))} | ${shares('enemies')} | ${shares('wrecks')} | ${['enemies', 'wrecks', 'escorts'].map(kind => cell(over(list, whole, ({ cards }) => cards?.[kind]))).join(' · ')} |`);
  };
  const told = test => spans.filter(span => span.counts?.lod && test(span)).map(({ counts }) => counts.lod);
  add('모두 켬', told(({ kind }) => kind === 'base'));
  for (const { id, no = id, name } of rows) if (steps.test(id)) add(`${no} ${name}`, told(({ kind, off }) => ['one', 'more'].includes(kind) && off[0] === id));
  const early = told(({ kind, off }) => ['one', 'more'].includes(kind) && off[0] === 'solid.first'), first = early.length ? ['', `건물의 깊이에 먼저 적은 트리스(\`solid.first\`)는 한 장 평균 ${cell(over(early, ({ twice, plain }) => twice.frames + plain.frames, each => each.first))}개다.`] : [];
  return lines.length > 1 ? ['', '적의 거리 단계(LOD). 단계가 바뀌면 0.25초 동안 두 벌을 그린다.', '', '| 항목 | 바뀐 적 · 잔해 | 두 벌로 그린 장 / 모든 장 | 겹쳐 그린 조각 평균 (최대) | 그 장의 드로우콜 평균 (최대) | 나머지 장의 드로우콜 | 적의 단계 자세함 / 중간 / 단순 | 잔해의 단계 자세함 / 중간 / 단순 | 그림 한 장으로 바꾼 적 · 잔해 · 호위전차 |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |', ...lines, ...first] : first;
}
