// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#약현성당)
// 약현성당(1892): 정면에 종탑 하나를 세운 벽돌 성당. 양옆에 세 짝씩 현관을 내고 뒤쪽 제단은 세 면으로 꺾인다.
// 원점은 대조표 윤곽의 가운데이고 정면(종탑)이 +z다. 높이와 자리는 사진 여섯 장에서 함께 푼 카메라로 쟀고 높이 0은 성당 마당이다.
import { Mason, face } from '../mason.js';
import { arc, circle, opening } from '../gothic.js';
import { spun, turned } from './round-parts.js';

const S = [-1, 1], half = 6.24, front = 13.82, rear = -11.13, eave = 5.52, ridge = 10.4, pitch = (ridge - eave) / (half + .3), foot = -1.4, base = .49;
const porch = { z: 3.25, h: 1.68, x: 8.8 }, bay = 3.01, windows = [.25, -2.76, -5.77, -8.78, 6.21, 9.22, 12.23], piers = [-1.255, -4.265, -7.275, 7.715, 10.725];
const tower = { h: 2.09, z: 15.42, front: 17.46, back: 13.38 }, spireAt = y => 15.05 + 1.037 * (y - 15), dark = { rough: .75, metal: .1 }, shine = { rough: .25, metal: .3, glow: .08 };

