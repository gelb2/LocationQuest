// 정본: [성능 예산과 시뮬레이터 회차](../../design/RENDERING-STRATEGY-CANON.md#성능-예산과-시뮬레이터-회차)
// 전투 한 바퀴의 여섯 구간마다 한 장의 드로우콜과 트리스를 예산의 항목으로 나눠 세고 상한과 견준다. 상한은 test-gate/budget.mjs 에만 있다.
import { items, mac, phone, redrawn } from '../test-gate/budget.mjs';
import { kindOf, nameOf, seenThrough } from './judge.mjs';
import { trianglesOf } from './shots.mjs';

/** 예산의 항목마다 거기에 드는 종류. 그림자를 그리는 장은 무엇의 그림자든 '그림자' 한 항목이다. */
const members = {
  floor: ['player', 'mark'],
  walls: ['wall', 'roof', 'ruin', 'trim', 'landmark', 'gate', 'wallGuard', 'wallFrame', 'wallRail', 'wallHood', 'wallUnit', 'wallPipe', 'roofRoom', 'roofPiece', 'roofFan'],
  enemies: ['enemy', 'wreck'],
  effects: ['blast', 'crack', 'rod', 'salvo', 'missile', 'as03', 'splash'],
  ground: ['ground', 'bridge', 'rail', 'deck', 'sleeper'],
  escort: ['escort', 'container'],
  far: ['ridge', 'sky'],
  props: ['tree', 'felledTree', 'grass', 'parkPiece', 'sign', 'airship', 'parkedCar', 'crushedCar', 'movingCar', 'busStop', 'lamp', 'fallenLamp', 'fence', 'streetPiece', 'wire', 'bird', 'jet', 'train', 'boat'],
  water: ['water'],
};
export const itemOf = Object.fromEntries(Object.entries(members).flatMap(([item, kinds]) => kinds.map(kind => [kind, item])));

/** 그림자를 넷으로 나눈 이름과 거기에 드는 항목. 나머지는 폭발과 미사일, 항목을 모르는 것이다. */
export const casts = ['서 있는 것(벽, 지붕, 나무, 소품)', '적과 잔해', '내 전차와 호위전차', '나머지'];
const castOf = { walls: casts[0], props: casts[0], ground: casts[0], water: casts[0], far: casts[0], enemies: casts[1], floor: casts[2], escort: casts[2] };
/** 멈춘 유닛의 그림자를 모아 그리는 묶음(battle/unit-draw.js)은 잔해다. */
const castFor = (object, kind) => /^Unit shadows (still|new) /.test(object.name) ? casts[1] : castOf[itemOf[kind]] ?? casts[3];

/** 명령 하나의 항목. `step` 은 그 명령을 보낸 일(물의 거울, 화면 합치기, 건카메라)이고 `scene` 은 지도의 장면이다. */
export function itemFor({ object, material, cast, step, root }, { scene, born }) {
  if (cast) return 'shadow';
  if (root !== scene || step !== 'film') return step;
  // 먼 건물과 먼 땅은 어느 종류를 맡았든 먼 배경의 몫이다.
  if (/^Far /.test(object.name)) return 'far';
  return itemOf[kindOf(object, born, material)?.kind];
}

