// 정본: [적 기종과 3면도](../../../../design/BATTLE-CANON.md#적-기종과-3면도) · 안내: [줄인 모형](../../../README.md#줄인-모형)
// 기종과 거리 단계마다 그릴 삼각형을 골라 src/enemies/slim.json 에 적는다. 보이지 않는 면을 빼고, 윤곽이 한 화소 넘게 어긋나지 않는 데까지 이웃 정점을 모은다.
// 쓰기: node game-mode/tools/unit-factory/slim/make.mjs [단계 …] [기종 …]. 적지 않으면 모든 기종의 세 단계를 굽는다. 모형을 고친 기종은 다시 굽는다. `--only-new` 는 아직 없는 것만 굽는다.
import { appendFileSync, existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { largest, raise } from '../../../src/enemies/factory/skeletons.js';
import { pack, slimYard } from '../../../src/enemies/factory/slim.js';
import { coverOf } from './cover.mjs';
import { looks } from './looks.mjs';
import { reducer } from './reduce.mjs';
import { soupOf, standsOf, watch } from './soup.mjs';

const units = new URL('../../../src/enemies/units/', import.meta.url), store = new URL('../../../src/enemies/slim.json', import.meta.url);
/** 카메라가 가장 가까이 가는 9m에서 1m가 차지하는 화소(맥의 1440×1040 그림). */
const closest = 148;
/** 단계마다 줄이는 차례. `loose` 는 윤곽이 벗어나도 되는 화소, `fine` 은 화소 하나를 나눠 견주는 칸이다. `steps` 의 수는 처음 면에서 벗어나도 되는 화소, p 는 정점을 옮겨 윤곽을 맞추는 일, f 는 모은 뒤 둘레를 옮겨 되돌려 보는 일이다. */
const ways = [
  { loose: 1, steps: ['.3', '1'], least: .6, faint: 4 },
  { loose: 3, fine: 1, steps: ['.3', '1', 'p', '2', 'f2', 'p', '3', 'f3'], least: .3, faint: 25, plain: true, room: 3 },
  { loose: 3, steps: ['.3', 'p', '1', 'p', '2', 'f2', 'p', '3', 'f3', 'p', '3', 'f3'], least: .3, faint: 25, plain: true, room: 3 },
];
const areaOf = (p, k) => { const a = [0, 1, 2].map(i => p[k + 3 + i] - p[k + i]), b = [0, 1, 2].map(i => p[k + 6 + i] - p[k + i]); return Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]) / 2; };

/** 한 기종의 한 단계를 굽는다. */
export function slim(spec, tier) {
  const scale = tier ? largest(tier) / spec.size.length : closest, look = Math.max(50, scale), views = 300, { loose, fine = 2, steps, least, faint, plain, room = 2.5 } = ways[tier];
  const truth = raise(spec.kind, spec, 0), goal = soupOf(truth), yard = tier ? raise(spec.kind, spec, tier) : truth, soup = soupOf(yard);
  const { seen } = watch(soup, yard, spec, { views, scale: look }), kept = Array.from({ length: soup.n }, (_, t) => t).filter(t => seen[t] > 8);
  // 늘 거의 가려 있는 면은 더 벗어나도 된다.
  const share = Float64Array.from({ length: soup.n }, (_, t) => Math.min(1, seen[t] / views / look ** 2 / (areaOf(soup.pos, t * 9) || 1) / .2));
  const cover = coverOf(goal, soup, standsOf(truth, spec), scale, fine, loose), work = reducer(soup, kept, share, cover, { gap: 3 / scale, least, plain });
  for (const step of steps) {
    if (step === 'p') { work.polish([1 / scale, .5 / scale, .25 / scale], room / scale); continue; }
    if (step[0] === 'f') { work.force(step.slice(1) / scale, room / scale, [1 / scale, .5 / scale], 60); continue; }
    work.squeeze(step / scale);
    const now = work.now(), found = watch(now, yard, spec, { views: 150, scale: look, seed: 3 }), at = new Map(now.ids.map((t, i) => [t, i])), most = list => list.reduce((sum, t) => sum + found.best[at.get(t)], 0) * (scale / look) ** 2;
    // 같은 칠 위의 덩이는 조금 커도 티가 나지 않는다. 다른 재질의 덩이는 다섯 화소가 안 될 때만 뺀다.
    for (const [list, size] of work.lumps().map(list => [list, most(list)]).sort((a, b) => a[1] - b[1])) if (size < (/paint/i.test(soup.bins[work.tris[list[0]].bin].mat) ? faint : Math.min(5, faint))) work.drop(list);
    for (const t of now.ids) if (work.tris[t].on && found.seen[at.get(t)] === 0) work.drop([t]);
  }
  // 여덟 화소가 넘는데 통째로 사라진 부품. 포신과 안테나, 로터처럼 가는 것이 남았는지 본다.
  const boxes = new Map(), left = new Set(work.tris.filter(({ on }) => on).map(({ from }) => soup.of[from]));
  for (const t of kept) if (!left.has(soup.of[t])) { const box = boxes.get(soup.of[t]) ?? { name: soup.bins[soup.bin[t]].key.split('|').slice(0, 2).join(' '), low: [1e9, 1e9, 1e9], high: [-1e9, -1e9, -1e9] }; boxes.set(soup.of[t], box); for (let k = 0; k < 9; k++) { const v = soup.pos[t * 9 + k]; box.low[k % 3] = Math.min(box.low[k % 3], v); box.high[k % 3] = Math.max(box.high[k % 3], v); } }
  const gone = [...boxes.values()].map(({ name, low, high }) => [name, Math.round(Math.max(...high.map((v, i) => v - low[i])) * scale)]).filter(([, size]) => size >= 8).sort((a, b) => b[1] - a[1]).map(([name, size]) => name + ' ' + size);
  const text = pack(work.baked(soup.n)), made = soupOf(slimYard(yard, null, text));
  return { text, before: soup.n, after: made.n, bytes: text.length, looks: looks(goal, made, standsOf(truth, spec, .5), scale, loose), gone };
}

if (import.meta.url === new URL(process.argv[1], 'file:').href) {
  const given = process.argv.slice(2), fresh = given.includes('--only-new'), tiers = given.filter(each => /^[012]$/.test(each)).map(Number), named = given.filter(each => /^[a-z]/.test(each));
  const read = () => existsSync(store) ? JSON.parse(readFileSync(store)) : {}, ids = named.length ? named : readdirSync(units).filter(name => name.endsWith('.json')).map(name => name.slice(0, -5)).sort();
  for (const tier of tiers.length ? tiers : [2, 1, 0]) for (const id of ids) {
    if (fresh && read()[id]?.[tier]) continue;
    const began = Date.now(), { text, ...found } = slim(JSON.parse(readFileSync(new URL(id + '.json', units))), tier), all = read();
    (all[id] ??= ['', '', ''])[tier] = text;
    // 두 벌을 함께 돌려도 쓰다 만 파일을 읽지 않게 다 쓴 뒤에 바꿔 놓는다.
    const part = new URL(`slim.${process.pid}.part`, store);
    writeFileSync(part, JSON.stringify(Object.fromEntries(Object.entries(all).sort(([a], [b]) => a < b ? -1 : 1)), null, 1) + '\n');
    renameSync(part, store);
    const line = JSON.stringify({ id, tier, ...found, seconds: Math.round((Date.now() - began) / 1000) });
    console.log(line);
    if (process.env.LOG) appendFileSync(process.env.LOG, line + '\n');
  }
}
