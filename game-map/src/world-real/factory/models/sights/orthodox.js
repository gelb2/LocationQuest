// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#한국정교회-성-니콜라스-대성당)
// 한국정교회 성 니콜라스 대성당(조창한 설계, 1968): 네 팔에 활꼴 지붕을 얹은 십자 평면의 가운데에 초록 동판 돔이 선 비잔틴 성당. 앞에는 아치 셋의 현관이 있고 그 왼쪽에 종 다섯을 단 아치 종탑이 따로 선다.
// 흰 벽은 지도의 한낮 빛에서 L7 명동 낮 사진의 흰 벽 밝기가 나오는 반사율(46%)로 칠한다. 순백으로 칠하면 저녁 해에 하얗게 번진다. 테와 모자이크는 벽과의 밝기 비를 지킨다.
// 원점은 대조표 윤곽의 가운데이고 동쪽 정면이 +z다. 높이 0은 앞마당이다. 북동쪽 마당에서 찍은 사진 한 장에서 푼 카메라로 높이와 칸 자리를 쟀다.
import { Mason, face } from '../mason.js';
import { arc, circle, opening } from '../gothic.js';
import { ball, spun, turned } from './round-parts.js';

const cz = -3.25, floor = .6, eave = 7.9, base = -2, S = [-1, 1], half = 5.65, armEnd = 9.7, front = 10, armHalf = 5.15;

