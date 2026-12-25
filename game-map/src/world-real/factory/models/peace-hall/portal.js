// 정본: [3D 에셋 생성·적층·조립](../../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
import { jambs, opening, quatrefoil, stained } from '../gothic.js';
import { front } from '../mason.js';
import { relief } from './relief.js';
import { foot } from './sizes.js';

/** 박공 문: 오목하게 퍼진 박공판, 쇠시리 아치, 부조, 문. w는 벽면, out은 벽에서 나온 거리. half = 오른쪽 절반의 외곽. */
export function portal(kit, u, w, out, half, { h, spring, rise }, doors, tip, seed) {
  const { m, trim, carved, dark } = kit;
  // 박공판은 아치 자리가 뚫려 있고, 쇠시리를 따라 안으로 접혀 문과 부조가 벽 가까이 들어간다.
  const F = w + out, n = m.fine ? 6 : 3, deep = out - .18, jamb = [.5, 0];
  const outer = [...half.map(([x, y]) => [u - x, y]), ...half.toReversed().map(([x, y]) => [u + x, y])], inner = opening(u, h, foot, spring, rise, n, jamb[0]);
  m.plate(front, [...outer, ...inner.toReversed()], [], F, carved, { eaves: half.at(-1)[1] }); m.edge(front, outer, F, w, carved, false, false);
  const steps = m.fine ? [jamb, [.44, .1], [.3, .1], [.26, -deep * .35], [.16, -deep * .35], [.12, -deep * .7], [.02, -deep * .7], [0, -deep]] : [jamb, [0, -deep]];
  jambs(m, front, { u, h, y0: foot, spring, rise, n }, steps.map(([a, b]) => [a, F + b]), trim);
  const lintel = doors.length > 1 ? 5.5 : 5.2, recess = F - deep;
  // 부조: 높이가 있는 면. 사진의 성화대와 월계관, 인물을 덩어리로 옮겼다.
  if (m.fine) relief(kit, u, h, lintel + .1, spring, rise, recess, seed, doors.length > 1);
  m.plate(front, [[u - h + .02, lintel - .35], [u + h - .02, lintel - .35], [u + h - .02, lintel + .1], [u - h + .02, lintel + .1]], [], recess + .22, trim, { rim: .22 });
  m.slab(front, u - h, u + h, foot, lintel - .3, w, recess, dark, 'f');
  for (const [c, k] of doors) {
    const y1 = lintel - .4, g = recess + .01;
    m.slab(front, c - k - .2, c - k, 0, y1, g, g + .14, trim, 'flr'); m.slab(front, c + k, c + k + .2, 0, y1, g, g + .14, trim, 'flr');
    for (const s of [-1, 1]) {
      m.bar(front, c + s * k / 2, 1.85, g + .03, [k - .05, 3.6, .07], '#a05f31', { rough: .48, metal: .25 });
      if (m.fine) { for (const y of [1.0, 2.6]) m.bar(front, c + s * k / 2, y, g + .075, [k * .66, 1.15, .03], '#b87340', { rough: .46, metal: .25 }); m.bar(front, c + s * .12, 1.6, g + .12, [.05, .9, .05], '#c9a05a', { rough: .3, metal: .8 }); }
    }
    m.bar(front, c, 3.72, g + .05, [2 * k, .12, .1], '#6b4632', { rough: .45, metal: .3 });
    stained(m, front, [[c - k, 3.78], [c - k, y1 - .05], [c + k, y1 - .05], [c + k, 3.78]], g + .03, [-1, -.5, 0, .5, 1].map(t => c + k * t), [3.78, 4.1, 4.45, y1 - .05], { tones: 'sea', seed: seed + c });
  }
  if (doors.length > 1) { m.slab(front, u - .45, u + .45, foot, lintel - .3, recess, F - .3, trim, 'flr'); for (const x of m.fine ? [-.28, 0, .28] : []) m.slab(front, u + x - .08, u + x + .08, 0, lintel - .45, F - .3, F - .19, carved, 'flr'); }
  // 박공 가장자리의 쇠시리와 꼭대기 장식.
  for (const s of [-1, 1]) {
    const path = half.slice(1).map(([x, y]) => [u + s * x, y]), shift = path.map(([x, y]) => [x - s * .26, y - .12]);
    m.band(front, path, F + .16, shift, F + .16, trim); m.edge(front, path, F + .16, F - .1, trim, false, false); m.edge(front, shift, F + .16, F, trim, false, true);
  }
  const peak = half.at(-1)[1];
  m.slab(front, u - .2, u + .2, peak - .6, tip - .9, F - .35, F + .1, trim, 'flr'); m.slab(front, u - .34, u + .34, tip - 1.5, tip - 1.2, F - .5, F + .25, trim, 'flrtu');
  m.spire([u, tip - .9, F - .1], .24, .9, carved, { crockets: 0 });
  if (m.fine) m.plate(front, quatrefoil(u, half.at(-3)[1] - .2, Math.min(.75, half.at(-3)[0] * .5), 3), [], F + .14, carved, { rim: .14 });
}