export function yakhyeonCathedral(lib, options) {
  const m = new Mason(lib, options), { fine } = m, n = fine ? 5 : 2, plain = { eaves: null };
  const brick = m.finish('brick', '#a2584c', .25, .3), trim = m.finish('brick', '#82453c', .3, .4), black = m.finish('stone', '#4b4a4c', .3, .3), granite = m.finish('stone', '#a9a79f', .35, .5), metal = m.finish('metal-roof', '#5a625f', .25, .3), slate = m.finish('metal-roof', '#54585a', .25, .3), fascia = m.finish('stucco', '#33363a', .2, .2);
  const leaf = (f, path, w, color, finish = dark) => m.leaf(f, path.map(([u, y]) => [u, y, w]), color, finish), box = (u0, u1, y0, y1) => [[u0, y0], [u1, y0], [u1, y1], [u0, y1]];
  /** 두 점을 잇는 가는 살. */
  const rod = (f, [u0, y0], [u1, y1], t, w, color, finish = dark) => { const L = Math.hypot(u1 - u0, y1 - y0), a = (y1 - y0) / L * t / 2, b = (u1 - u0) / L * t / 2; leaf(f, [[u0 + a, y0 - b], [u1 + a, y1 - b], [u1 - a, y1 + b], [u0 - a, y0 + b]], w, color, finish); };
  /** 앞뒤가 모두 보이는 지붕 한 장. */
  const both = (points, finish, hint) => { m.poly(points, finish, hint); if (fine) { const long = Math.hypot(...hint); m.poly(points.map(p => p.map((v, i) => v - hint[i] / long * .03)), fascia, hint.map(v => -v), plain); } };
  const line = (f, points, t, w, color) => { for (let i = 1; i < points.length; i++) rod(f, points[i - 1], points[i], t, w, color); };

  /** 창과 문 위에 한 겹 내어 쌓은 벽돌 눈썹띠. { u, h, spring, rise, foot }의 아치를 따라 두께 thick으로 돈다. */
  const hood = (f, { u, h, spring, rise, foot: low }, { thick = .13, out = .11, w = 0, open = 0 } = {}) => {
    // 폭보다 낮은 아치는 납작한 활꼴로 돈다.
    const path = q => rise > h ? opening(u, h, low, spring, rise, n, q) : [[u - h - q, low], ...Array.from({ length: n * 2 + 1 }, (_, i) => { const t = Math.PI * (1 - i / n / 2); return [u + Math.cos(t) * (h + q), spring + Math.sin(t) * (rise + q)]; }), [u + h + q, low]], a = path(0), b = path(thick); if (open) { a.splice(...open > 0 ? [-1, 1] : [0, 1]); b.splice(...open > 0 ? [-1, 1] : [0, 1]); }
    m.band(f, a, w + out, b, w + out, trim, plain); m.edge(f, b, w + out, w, trim, false, false); m.edge(f, a, w + out, w, trim, false, true);
  };
  /** 계단처럼 물러나는 부벽. levels = [[윗변 높이, 깊이, 반폭], ...]. 물린 자리마다 한 켜 내민 비탈을 얹는다. */
  const pier = (f, u, levels, { w = 0, low = foot, stone = true } = {}) => {
    levels.forEach(([y, deep, h], i) => {
      const from = i ? levels[i - 1][0] : low, next = levels[i + 1]?.[1] ?? 0, slope = (deep - next) * .85, k = fine ? .04 : 0;
      m.slab(f, u - h, u + h, from, y, w, w + deep, brick, 'flr', plain);
      m.sheet(f, [[u - h - k, y, w + deep + k], [u + h + k, y, w + deep + k], [u + h + k, y + slope, w + next], [u - h - k, y + slope, w + next]], trim, [0, 1, 1]);
      if (fine) { for (const s of S) m.sheet(f, [[u + s * h, y, w], [u + s * h, y, w + deep], [u + s * h, y + slope, w + next], ...next ? [[u + s * h, y + slope, w]] : []], brick, [s, 0, 0]); m.slab(f, u - h - k, u + h + k, y - .09, y, w + next, w + deep + k, trim, 'flru', plain); }
    });
    if (fine && stone) m.slab(f, u - levels[0][2] - .06, u + levels[0][2] + .06, low, base, w, w + levels[0][1] + .07, granite, 'flrt', plain);
  };
  const plinth = (f, u0, u1, low = foot, w = 0) => { if (fine) m.slab(f, u0, u1, low, base, w, w + .07, granite, 'ft', plain); };

  /** 옆벽과 정면의 창: 둥근 아치 안에 뾰족 머리 둘과 마름모 창살. */
  const sash = (f, u, w = 0) => {
    const h = .76, y0 = 1.86, spring = 3.8, back = w - .24, wood = '#3a2620', pane = '#46555f', gold = '#8d7350';
    if (!fine) { leaf(f, opening(u, h, y0, spring, h, 2), w + .04, wood); for (const s of S) leaf(f, box(u + s * .35 - .26, u + s * .35 + .26, 2, 3.95), w + .06, pane, shine); return; }
    leaf(f, opening(u, h, y0, spring, h, n), back, wood);
    leaf(f, [[u, 4], [u + .17, 4.34], [u, 4.46], [u - .17, 4.34]], back + .02, pane, shine);
    for (const s of S) {
      const c = u + s * .36, q = .28; leaf(f, box(c - q, c + q, 2, 3.58), back + .02, pane, shine); leaf(f, opening(c, q, 3.74, 3.82, .52, 3), back + .02, pane, shine);
      m.bar(f, c, 2.86, back + .04, [q * 2, .05, .03], wood, dark);
      for (const k of S) line(f, [2, 2.42, 2.84].map((y, i) => [c + k * (i % 2 ? -.15 : .15), y]), .03, back + .04, gold), line(f, [2.88, 3.23, 3.58].map((y, i) => [c + k * (i % 2 ? -.15 : .15), y]), .03, back + .04, gold), rod(f, [c + k * q, 3.8], [c - k * .05, 4.18], .03, back + .04, gold);
    }
    m.slab(f, u - h - .1, u + h + .1, y0 - .1, y0, w, w + .05, trim, 'ftu', plain); hood(f, { u, h: 1.0, spring: 3.85, rise: .84, foot: 3.72 }, { w });
  };
  const sashHole = u => opening(u, .76, 1.86, 3.8, .76, n);

  /** 문 위 반달창의 꽃잎 살. */
  const petals = (f, u, y, r, w, color, count = 7) => { for (let i = 0; i < count; i++) { const a = Math.PI * (i + .5) / count, d = Math.PI / count * .5, at = (t, q) => [u + Math.cos(t) * q, y + Math.sin(t) * q]; line(f, [at(a, r * .34), at(a - d, r * .66), at(a, r * .98), at(a + d, r * .66), at(a, r * .34)], .035, w, color); } };

  /** 처마 밑의 벽돌 띠와 검은 홈통. */
  const gutter = (f, u0, u1, y, w = 0) => { if (!fine) { m.slab(f, u0, u1, y - .18, y + .03, w, w + .31, fascia, 'fut', plain); return; } m.slab(f, u0, u1, y - .46, y - .36, w, w + .06, trim, 'fu', plain); m.slab(f, u0, u1, y - .27, y - .17, w, w + .12, trim, 'fu', plain); m.slab(f, u0, u1, y - .17, y + .03, w, w + .32, fascia, 'flrut', plain); };

  nave();
  for (const s of S) sideDoor(s);
  apse();
  bellTower();
  spire();
  return m.build('약현성당');

  function nave() {
    const lift = .02;
    for (const s of S) {
      const f = face(s * half, 0, s, 0), U = z => -s * z, [a, b] = [U(rear), U(front)].sort((p, q) => p - q);
      m.plate(f, box(a, b, foot, eave), fine ? windows.map(z => sashHole(U(z))) : [], 0, brick, { depth: fine ? .26 : 0, eaves: eave });
      for (const z of windows) sash(f, U(z)); plinth(f, a, b); gutter(f, a, b, eave);
      for (const z of piers) pier(f, U(z), [[2.95, .5, .25], [4.7, .4, .22]]);
      pier(f, U(front - .28), [[2.95, .5, .28], [4.7, .4, .28]]); pier(f, U(rear + .28), [[2.95, .5, .28], [4.7, .4, .28]]);
      m.poly([[s * (half + .3), eave, front + .2], [s * (half + .3), eave, rear - .15], [0, ridge, rear - .15], [0, ridge, front + .2]], metal, [s, 1, 0]);
      // 지붕의 세모 지붕창: 짙은 나무 박공과 격자창.
      for (const z of [-4.4, 9]) {
        const w = 5.5, g = face(s * w, z, s, 0), low = 6.38, tip = 7.95, reach = y => (ridge - y) / pitch;
        for (const k of S) both([[s * (w + .14), low - .02, z + k * 1.3], [s * (w + .14), tip + .12, z], [s * reach(tip + .12), tip + .12, z]], metal, [0, 1, k]);
        leaf(g, [[-1.2, low - .1], [1.2, low - .1], [0, tip]], 0, '#332a27'); if (!fine) continue;
        leaf(g, [[-.78, low + .24], [.78, low + .24], [.32, low + .86], [-.32, low + .86]], .03, '#4b5a66', shine); for (const u of [-.36, 0, .36]) m.bar(g, u, low + .5, .05, [u ? .04 : .12, u ? .5 : .62, .04], '#2c2320', dark); m.bar(g, 0, low + .52, .05, [1.2, .04, .04], '#2c2320', dark);
        for (const k of S) m.sheet(g, [[k * 1.3, low - .06, .14], [0, tip + .1, .14], [0, tip - .18, .14], [k * 1.06, low - .06, .14]], fascia, [0, 0, 1], plain); m.bar(g, 0, tip + .2, .06, [.16, .2, .14], '#2b2b2c', dark);
      }
    }
    // 정면 벽: 박공과 창 둘, 가로 띠, 종탑 옆 기둥과 모서리 기둥.
    const f = face(0, front, 0, 1), top = x => ridge - pitch * Math.abs(x) - lift;
    m.plate(f, [[-half, foot], [half, foot], [half, top(half)], [0, top(0)], [-half, top(half)]], fine ? S.map(s => sashHole(s * 4.56)) : [], 0, brick, { depth: fine ? .26 : 0, eaves: 9 });
    for (const s of S) {
      sash(f, s * 4.56); plinth(f, Math.min(s * 2.1, s * half), Math.max(s * 2.1, s * half));
      const slope = (y0, y1, w) => m.sheet(f, [[s * 2.1, top(2.1) - y0, w], [s * 6.3, top(6.3) - y0, w], [s * 6.3, top(6.3) - y1, w], [s * 2.1, top(2.1) - y1, w]], trim, [0, 0, 1], plain); if (fine) { slope(.12, .34, .12); slope(.34, .42, .06); m.slab(f, Math.min(s * 2.1, s * 5.8), Math.max(s * 2.1, s * 5.8), 4.98, 5.16, 0, .1, trim, 'ftu', plain); }
      m.sheet(f, [[s * 2.1, top(2.1) + .03, .22], [s * 6.55, top(6.55) + .03, .22], [s * 6.55, top(6.55) - .14, .22], [s * 2.1, top(2.1) - .14, .22]], fascia, [0, 0, 1], plain);
      // 기둥 꼭대기의 돌 모자.
      const cap = (x, z, y, q = .17) => { m.box(x - q, x + q, y - 1.2, y, z - q, z + q, brick, 'fblr', plain); if (fine) m.box(x - q - .05, x + q + .05, y, y + .12, z - q - .05, z + q + .05, trim, 'fblrtu', plain); m.spire([x, y + .12, z], q + .03, .32, trim, { crockets: 0, finial: false }); };
      pier(f, s * 3.03, [[3.05, .52, .18], [8.1, .44, .17]]); cap(s * 3.03, front + .2, 8.45);
      pier(f, s * 6.06, [[3.11, .52, .22], [5.9, .44, .18]]); cap(s * 6.06, front + .2, 6.2); cap(s * (half + .2), front - .28, 6.05);
    }
  }

  /** 옆 현관: 깊은 뾰족 아치 안에 두 짝 문. 뒤로 한 단 높은 박공이 본채 지붕에 이어진다. */
  function sideDoor(s) {
    const f = face(s * porch.x, porch.z, s, 0), h = porch.h, low = 4.24, tip = 5.82, big = { u: 0, h: 1.295, y0: base, spring: 3.02, rise: 1.67 }, path = (out = 0) => opening(big.u, big.h, foot, big.spring, big.rise, n, out), gable = [[-h, foot], [h, foot], [h, low], [0, tip], [-h, low]];
    if (fine) { m.plate(f, gable, [path(.14)], 0, brick, { depth: .16, eaves: tip }); m.band(f, path(.14), -.16, path(0), -.16, trim, plain); m.edge(f, path(0), -.16, -.46, brick, false, true); } else m.plate(f, gable, [], 0, brick, { eaves: tip });
    const w = fine ? -.45 : .02, door = opening(0, .77, base - .04, 2.6, .98, n), pale = '#b5976c';
    if (fine) m.plate(f, [[-1.3, foot], [1.3, foot], [1.3, 4.72], [-1.3, 4.72]], [door], w, brick, { depth: .12, eaves: 4.7 });
    leaf(f, door, w - (fine ? .1 : -.02), '#3b241e'); leaf(f, box(-.66, .66, base - .02, 2.52), w - (fine ? .08 : -.04), pale, { rough: .8, metal: 0 });
    leaf(f, arc(0, .64, 2.66, .78, n), w - (fine ? .08 : -.04), '#46586a', shine);
    if (fine) {
      m.bar(f, 0, 1.5, w - .07, [.03, 2, .03], '#5a4028', dark); for (const u of [-.5, -.18, .18, .5]) for (const [y, t] of [[.98, .74], [1.98, .84]]) m.bar(f, u, y, w - .07, [.2, t, .03], '#9a7b52', { rough: .8, metal: 0 });
      petals(f, 0, 2.66, .74, w - .06, pale); hood(f, { u: 0, h: .89, spring: 2.62, rise: 1.12, foot: 2.56 }, { w });
      for (const k of S) { m.slab(f, k * 1.18 - .12, k * 1.18 + .12, 2.88, 3.02, w, w + .3, trim, 'flrtu', plain); m.sheet(f, [[k * h, low - .02, .1], [0, tip - .02, .1], [0, tip - .3, .1], [k * h, low - .3, .1]], trim, [0, 0, 1], plain); m.slab(f, k * 1.49 - .24, k * 1.49 + .24, foot, base, -.46, .08, granite, 'flrt', plain); m.slab(f, k * 1.1 - .16, k * 1.1 + .16, foot, base, w, w + .05, granite, 'ft', plain); m.slab(f, k * (h + .02) - .14, k * (h + .02) + .14, low - .26, low, 0, .14, trim, 'flru', plain); }
      [[.99, .44, -.2], [.86, .3, .42], [.89, .12, .78], [1, -.12, 1.14], [1.1, -.36, 1.5]].forEach(([q, y, d], i, all) => m.slab(f, -q, q, all[i + 1]?.[1] !== undefined ? all[i + 1][1] - .3 : foot, y, w, d, granite, 'flrt', plain));
    }
    // 현관의 옆벽, 뒤쪽(서쪽) 벽에만 작은 아치 창이 있다.
    for (const k of S) {
      const g = face(0, porch.z + k * h, 0, k), U = x => s * k * x, [a, b] = [U(half), U(porch.x)].sort((p, q) => p - q), u = U(7.62), small = opening(u, .3, 2.36, 2.86, .3, n);
      m.plate(g, box(a, b, foot, low), fine && k < 0 ? [small] : [], 0, brick, { depth: fine && k < 0 ? .2 : 0, eaves: low }); plinth(g, a, b);
      if (fine && k < 0) { leaf(g, small, -.18, '#3a2620'); leaf(g, opening(u, .22, 2.44, 2.86, .22, 3), -.16, '#4b5a66', shine); for (const y of [2.62, 2.82]) m.bar(g, u, y, -.14, [.44, .04, .03], '#3a2620', dark); m.bar(g, u, 2.74, -.14, [.04, .6, .03], '#3a2620', dark); hood(g, { u, h: .46, spring: 2.92, rise: .46, foot: 2.86 }, { thick: .12, out: .08 }); }
      const x0 = s * (porch.x + .16), x1 = s * 6.72, roof = (y, d) => y - d * .918;
      both([[x0, roof(6.02, 1.95), porch.z + k * 1.95], [x1, roof(6.02, 1.95), porch.z + k * 1.95], [x1, 6.02, porch.z], [x0, 6.02, porch.z]], metal, [0, 1, k]);
      m.sheet(f, [[k * -s * 1.95, roof(6.02, 1.95), .16], [0, 6.02, .16], [0, 5.84, .16], [k * -s * 1.95, roof(5.84, 1.95), .16]], fascia, [0, 0, 1], plain);
      if (fine) m.poly([[x0, roof(6.02, 1.95), porch.z + k * 1.95], [x1, roof(6.02, 1.95), porch.z + k * 1.95], [x1, roof(5.84, 1.95), porch.z + k * 1.95], [x0, roof(5.84, 1.95), porch.z + k * 1.95]], fascia, [0, 0, k], plain);
      // 한 단 높은 뒤 박공.
      const at = y => s * (ridge - y) / pitch, up = 7.05, out = s * 6.9; m.poly([[out, roof(up, 1.95), porch.z + k * 1.95], [out, up, porch.z], [at(up), up, porch.z], [at(roof(up, 1.95)), roof(up, 1.95), porch.z + k * 1.95]], metal, [0, 1, k]);
      m.sheet(f, [[k * -s * 1.95, roof(up, 1.95), 6.9 - porch.x], [0, up, 6.9 - porch.x], [0, up - .18, 6.9 - porch.x], [k * -s * 1.95, roof(up - .18, 1.95), 6.9 - porch.x]], fascia, [0, 0, 1], plain);
    }
    m.sheet(f, [[-1.85, 3.9, 6.76 - porch.x], [1.85, 3.9, 6.76 - porch.x], [1.85, 5.2, 6.76 - porch.x], [0, 6.9, 6.76 - porch.x], [-1.85, 5.2, 6.76 - porch.x]], brick, [0, 0, 1], { eaves: 6.9 });
    trefoil(face(s * (porch.x - .16), porch.z, s, 0), 5.98, .9, .23, '#2d2f31');
  }

  /** 가지 끝이 세 잎으로 벌어진 십자가와 받침. */
  function trefoil(f, y, tall, arm, color) {
    const at = y + tall * .7, t = tall * .075, q = (u, v, a, b, d = t) => m.bar(f, u, v, 0, [a, b, d], color, dark); if (fine) q(0, y + tall * .14, arm * 1.1, tall * .28, arm * .9);
    q(0, y + tall * .62, t, tall * .7); q(0, at, arm * 2, t); if (!fine) return;
    for (const [u, v] of [[-arm, at], [arm, at], [0, y + tall]]) { q(u, v, t * 1.3, t * 2.4); q(u, v, t * 2.4, t * 1.3); }
  }

  /** 제단: 세 면으로 꺾인 벽마다 흰 돌판을 뚫은 긴 창. 양옆 뒷벽에는 작은 문. */
  function apse() {
    const back = face(0, rear, 0, -1), top = 7.92, pts = [[3.25, rear], [1.6, -13.62], [-1.6, -13.62], [-3.25, rear]], tip = [0, ridge + .02, rear - .05];
    m.plate(back, [[-half, foot], [half, foot], [half, eave], [0, ridge - .05], [-half, eave]], [], 0, brick, { eaves: 8 });
    for (const s of S) {
      const u = -s * 4.65, door = [[u - .46, .66], [u + .46, .66], [u + .46, 2.82], [u, 2.94], [u - .46, 2.82]]; leaf(back, door, .02, '#3b241e'); leaf(back, box(u - .36, u + .36, .68, 2.78), .04, '#a8763f', { rough: .8, metal: 0 }); pier(back, -s * 6, [[2.95, .5, .24], [4.7, .4, .24]]); plinth(back, Math.min(-s * 3, -s * half), Math.max(-s * 3, -s * half));
      if (!fine) continue; for (const k of S) for (const [y, t] of [[1.2, .8], [2.24, .84]]) m.bar(back, u + k * .17, y, .05, [.24, t, .03], '#8d6032', { rough: .8, metal: 0 });
      hood(back, { u, h: .66, spring: 2.96, rise: .3, foot: 2.9 }, { thick: .12 }); [[.62, .3], [.42, .62], [.2, .94], [-.04, 1.26]].forEach(([y, d], i, all) => m.slab(back, u - .56 - i * .07, u + .56 + i * .07, all[i + 1] ? all[i + 1][0] - .25 : foot, y, 0, d, granite, 'flrt', plain));
      const raking = (d, w, tone) => m.sheet(back, [[-s * 3.2, ridge - pitch * 3.2 - d, w], [-s * 6.5, ridge - pitch * 6.5 - d, w], [-s * 6.5, ridge - pitch * 6.5 - d - .2, w], [-s * 3.2, ridge - pitch * 3.2 - d - .2, w]], tone, [0, 0, 1], plain); raking(.1, .1, trim); raking(-.02, .16, fascia);
    }
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], g = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L], k = g[0] * c[0] + g[1] * (c[1] - rear + 1) < 0 ? -1 : 1, f = face(...c, g[0] * k, g[1] * k), hole = opening(0, .58, 2.42, 6.4, .58, n);
      m.plate(f, box(-L / 2, L / 2, foot, top), fine ? [hole] : [], 0, brick, { depth: fine ? .24 : 0, eaves: top }); plinth(f, -L / 2, L / 2); gutter(f, -L / 2 - .14, L / 2 + .14, top); pane(f, hole, i === 2);
      if (fine) hood(f, { u: 0, h: .84, spring: 6.44, rise: .78, foot: 6.24 });
      const grow = ([x, z]) => [x * 1.1, top, rear + (z - rear) * 1.1 - .12], [p, q] = [grow(a), grow(b)]; if (i !== 2) (i === 1 ? p : q)[2] = rear - .02; m.poly([p, q, tip], metal, [f.nx, 1.2, f.nz]);
    }
    // 꺾인 모서리의 기둥과 검은 홈통.
    for (const s of S) { const f = face(s * 1.62, -13.6, s * .43, -.9); pier(f, 0, [[2.95, .3, .2], [7.3, .2, .18]]); if (fine) m.bar(f, .28 * s, 3.9, .16, [.1, 7.6, .1], '#35302e', dark); }
    trefoil(face(0, rear + .3, 0, -1), ridge - .02, 1.05, .43, '#4a5150');
  }

  /** 제단 창: 검은 유리 앞의 흰 투조 판. 가운데 창에는 긴 십자가, 양옆 창에는 작은 십자가와 잎. */
  function pane(f, hole, middle) {
    const w = fine ? -.2 : .03, white = '#c9c8c4', ink = '#2c3135', bone = { rough: .7, metal: 0 }; leaf(f, hole, w, white, bone); if (!fine) { leaf(f, box(-.3, .3, 2.8, 6.3), w + .02, '#8d9090', bone); return; }
    const cells = (u0, u1, y0, y1) => leaf(f, box(u0, u1, y0, y1), w + .02, ink, shine), blade = (u, y, a, r, t) => { const c = Math.cos(a), k = Math.sin(a); leaf(f, [[u, y], [u + c * r * .5 + k * t, y + k * r * .5 - c * t], [u + c * r, y + k * r], [u + c * r * .5 - k * t, y + k * r * .5 + c * t]], w + .02, ink, shine); };
    for (const s of S) for (let y = 2.55; y < 6.3; y += .3) cells(s * .5 - .05, s * .5 + .05, y, y + .24); for (let u = -.4; u < .4; u += .2) cells(u, u + .15, 2.47, 2.57);
    for (const y of [3.3, 4.2, 5.1, 6]) leaf(f, box(-.58, .58, y - .02, y + .02), w + .035, white, bone);
    if (middle) { const gold = '#7d7038'; leaf(f, box(-.09, .09, 3.9, 5.95), w + .03, gold, shine); leaf(f, box(-.44, .44, 5.12, 5.32), w + .03, gold, shine); for (const [u, y] of [[-.1, 3.2], [.1, 3.2], [-.06, 2.8], [.12, 2.75]]) blade(u, y, 1.5, .42, .05); return; }
    cells(-.05, .05, 6.12, 6.6); cells(-.18, .18, 6.34, 6.43);
    for (const [u, y] of [[-.18, 5.7], [.2, 5.2], [-.1, 4.5], [-.02, 4.15], [.2, 3.7]]) for (const a of [.5, 1.2, 1.9, 2.6]) blade(u, y, a, .32, .05); for (const [u, y] of [[-.22, 3.1], [.04, 3.2], [-.05, 2.75], [.24, 2.85], [-.28, 2.7]]) blade(u, y, 1.4, .2, .07);
  }

  /** 종탑: 정면 문과 장미창, 옆면 작은 창, 네 면의 두 짝 루버 창, 검은 벽돌 받침이 도는 처마. */
  function bellTower() {
    const { h, z } = tower, sides = [face(0, tower.front, 0, 1), face(h, z, 1, 0), face(-h, z, -1, 0), face(0, tower.back, 0, -1)], mid = 8.9, top = 13.16, crown = 15.02;
    sides.forEach((f, i) => {
      const isFront = i === 0, isBack = i === 3, holes = [], at = i === 1 ? .15 : -.15;
      const door = opening(0, .86, base, 3.25, 1.12, n), rose = circle(0, 6.95, 1.28, fine ? 20 : 8), slit = opening(at, .2, 5.94, 7.2, .28, 3), deep = isFront ? .4 : .14;
      if (isFront) holes.push(door, rose); else if (!isBack) holes.push(slit);
      m.plate(f, box(-h, h, isBack ? 8 : foot, mid), fine ? holes : [], 0, brick, { depth: fine ? deep : 0, eaves: mid });
      if (isFront) entrance(f, door, rose); else if (!isBack) { leaf(f, slit, fine ? -.11 : .03, '#2a2c2e'); if (fine) { hood(f, { u: at, h: .36, spring: 7.4, rise: .32, foot: 7.3 }, { thick: .13 }); m.slab(f, at - .25, at + .25, 5.86, 5.94, 0, .05, trim, 'ftu', plain); } }
      const pair = S.map(s => opening(s * .5, .34, 9.15, 11.9, .62, n)); m.plate(f, box(-h, h, mid, top), fine ? pair : [], 0, brick, { depth: fine ? .34 : 0, eaves: top });
      for (const [j, s] of S.entries()) { leaf(f, pair[j], fine ? -.32 : .03, '#23262a'); if (!fine) continue; for (let y = 9.35; y < 12.3; y += .3) { const q = y < 11.9 ? .34 : .34 * (1 - (y - 11.9) / .75); m.sheet(f, [[s * .5 - q, y, -.06], [s * .5 + q, y, -.06], [s * .5 + q, y + .16, -.28], [s * .5 - q, y + .16, -.28]], fascia, [0, 1, 1], plain); } hood(f, { u: s * .5, h: .5, spring: 11.95, rise: .8, foot: s > 0 ? 11.8 : 11.8 }, { open: s < 0 ? 1 : -1 }); }
      // 가로 띠와 처마 밑 장식 벽돌.
      if (fine) {
        const band = (y0, y1, w) => m.slab(f, -h - w, h + w, y0, y1, 0, w, trim, 'ftu', plain); if (!isBack) band(4.98, 5.16, .1); band(8.78, 8.94, .1); band(top, top + .16, .12); band(14.55, 14.72, .14); band(14.78, crown, .2);
        for (let k = 0; k < 7; k++) { const u = (k - 3) * .47; m.slab(f, u - .17, u + .17, 14.2, 14.36, .05, .17, black, 'flru', plain); m.slab(f, u - .07, u + .07, 13.8, 14.2, .05, .14, black, 'flr', plain); m.slab(f, u - .1, u + .1, 14.44, 14.55, .05, .2, trim, 'flru', plain); }
        for (const s of S) { m.slab(f, s * (h - .13) - .18, s * (h - .13) + .18, 13.72, 14.4, 0, .11, black, 'flru', plain); m.slab(f, s * (h - .1) - .13, s * (h - .1) + .13, 13.42, 13.72, 0, .09, black, 'flru', plain); }
      }
      m.slab(f, -h - .06, h + .06, top, crown, 0, .06, brick, fine ? 'f' : 'fu', { eaves: crown });
    });
    // 앞 모서리마다 부벽 둘: 중간에서 한 번 물러나고 종 층 바닥에서 끝난다.
    for (const s of S) for (const [f, u] of [[sides[0], s * 1.8], [sides[s > 0 ? 1 : 2], -s * (tower.front - .29 - z)]]) pier(f, u, [[5.3, .58, .29], [8.96, .48, .27]]);
    for (const i of [1, 2]) plinth(sides[i], -2.04, 2.04);
    if (fine) [[1.5, base, .52], [1.5, .32, .9], [1.62, .14, 1.26], [1.74, -.06, 1.62], [1.86, -.26, 1.98], [1.98, -.46, 2.34], [2.1, -.66, 2.7]].forEach(([q, y, d], i, all) => m.slab(sides[0], -q, q, all[i + 1] ? all[i + 1][1] - .25 : foot, y, 0, d, granite, 'flrt', plain)); else m.slab(sides[0], -1.7, 1.7, foot, .3, 0, 1.4, granite, 'flrt', plain);
  }

  /** 정면의 문과 열두 잎 장미창. */
  function entrance(f, door, rose) {
    const w = fine ? -.38 : .03, y = 6.95, wood = '#3a2620', ray = (a, r) => [Math.cos(a) * r, y + Math.sin(a) * r]; leaf(f, door, w, wood); leaf(f, rose, w, wood); leaf(f, circle(0, y, 1, fine ? 20 : 8), w + .02, '#6b7d8a', shine);
    leaf(f, box(-.72, .72, base, 3.05), w + .02, '#7a5235', { rough: .75, metal: 0 }); leaf(f, arc(0, .72, 3.28, .92, n), w + .02, '#54626c', shine); if (!fine) return;
    petals(f, 0, 3.28, .86, w + .04, '#4a3a33'); m.bar(f, 0, 1.75, w + .04, [.04, 2.5, .04], '#2b1c14', dark); for (const s of S) for (const u of [.2, .52]) for (let j = 0; j < 5; j++) m.bar(f, s * u, .82 + j * .5, w + .04, [.22, .34, .03], '#61402a', { rough: .75, metal: 0 });
    hood(f, { u: 0, h: 1.02, spring: 3.35, rise: 1.3, foot: 3.25 });
    const rim = '#5b4e47'; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, b = a + Math.PI / 12, c = a - Math.PI / 12; line(f, [ray(b, .24), ray(b, .74), ray(a + .13, .93), ray(a - .13, .93), ray(c, .74)], .04, w + .04, rim); rod(f, ray(a - .27, .225), ray(a + .27, .225), .05, w + .045, rim); rod(f, ray(b, .74), ray(b, 1), .04, w + .04, rim); }
    // 장미창을 두르는 벽돌 눈썹띠: 위 반 바퀴.
    const ring = r => Array.from({ length: 13 }, (_, i) => ray(Math.PI * (1.04 - 1.08 * i / 12), r)); m.band(f, ring(1.46), .1, ring(1.6), .1, trim, plain); m.edge(f, ring(1.6), .1, 0, trim, false, false); m.edge(f, ring(1.46), .1, 0, trim, false, true);
  }

  /** 네모 치마 위의 팔각 첨탑, 네 면의 지붕창, 쇠 십자가. */
  function spire() {
    const { z } = tower, y0 = spireAt(15), y1 = spireAt(16.18), y2 = spireAt(18.1), out = 2.36, a = 1.85, b = 1.1, ends = [face(0, z, 0, 1), face(0, z, 1, 0), face(0, z, -1, 0), face(0, z, 0, -1)];
    turned(m, [0, z], [[2.0, y1 - .1], [.25, 27.2]], 8, slate, { turn: Math.PI / 8, eaves: 28 });
    for (const f of ends) {
      m.sheet(f, [[-out, y0, out], [out, y0, out], [a, y1, a], [-a, y1, a]], slate, [0, 1, 1]); for (const s of S) m.sheet(f, [[s * a, y1, a], [s * b, y2, b], [s * .77, y1, a]], slate, [0, 1, 1]);
      m.slab(f, -out, out, y0 - .1, y0, 1.9, out, fascia, 'fu', plain);
      const low = 16.55, side = 18.25, tip = 19.05, w = 1.98; m.sheet(f, [[-.42, low, w], [.42, low, w], [.42, side, w], [0, tip - .1, w], [-.42, side, w]], fascia, [0, 0, 1], plain); leaf(f, box(-.29, .29, 17.1, 18), w + .03, '#5d6c76', shine);
      for (const s of S) { both([[s * .74, side - .3, w + .26], [0, tip + .1, w + .26], [0, tip + .1, 1.3], [s * .74, side - .3, 1.45]].map(p => m.on(f, ...p)), slate, [s * f.tx, 1, s * f.tz]); if (fine) { m.sheet(f, [[s * .74, side - .3, w + .26], [0, tip + .1, w + .26], [0, tip - .08, w + .26], [s * .62, side - .3, w + .26]], fascia, [0, 0, 1], plain); m.slab(f, s * .42, s * .42, low, side, 1.4, w, slate, s > 0 ? 'r' : 'l', plain); } }
      if (fine) { m.bar(f, 0, 17.55, w + .05, [.05, .9, .04], '#2c2c2b', dark); m.bar(f, 0, 17.6, w + .05, [.58, .05, .04], '#2c2c2b', dark); }
    }
    spun(m, [0, z], [[.25, 27.05], [.38, 27.2], [.4, 27.45], [.12, 27.62]], fine ? 10 : 6, '#3f4240', dark);
    const f = face(0, z, 0, 1), iron = '#33312e', q = (u, y, c, d) => m.bar(f, u, y, 0, [c, d, .07], iron, { rough: .5, metal: .5 }); q(0, 28.95, .07, 2.7); q(0, 29.3, 1.2, .07); if (!fine) return;
    for (const s of S) { q(s * .56, 29.3, .07, .3); q(s * .42, 29.3, .05, .2); q(0, 29.3 + s * .5, .3, .05); for (const k of S) rod(f, [s * .1, 29.3 + k * .1], [s * .3, 29.3 + k * .3], .05, .02, iron); }
  }
}