export function orthodoxNicholas(lib, options) {
  const m = new Mason(lib, options), { fine } = m, n = fine ? 14 : 5, k = fine ? 5 : 2;
  const white = m.finish('stucco', '#b5b4b1', .3, .4), trim = m.finish('stucco', '#b8b8b8', .2, .25), brick = m.finish('brick', '#8f4a35', .3, .35), tile = m.finish('roof-tile', '#6a4339', .3, .4), flash = m.finish('concrete', '#8b8d8b', .3, .4), copper = m.finish('metal-cassette', '#8cb8a1', .3, .35), grey = m.finish('concrete', '#969e9b', .35, .5), step = m.finish('stone', '#9c7b66', .35, .5), red = m.finish('roof-tile', '#93493a', .3, .35);
  const glass = { rough: .22, metal: .3, glow: .1 }, matte = { rough: .9, metal: 0 }, dark = '#2b3236', leaf = (f, path, w, color = dark, finish = glass) => m.leaf(f, path.map(([u, y]) => [u, y, w]), color, finish), sheet = (f, path, w, finish, eaves = 9) => m.sheet(f, path.map(([u, y]) => [u, y, w]), finish, [0, 0, 1], { eaves });
  const rect = (a, b, y0, y1) => [[a, y0], [b, y0], [b, y1], [a, y1]], loop = p => [...p, p[0]];
  /** 반폭 h, 시작 높이 y0, 올림 rise의 활꼴. 왼쪽에서 오른쪽으로. */
  const seg = (h, y0, rise, count = n) => { const R = (h * h + rise * rise) / (2 * rise), a = Math.asin(Math.min(1, h / R)) * (rise > h ? -1 : 1), end = rise > h ? Math.PI + a : a; return Array.from({ length: count + 1 }, (_, i) => { const t = -end + 2 * end * i / count; return [Math.sin(t) * R, y0 + rise - R + Math.cos(t) * R]; }); };
  /** 길을 벽면의 안팎으로 밀어낸 지붕면. */
  const vault = (f, path, w0, w1, finish, up = 1) => { for (let i = 1; i < path.length; i++) { const [a, b] = [path[i - 1], path[i]], d = [-(b[1] - a[1]) * up, (b[0] - a[0]) * up]; m.sheet(f, [[...a, w0], [...b, w0], [...b, w1], [...a, w1]], finish, [...d, 0], { eaves: null }); } };

  /** 벽돌을 깐 아치 벽감 안에 흰 판을 세우고 위에 반원 창, 아래에 네모 창을 둔 칸. */
  const bay = (f, u) => {
    const slab = opening(u, .43, floor, 5.78, .43, fine ? 4 : 2), up = opening(u, .25, 5, 5.65, .25, 3), low = rect(u - .25, u + .25, 2.05, 3.8);
    if (!fine) { leaf(f, opening(u, .8, floor, 6.4, .8, 2), .03, '#7d4030', matte); leaf(f, slab, .05, '#b1b0ad', matte); leaf(f, up, .07); leaf(f, low, .07); return; }
    const back = -.5, w = back + .22; sheet(f, opening(u, .8, floor, 6.4, .8, k).toReversed(), back, brick, 7.2); m.slab(f, u - .8, u + .8, floor, floor + .03, back, .012, brick, 'ft', { eaves: null });
    m.edge(f, slab, w, back, trim, false, false); m.band(f, opening(u, .27, floor, 5.62, .27, 4), w, slab, w, trim, { eaves: null }); sheet(f, opening(u, .27, floor, 5.62, .27, 4).toReversed(), w - .06, white, 6.2); leaf(f, up, w - .04); leaf(f, low, w - .04); m.slab(f, u - .27, u + .27, 3.8, 3.88, w - .06, w + .02, trim, 'fu', { eaves: null });
  };
  /** 옆벽: a~b 사이에 칸 자리 list를 둔다. */
  const side = (f, a, b, list) => { m.plate(f, rect(a, b, base, eave), fine ? list.map(u => opening(u, .8, floor, 6.4, .8, k)) : [], 0, white, { depth: .5, eaves: eave }); for (const u of list) bay(f, u); };
  /** 둥근 창: 두꺼운 흰 테와 십자 살. */
  const round = (f, y, r, w) => { leaf(f, circle(0, y, r, fine ? 18 : 8), w + .02); if (!fine) return; const [a, b] = [loop(circle(0, y, r, 18)), loop(circle(0, y, r + .36, 18))]; m.band(f, a, w + .2, b, w + .2, trim, { eaves: null }); m.edge(f, a, w + .2, w, trim, false, true); m.edge(f, b, w + .2, w, trim, false, false); m.bar(f, 0, y, w + .04, [.07, r * 2, .05], '#4a4f50', { rough: .6 }); m.bar(f, 0, y, w + .04, [r * 2, .07, .05], '#4a4f50', { rough: .6 }); };
  /** 끝이 세 잎으로 벌어진 십자가. y는 발치, h는 높이. */
  const cross = (f, u, y, h, arm, w, color) => {
    const t = .085, mid = y + h * .68, bud = fine ? 6 : 0, finish = { rough: .6, metal: .3 }; m.bar(f, u, y + h * .46, w, [t * 2, h * .92, t * 1.6], color, finish); m.bar(f, u, mid, w, [arm * 2, t * 2, t * 1.6], color, finish);
    if (bud) for (const [du, dy] of [[-arm, 0], [arm, 0], [0, h * .3]]) for (const [a, b] of [[0, 0], [t * 1.3, 0], [-t * 1.3, 0], [0, t * 1.3], [0, -t * 1.3]]) if (Math.sign(a) !== -Math.sign(du) || !du) m.leaf(f, circle(u + du + a, mid + dy + b, t * 1.25, bud).map(([p, q]) => [p, q, w + t * .85]), color, finish);
  };
  /** 활꼴 박공벽: 난간벽이 지붕보다 높고 가운데가 활꼴 벽감으로 들어간다. */
  const gable = (f, h, rise, recess, windowY, r) => {
    const top = seg(h, eave + .1, rise), niche = [[-recess[0], base], ...seg(...recess), [recess[0], base]], w = -.5;
    m.plate(f, [[-h, base], ...fine ? [[-recess[0], base], ...seg(...recess), [recess[0], base]] : [], [h, base], ...top.toReversed()], [], 0, white, { eaves: 10.7 }); if (fine) { sheet(f, niche.toReversed(), w, white, 9.5); m.edge(f, niche, 0, w, white, false, true); }
    round(f, windowY, r, fine ? w : .02); vault(f, top, 0, -.45, flash); if (fine) { const low = seg(h, eave - .15, rise); m.band(face(f.ox - f.nx * .45, f.oz - f.nz * .45, -f.nx, -f.nz), low.map(([u, y]) => [-u, y]), 0, top.map(([u, y]) => [-u, y]), 0, white, { eaves: null }); }
    if (f.nx >= 0) cross(f, 0, 9.8, 2.3, .4, .12, '#5b5450'); // 남쪽 박공은 사진이 없어 비워 둔다.
  };

  // ── 십자의 네 팔: 활꼴 기와지붕과 아치 칸이 늘어선 옆벽.
  const arch = seg(half + .22, eave, 2.55), wing = seg(armHalf + .22, eave, 2.5), low = -8.4, west = -12.4;
  const F = face(0, front, 0, 1); gable(F, half, 2.78, [4.35, 7.6, 1.9], 7.65, .93); vault(F, arch, -.42, -(front - 2), tile);
  const B = face(0, west, 0, -1); m.plate(B, [[-half, base], [half, base], ...seg(half, eave + .1, 2.78).toReversed()], [], 0, white, { eaves: 10.7 }); vault(B, seg(half, eave + .1, 2.78), 0, -.45, flash); vault(B, arch, -.42, west - low + -0, tile);
  for (const s of S) {
    const f = face(s * half, 0, s, 0), U = z => -s * z, span = (a, b) => [U(a), U(b)].sort((p, q) => p - q); side(f, ...span(1.9, front), [8.55, 6.53, 4.5, 2.48 + .3].map(U)); side(f, ...span(west, low), [-9.4, -11.4].map(U));
    for (const [z, d] of [[1.9, 1], [low, -1]]) { const g = face(0, z, 0, d), [a, b] = [s * d * half, s * d * armEnd].sort((p, q) => p - q); side(g, a, b, [6.7, 8.62].map(x => s * d * x)); }
    const E = face(s * armEnd, cz, s, 0); gable(E, armHalf, 2.5, [3.6, 6.1, 2.85], 7.2, .93); vault(E, wing, -.42, -(armEnd - 5.2), tile);
    // 팔 끝의 옆문: 앞으로 나온 아치 테, 나무문과 그 위의 반원 창.
    const w = fine ? -.5 : 0; if (fine) { const a = opening(0, 1.8, floor, 2.55, 1.8, 6), b = opening(0, 2.35, floor, 2.55, 2.35, 6); m.band(E, a, w + .6, b, w + .6, trim, { eaves: null }); m.edge(E, a, w + .6, w, trim, false, true); m.edge(E, b, w + .6, w, trim, false, false); }
    leaf(E, opening(0, .8, 2.75, 3.1, .8, fine ? 5 : 2), w + .04); leaf(E, rect(-.8, .8, floor, 2.7), w + .04, '#6a4630', matte); if (fine) for (const u of [-.4, .4]) for (const y of [1.15, 2.05]) m.bar(E, u, y, w + .06, [.55, .7, .05], '#7c5439', { rough: .7 });
    if (fine) m.slab(f, ...span(1.9, front), eave - .1, eave + .02, 0, .12, tile, 'fu', { eaves: null });
  }
  // 서쪽의 반원 제단.
  turned(m, [0, west], [[3.2, base], [3.2, 6.2]], fine ? 12 : 6, white, { from: Math.PI, to: Math.PI * 2, squash: .73 }); turned(m, [0, west], [[3.4, 6.2], [2.5, 7.4], [1.3, 8.05], [.02, 8.25]], fine ? 12 : 6, tile, { from: Math.PI, to: Math.PI * 2, squash: .73, eaves: null });

  // ── 가운데: 네모난 받침, 창 열여섯 쌍이 도는 북, 초록 동판 돔과 십자가.
  m.box(-5.4, 5.4, eave, 10.7, cz - 5.15, cz + 5.15, white, 'fblr'); m.block([-5.6, 5.6, cz - 5.35, cz + 5.35], 10.68, [-4.6, 4.6, cz - 4.4, cz + 4.4], 10.95, tile, 'fblrt', { eaves: null });
  const c = [0, cz], sides = 32; turned(m, c, [[5.1, 10.6], [5.1, 12.7]], fine ? sides : 16, white, { eaves: 12.7 });
  for (let i = 0; i < 16; i++) {
    const a = (i + .45) * Math.PI / 8, f = face(Math.sin(a) * 5.04, cz + Math.cos(a) * 5.04, Math.sin(a), Math.cos(a)), w = fine ? .1 : .14, head = 12.18; if (!fine) { leaf(f, [[-.78, 10.95], [.78, 10.95], [.78, 11.75], [0, 12.18], [-.78, 11.75]], w, '#4f676b'); continue; }
    for (const s of S) { const p = [[s * .06, 10.93], [s * .84, 10.93], [s * .84, 11.78], [s * .55, 12.04], [s * .06, head]]; leaf(f, s > 0 ? p : p.toReversed(), w, '#59777a'); for (const [q, r] of [[.06, .12], [.78, .84]]) leaf(f, [[s * q, 10.93], [s * r, 10.93], [s * r, q < .5 ? head - .03 : 11.8], [s * q, q < .5 ? head : 11.86]], w + .02, '#2f3638', matte); }
    const b = a + Math.PI / 16, g = face(Math.sin(b) * 5.05, cz + Math.cos(b) * 5.05, Math.sin(b), Math.cos(b)); m.slab(g, -.09, .09, 10.75, 12.62, 0, .2, trim, 'flr', { eaves: null });
  }
  turned(m, c, [[5.1, 12.6], [5.55, 12.66], [5.55, 12.78]], fine ? sides : 16, m.finish('concrete', '#4b4f4c', .3, .4), { eaves: null }); turned(m, c, ball(12.75, 5.48, 0, 90, fine ? 10 : 4, 1.01), fine ? 40 : 16, copper, { eaves: null, smooth: true });
  cross(face(0, cz, 0, 1), 0, 18.2, 2, .45, 0, '#93b7a4');

  // ── 앞 현관: 큰 아치 하나와 양옆 작은 아치. 활꼴 지붕 셋이 성당 정면까지 이어진다.
  const P = face(.1, 14.25, 0, 1), deep = -(14.25 - front) - .3, porch = [[-2.72, 1], [0, 1.5], [2.72, 1]], spring = 4.5, thick = .24;
  arcade(P, porch, thick, spring, floor, .85, true); vault(P, skyline(porch, thick, spring), 0, deep, grey);
  for (const [u, h] of porch) if (fine) vault(P, arc(u, h, spring, h, 5), -.85, deep, white, -1);
  for (const u of [-3.84, -1.61, 1.61, 3.84]) { const [x, , z] = m.on(P, u, 0, 0); m.box(x - .12, x + .12, floor, spring, z - .85, z, white, fine ? 'blr' : 'fblr'); if (fine) m.slab(P, u - .12, u + .12, spring - .01, spring, deep, -.85, white, 'u'); }
  // 나무문과 그 위의 성 니콜라스 모자이크.
  const door = face(.1, front, 0, 1), dw = fine ? -.48 : .02; leaf(door, rect(-1.2, 1.2, floor, 3.5), dw, '#8a5733', matte); leaf(door, arc(0, 1.3, 3.5, 1.3, fine ? 7 : 3), dw, '#9b8957', { rough: .4, metal: .4, glow: .15 });
  if (fine) { m.band(door, arc(0, 1.3, 3.5, 1.3, 7), dw + .08, arc(0, 1.3, 3.5, 1.3, 7, .24), dw + .08, m.finish('stucco', '#9e9176', .2, .3), { eaves: null }); m.bar(door, 0, 3.5, dw + .06, [2.6, .12, .12], '#a8703f', { rough: .7 }); for (const u of [-.6, .6]) for (const [y, h] of [[1.2, .85], [2.6, 1.4]]) m.bar(door, u, y, dw + .04, [.85, h, .06], '#9c653b', { rough: .7 }); m.bar(door, 0, 2.05, dw + .05, [.05, 2.9, .06], '#53331d', { rough: .8 }); mosaic(door, dw + .02); }

  // ── 앞마당 바닥과 계단.
  m.box(-11.2, 4.4, base, floor, front - .5, 14.4 + .55, m.finish('stone', '#a99d8e', .35, .5), 'fblrt', { eaves: null }); for (let i = 0; i < 4; i++) m.box(-11.2, 4.4, base, floor - .15 * (i + 1) + .001 * i, 14.95 + .32 * i, 14.95 + .32 * (i + 1), step, fine ? 'flrt' : 'ft', { eaves: null });
  m.box(half, 7.9, base, floor, 2, front - .5, m.finish('stone', '#a99d8e', .35, .5), 'frt', { eaves: null });
  if (fine) { const rail = face(7.8, 0, 1, 0); for (let i = 0; i <= 6; i++) m.bar(rail, -2.2 - i * 1.2, floor + .55, 0, [.06, 1.1, .06], '#4a4745', { rough: .6 }); for (const y of [.12, 1.08]) m.bar(rail, -5.8, floor + y, 0, [7.3, .06, .06], '#4a4745', { rough: .6 }); for (let i = 0; i < 48; i++) m.leaf(rail, rect(-2.25 - i * .15, -2.22 - i * .15, floor + .12, floor + 1.08).map(([u, y]) => [u, y, 0]), '#4a4745', { rough: .6 }); }
  bellTower(-8.8, 13.1);
  return m.build('한국정교회 성 니콜라스 대성당');

  /** 아치 여럿의 바깥 윤곽(위쪽 선)을 왼쪽에서 오른쪽으로 잇는다. arches = [[가운데, 안쪽 반폭], …] */
  function skyline(arches, t, y0) {
    const from = arches[0][0] - arches[0][1] - t, to = arches.at(-1)[0] + arches.at(-1)[1] + t, count = arches.length * (fine ? 12 : 5), top = u => Math.max(y0, ...arches.map(([c, h]) => y0 + Math.sqrt(Math.max(0, (h + t) ** 2 - (u - c) ** 2)))), out = [];
    for (const [i, [c, h]] of arches.entries()) for (let j = 0; j <= count / arches.length; j++) { const u = c - Math.cos(Math.PI * j / (count / arches.length)) * (h + t); if (u < from - .001 || u > to + .001 || arches.some(([d, g], q) => q !== i && Math.abs(u - d) < g + t - .001 && Math.sqrt((g + t) ** 2 - (u - d) ** 2) > Math.sqrt(Math.max(0, (h + t) ** 2 - (u - c) ** 2)) + .001)) continue; out.push([u, top(u)]); }
    return out.sort((a, b) => a[0] - b[0]);
  }
  /** 바닥까지 트인 아치가 늘어선 벽: 앞면, 안쪽 면, (open이면) 뒷면. */
  function arcade(f, arches, t, y0, y1, depth, open) {
    const top = skyline(arches, t, y0), inner = arches.flatMap(([u, h]) => opening(u, h, y1, y0, h, k)), path = [[top[0][0], y1], ...inner, [top.at(-1)[0], y1], ...top.toReversed()]; m.plate(f, path, [], 0, white, { eaves: 8 });
    if (!fine) return; for (const [u, h] of arches) m.edge(f, opening(u, h, y1, y0, h, k), 0, -depth, white, false, true); if (open) m.plate(face(f.ox - f.nx * depth, f.oz - f.nz * depth, -f.nx, -f.nz), path.map(([u, y]) => [-u, y]).toReversed(), [], 0, white, { eaves: 8 });
  }
  /** 네 면이 아치로 트인 종탑. 활꼴 지붕 넷이 만나는 가운데에 붉은 작은 돔을 얹고 안에 종 다섯을 단다. */
  function bellTower(x, z) {
    const r = 1.52, y0 = 6.3, a = [[0, 1.2]], t = r - 1.2;
    for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) { const f = face(x + dx * r, z + dz * r, dx, dz); arcade(f, a, t, y0, floor, .4, true); vault(f, skyline(a, t, y0), 0, -r, white); }
    turned(m, [x, z], [[1.34, 7.5], [1.34, 8.2]], fine ? 14 : 8, white, { eaves: null }); turned(m, [x, z], [[1.45, 8.18], ...ball(8.2, 1.36, 0, 90, fine ? 5 : 2, .82).slice(1)], fine ? 14 : 8, red, { eaves: null, smooth: true });
    for (const [bx, bz, s] of fine ? [[0, 0, 1], [.68, .1, .72], [-.68, -.1, .72], [.1, .68, .6], [-.1, -.68, .6]] : [[0, 0, 1.2]]) spun(m, [x + bx, z + bz], [[.42, 6.2], [.33, 6.32], [.24, 6.62], [.17, 6.78], [.02, 6.84]].map(([q, y]) => [q * s, 6.86 + (y - 6.86) * s]), fine ? 10 : 5, '#3b3a34', { rough: .5, metal: .6 }); if (fine) for (const d of [-.68, 0, .68]) m.bar(face(x, z, 0, 1), d, 6.92, 0, [.09, .1, 2.5], '#4a4038', { rough: .8 });
  }
  /** 금빛 바탕의 성인 반신상: 후광, 머리와 수염, 자주색 겉옷, 흰 어깨띠. 바탕의 글자는 작아서 두지 않는다. */
  function mosaic(f, w) {
    const part = (path, dy, color, d) => leaf(f, path.map(([u, y]) => [u, y + dy]), w + d, color, { rough: .5, metal: .1, glow: .1 });
    part([[-.62, 0], [.62, 0], [.5, .38], [.2, .56], [-.2, .56], [-.5, .38]], 3.57, '#543b4a', .01); part(circle(0, .78, .33, 14), 3.57, '#907628', .012); part(circle(0, .78, .29, 14), 3.57, '#aa9c65', .015);
    part(circle(0, .81, .165, 12), 3.57, '#8c867a', .018); part([[-.12, .72], [.12, .72], [.13, .84], [.08, .91], [-.08, .91], [-.13, .84]], 3.57, '#8a684c', .021); part([[-.13, .76], [-.11, .62], [0, .53], [.11, .62], [.13, .76], [.07, .73], [-.07, .73]], 3.57, '#948f85', .024);
    for (const s of S) { part(rect(s * .055 - .022, s * .055 + .022, .8, .825), 3.57, '#271d15', .024); part(rect(s * .055 - .032, s * .055 + .032, .845, .857), 3.57, '#574737', .024); } part(rect(-.014, .014, .75, .83), 3.57, '#745336', .024); part(rect(-.04, .04, .712, .724), 3.57, '#633e31', .027); for (const s of S) { part([[s * .1, .54], [s * .24, .5], [s * .16, 0], [s * .02, 0]], 3.57, '#a5a195', .018); for (const y of [.36, .16]) { part(rect(s * (.06 + y * .17) - .012 + s * .03, s * (.06 + y * .17) + .012 + s * .03, y - .05, y + .05), 3.57, '#352731', .021); part(rect(s * (.06 + y * .17) - .04 + s * .03, s * (.06 + y * .17) + .04 + s * .03, y - .012, y + .012), 3.57, '#352731', .021); } } part(rect(.18, .42, .1, .4), 3.57, '#aca79b', .026); part(rect(.24, .36, .17, .33), 3.57, '#416250', .03);
  }
}
