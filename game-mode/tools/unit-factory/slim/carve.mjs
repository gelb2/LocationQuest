// 정본: [적 기종과 3면도](../../../../design/BATTLE-CANON.md#적-기종과-3면도) · 안내: [줄인 모형](../../../README.md#줄인-모형)
// 모형 하나의 한 단계에서 그릴 삼각형을 고른다. 적(make.mjs)과 호위전차(escort.mjs)가 함께 쓴다.
import { pack } from '../../../../game-map/src/render/slim-list.js';
import { coverOf } from './cover.mjs';
import { looks } from './looks.mjs';
import { reducer } from './reduce.mjs';
import { watch } from './soup.mjs';

/** 카메라가 가장 가까이 가는 9m에서 1m가 차지하는 화소(맥의 1440×1040 그림). */
export const closest = 148;
/** 줄이는 차례 셋. 적은 단계의 번호대로 쓰고, 호위전차는 모든 단계에 첫째를 쓴다. `loose` 는 윤곽이 벗어나도 되는 화소, `fine` 은 화소 하나를 나눠 견주는 칸이다. `steps` 의 수는 처음 면에서 벗어나도 되는 화소, p 는 정점을 옮겨 윤곽을 맞추는 일, f 는 모은 뒤 둘레를 옮겨 되돌려 보는 일이다. */
const ways = [
  { loose: 1, steps: ['.3', '1'], least: .6, faint: 4 },
  { loose: 3, fine: 1, steps: ['.3', '1', 'p', '2', 'f2', 'p', '3', 'f3'], least: .3, faint: 25, plain: true, room: 3 },
  { loose: 3, steps: ['.3', 'p', '1', 'p', '2', 'f2', 'p', '3', 'f3', 'p', '3', 'f3'], least: .3, faint: 25, plain: true, room: 3 },
];
const areaOf = (p, k) => { const a = [0, 1, 2].map(i => p[k + 3 + i] - p[k + i]), b = [0, 1, 2].map(i => p[k + 6 + i] - p[k + i]); return Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]) / 2; };
/** 묶음(bins)을 함께 쓰는 두 목록을 잇는다. */
export const joined = (a, b) => ({ ...a, n: a.n + b.n, ...Object.fromEntries(['pos', 'nor', 'bin', 'of'].map(name => { const both = new a[name].constructor(a[name].length + b[name].length); both.set(a[name]); both.set(b[name], a[name].length); return [name, both]; })) });

/** `way` 는 줄이는 차례의 번호(`ways`), `goal` 은 기준 모형, `soup` 은 줄일 모형, `scale` 은 이 단계가 가장 크게 그려질 때 1m가 차지하는 화소다. `pose` 는 보이는 면을 찾을 때의 자세, `stands` 와 `checks` 는 윤곽을 맞출 때와 검산할 때의 자세다. `read(글자)` 는 구운 목록을 입힌 모형을 준다.
 * `fixed` 는 줄이지 않고 뒤를 가리기만 하는 삼각형이다. `goal` 과 `read` 의 답에는 함께 들어 있고, 묶음의 번호는 `soup` 의 것이다. */
export function carve({ way, scale, goal, soup, pose, stands, checks, read, fixed }) {
  const look = Math.max(50, scale), views = 300, { loose, fine = 2, steps, least, faint, plain, room = 2.5 } = ways[way], among = model => fixed ? joined(model, fixed) : model;
  const { seen } = watch(among(soup), pose, { views, scale: look }), kept = Array.from({ length: soup.n }, (_, t) => t).filter(t => seen[t] > 8);
  // 늘 거의 가려 있는 면은 더 벗어나도 된다.
  const share = Float64Array.from({ length: soup.n }, (_, t) => Math.min(1, seen[t] / views / look ** 2 / (areaOf(soup.pos, t * 9) || 1) / .2));
  const cover = coverOf(goal, soup, stands, scale, fine, loose);
  if (fixed) for (let t = 0; t < fixed.n; t++) cover.draw(fixed.bin[t], fixed.pos.subarray(t * 9, t * 9 + 9), 1);
  const work = reducer(soup, kept, share, cover, { gap: 3 / scale, least, plain });
  for (const step of steps) {
    if (step === 'p') { work.polish([1 / scale, .5 / scale, .25 / scale], room / scale); continue; }
    if (step[0] === 'f') { work.force(step.slice(1) / scale, room / scale, [1 / scale, .5 / scale], 60); continue; }
    work.squeeze(step / scale);
    const now = work.now(), found = watch(among(now), pose, { views: 150, scale: look, seed: 3 }), at = new Map(now.ids.map((t, i) => [t, i])), most = list => list.reduce((sum, t) => sum + found.best[at.get(t)], 0) * (scale / look) ** 2;
    // 같은 칠 위의 덩이는 조금 커도 티가 나지 않는다. 다른 재질의 덩이는 다섯 화소가 안 될 때만 뺀다.
    for (const [list, size] of work.lumps().map(list => [list, most(list)]).sort((a, b) => a[1] - b[1])) if (size < (/paint/i.test(soup.bins[work.tris[list[0]].bin].mat) ? faint : Math.min(5, faint))) work.drop(list);
    for (const t of now.ids) if (work.tris[t].on && found.seen[at.get(t)] === 0) work.drop([t]);
  }
  // 여덟 화소가 넘는데 통째로 사라진 부품. 포신과 안테나, 로터처럼 가는 것이 남았는지 본다.
  const boxes = new Map(), left = new Set(work.tris.filter(({ on }) => on).map(({ from }) => soup.of[from]));
  for (const t of kept) if (!left.has(soup.of[t])) { const box = boxes.get(soup.of[t]) ?? { name: soup.bins[soup.bin[t]].key.split('|').slice(0, 2).join(' '), low: [1e9, 1e9, 1e9], high: [-1e9, -1e9, -1e9] }; boxes.set(soup.of[t], box); for (let k = 0; k < 9; k++) { const v = soup.pos[t * 9 + k]; box.low[k % 3] = Math.min(box.low[k % 3], v); box.high[k % 3] = Math.max(box.high[k % 3], v); } }
  const gone = [...boxes.values()].map(({ name, low, high }) => [name, Math.round(Math.max(...high.map((v, i) => v - low[i])) * scale)]).filter(([, size]) => size >= 8).sort((a, b) => b[1] - a[1]).map(([name, size]) => name + ' ' + size);
  const text = pack(work.baked(soup.n)), made = read(text);
  return { text, before: soup.n, after: made.n - (fixed?.n ?? 0), bytes: text.length, looks: looks(goal, made, checks, scale, loose), gone };
}