const none = () => ({ calls: 0, triangles: 0 }), put = (sum, draw) => { sum.calls++; sum.triangles += trianglesOf(draw); };
/** 한 장의 명령을 항목마다 `{ calls, triangles }` 로 센다. 항목을 모르는 것은 'unknown' 이고 만든 자리를 함께 적는다. 가린 데서만 보이는 재질은 제 항목에 더하고 `through` 에도 한 번 더 적는다. */
export function tally(draws, about) {
  const sums = {};
  for (const draw of draws) {
    const item = itemFor(draw, about), sum = sums[item ?? 'unknown'] ??= { ...none(), names: new Set() };
    if (item === 'shadow') continue;
    put(sum, draw);
    if (seenThrough(draw)) put(sums.through ??= none(), draw);
    if (!item) sum.names.add(nameOf(draw.object, about.born));
  }
  delete sums.shadow;
  return sums;
}
/** 한 장의 그림자. `parts` 는 넷으로 나눈 것이고, `names` 는 서 있는 것이 이름마다 보낸 드로우콜이고, `again` 은 서 있는 것의 그림자를 지도의 장면에서 통째로 다시 그린 장인지, `patched` 는 부서진 자리의 네모만 다시 그린 장인지다. */
export function shadowOf(draws, { scene, born }) {
  const cast = draws.filter(draw => draw.cast), sum = { ...none(), again: cast.some(({ root, patch }) => root === scene && !patch), patched: cast.some(({ patch }) => patch), parts: Object.fromEntries(casts.map(name => [name, none()])), names: new Map() };
  for (const draw of cast) {
    const group = castFor(draw.object, kindOf(draw.object, born, draw.material)?.kind), name = nameOf(draw.object, born);
    put(sum, draw); put(sum.parts[group], draw);
    if (group === casts[0]) sum.names.set(name, (sum.names.get(name) ?? 0) + 1);
  }
  return sum;
}

const counted = [['calls', '드로우콜'], ['triangles', '트리스']];
const mean = (list, pick) => { const sum = none(); for (const each of list) for (const [key] of counted) sum[key] += pick(each)?.[key] ?? 0; for (const [key] of counted) sum[key] /= list.length || 1; return sum; };
/** 서 있는 것 가운데 드로우콜이 가장 많은 메시와 한 장의 평균. */
const mostOf = list => { const all = new Map(); for (const { names } of list) for (const [name, calls] of names) all.set(name, (all.get(name) ?? 0) + calls); const [name, calls] = [...all].sort((a, b) => b[1] - a[1])[0] ?? []; return name && `${name} ${Math.round(calls / list.length)}`; };
const meanShadow = list => ({ ...mean(list, each => each), frames: list.length, most: mostOf(list), parts: Object.fromEntries(casts.map(name => [name, mean(list, ({ parts }) => parts[name])])) });
/** 구간마다의 평균. `frames` 는 한 바퀴의 모든 장 `{ phase, shadow, sums }` 이고, `sums`(tally 의 답)는 화면까지 센 장에만 있다. 그림자 줄은 서 있는 것의 그림자를 통째로 다시 그리지 않은 장의 평균이고, 통째로 다시 그린 장은 `again` 에 따로 둔다. 네모만 다시 그린 장은 그림자 줄에 들고, 그 장들만의 평균을 `patched` 에 한 번 더 적는다. 치트빌드(cheat/gate/meter.js)와 같은 셈이다. */
export function averages(frames) {
  return [...Map.groupBy(frames, ({ phase }) => phase)].map(([phase, own]) => {
    const seen = own.filter(({ sums }) => sums), shadows = own.map(({ shadow }) => shadow), row = { phase, whole: none(), parts: {}, strange: new Set(seen.flatMap(({ sums: { unknown } }) => [...unknown?.names ?? []])), frames: own.length };
    row.through = mean(seen, ({ sums }) => sums.through);
    row.shadow = meanShadow(shadows.filter(({ again }) => !again));
    row.again = meanShadow(shadows.filter(({ again }) => again));
    row.patched = meanShadow(shadows.filter(({ again, patched }) => patched && !again));
    for (const { name, ids } of items) {
      row.parts[name] = ids.includes('shadow') ? { calls: row.shadow.calls, triangles: row.shadow.triangles } : ids.map(id => mean(seen, ({ sums }) => sums[id])).reduce((a, b) => ({ calls: a.calls + b.calls, triangles: a.triangles + b.triangles }));
      for (const [key] of counted) row.whole[key] += row.parts[name][key];
    }
    return row;
  });
}

const limitsOf = touch => { const whole = touch ? phone : mac, calls = whole.calls / phone.calls, triangles = whole.triangles / phone.triangles; return { whole, scaled: each => ({ calls: each.calls * calls, triangles: each.triangles * triangles }) }; };
const again = '그림자를 통째로 다시 그린 장', shareOf = rows => rows.reduce((sum, row) => sum + row.again.frames, 0) / rows.reduce((sum, row) => sum + row.frames, 0);
/** 상한을 넘은 줄. 상한이 0인 칸은 정하지 않은 것이라 견주지 않는다. */
export function overBudget(rows, { touch }) {
  const { whole, scaled } = limitsOf(touch), found = [], share = shareOf(rows);
  const check = (what, phase, limits, part) => { for (const [key, unit] of counted) if (limits[key] && part[key] > limits[key]) found.push({ slot: '예산', kind: what, why: `${phase}: ${unit} ${Math.round(part[key]).toLocaleString('en')} (상한 ${Math.round(limits[key]).toLocaleString('en')})` }); };
  for (const { phase, whole: sum, parts, strange, again: { frames, ...recast } } of rows) {
    for (const at of strange) found.push({ slot: '예산', kind: '항목을 모르는 명령', why: `${phase}: 예산의 어느 항목에도 들지 않습니다`, at });
    check('한 장', phase, whole, sum);
    for (const item of items) check(item.name, phase, scaled(item), parts[item.name]);
    if (frames) check(again, phase, scaled(redrawn), recast);
  }
  if (share >= redrawn.share) found.push({ slot: '예산', kind: again, why: `100장 가운데 ${(share * 100).toFixed(1)}장 (${redrawn.share * 100}장보다 적어야 합니다)` });
  return found;
}

/** 화면에 찍는 표. 칸은 '드로우콜 / 트리스(천)' 이고 넘은 칸에 ! 를 붙인다. */
export function tableOf(rows, { touch }) {
  const { whole, scaled } = limitsOf(touch), over = new Set(overBudget(rows, { touch }).map(({ kind, why }) => kind + '|' + why.split(':')[0]));
  const cell = ({ calls, triangles }) => `${Math.round(calls)} / ${Math.round(triangles / 1000)}`, line = (name, limits, pick, own = name) => [name, limits ? cell(limits) : '', ...rows.map(row => { const part = pick(row); return part ? cell(part) + (own && over.has(own + '|' + row.phase) ? '!' : '') : '없음'; })];
  const recast = pick => ({ again }) => again.frames ? pick(again) : undefined;
  const head = ['항목(드로우콜 / 트리스 천)', '상한', ...rows.map(({ phase }) => phase)];
  const lines = [
    line('한 장', whole, row => row.whole), ...items.map(item => line(item.name, scaled(item), ({ parts }) => parts[item.name])),
    line('그 가운데 가린 데서만 보이는 재질(GreaterDepth)', undefined, ({ through }) => through, ''),
    ...casts.map(name => line('그림자: ' + name, undefined, ({ shadow }) => shadow.parts[name], '')),
    ['그림자: 서 있는 것 가운데 드로우콜이 가장 많은 메시', '', ...rows.map(({ shadow }) => shadow.most ?? '없음')],
    line(again, scaled(redrawn), recast(each => each)), ...casts.map(name => line(`${again}: ${name}`, undefined, recast(({ parts }) => parts[name]), '')),
    [`${again}: 서 있는 것 가운데 드로우콜이 가장 많은 메시`, '', ...rows.map(({ again }) => again.most ?? '없음')],
    [`${again}의 수`, `${redrawn.share * 100}% 미만`, ...rows.map(({ again, frames }) => `${again.frames} / ${frames}`)],
    line('그림자를 네모만 다시 그린 장(위의 그림자 줄에 든다)', undefined, ({ patched }) => patched.frames ? patched : undefined, ''),
    ['그림자를 네모만 다시 그린 장의 수', '', ...rows.map(({ patched, frames }) => `${patched.frames} / ${frames}`)],
  ];
  return [head, head.map(() => '---'), ...lines].map(cells => `| ${cells.join(' | ')} |`).join('\n');
}
