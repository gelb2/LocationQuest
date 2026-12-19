// 서울 건물 제작기 · 재질 적층 1단계와 2단계: 기본 재질 + 실제 축척의 반복 무늬.
// 정본: design/ASSET-BUILD-CANON.md '텍스처·재질 제작'. 한 장의 타일은 tile[0] x tile[1] 미터를 덮고, 모든 무늬(벽돌 한 장 22 x 7.5 cm,
// 타일 15 cm, 석재 60 x 30 cm, 거푸집 1.2 m, 기와 20 cm, 커튼월 1.5 m)를 그 미터 값으로 그린다. 순수 배열 연산이라 Node와 브라우저에서 같다.
// 채널: color = 알베도 RGB + 금속성 A, data = 법선 X + 법선 Y + 거칠기 + 주변광 차폐.

import finishes from './finishes.json' with { type: 'json' };

export const SIZE = 512;
export const REPEAT = 4;

const hash = (x, y, seed) => {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const wrap = (i, p) => ((i % p) + p) % p;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

/** 격자 주기 px, py로 이어 붙는 값 잡음. x, y는 격자 단위. */
export function noise(x, y, px, py, seed = 0) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const v = (i, j) => hash(wrap(x0 + i, px), wrap(y0 + j, py), seed);
  return mix(mix(v(0, 0), v(1, 0), sx), mix(v(0, 1), v(1, 1), sx), sy);
}
/** 한 타일을 정수 번 감는 여러 옥타브 잡음. u, v는 0..1. */
export function fbm(u, v, base, seed = 0, octaves = 4, ratio = 1) {
  let sum = 0, amp = 1, norm = 0;
  for (let o = 0; o < octaves; o++) {
    const f = base * 2 ** o;
    sum += amp * noise(u * f, v * f * ratio, f, Math.max(1, Math.round(f * ratio)), seed + o * 17);
    norm += amp; amp *= .5;
  }
  return sum / norm;
}
/** 타일을 정수 번 감는 셀 거리(돌·균열). 가장 가까운 점까지 거리, 두 번째 거리, 셀 번호. */
export function worley(u, v, cells, seed = 0) {
  const x = u * cells, y = v * cells, ix = Math.floor(x), iy = Math.floor(y);
  let d1 = 9, d2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = ix + i, cy = iy + j, wx = wrap(cx, cells), wy = wrap(cy, cells);
    const px = cx + .15 + .7 * hash(wx, wy, seed), py = cy + .15 + .7 * hash(wx, wy, seed + 5), d = Math.hypot(x - px, y - py);
    if (d < d1) { d2 = d1; d1 = d; id = wx + wy * cells; } else if (d < d2) d2 = d;
  }
  return { d1, d2, id };
}

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;

/** 마감 24종(finishes.json). 모두 REPEAT = 4 m 한 장, 512 화소 = 1 m에 128 화소. 지붕 3종은 roof: true. */
export const KINDS = finishes.map(f => ({ ...f, name: f.id, tile: [REPEAT, REPEAT], metal: f.metalness, pattern: f.unitM[0] ? `낱장 ${f.unitM[0]}${f.unitM[1] ? ' x ' + f.unitM[1] : ''} m` : '무늬 없음' }));
export const layerOf = Object.fromEntries(KINDS.map(k => [k.id, k.layer]));
const spec = Object.fromEntries(finishes.map(f => [f.id, f]));

/** 4 m를 정수 칸으로 나눈 실제 낱장 크기. even이면 짝수 칸(엇갈려 쌓아도 이음새가 맞는다). */
const fit = (u, even = false) => { let n = Math.max(1, Math.round(REPEAT / u)); if (even && n % 2) n++; return REPEAT / n; };
/** 낱장 격자: 낱장 안 좌표와 가장자리까지 거리. */
function cell(x, y, uw, uh, stagger) {
  const w = fit(uw), h = fit(uh, stagger), row = Math.floor(y / h), sx = x + (stagger && row & 1 ? w / 2 : 0), col = Math.floor(sx / w);
  const fx = sx - col * w, fy = y - row * h, cols = Math.round(REPEAT / w), rows = Math.round(REPEAT / h);
  return { fx, fy, w, h, id: wrap(col, cols) + wrap(row, rows) * cols, edge: Math.min(fx, w - fx, fy, h - fy), col, row };
}
const tone = (id, a) => hash(id, a, 31);

/** 낱장을 줄눈으로 쌓는 재료의 공통 틀. paint(id, u, v, c, o)가 낱장 색을 칠한다. */
function masonry(name, paint, { stagger = false, bevel = .0008, roughTile, aoSpan = .006, relief = () => 0 } = {}) {
  const f = spec[name], [uw, uh] = f.unitM, jw = f.joint.mm / 1000, jd = f.joint.depthMm / 1000;
  return (u, v, o) => {
    const x = u * REPEAT, y = v * REPEAT, c = cell(x, y, uw, uh, stagger), e = c.edge - jw / 2, body = smooth(0, Math.max(.0012, bevel * 2), e);
    paint(c.id, u, v, c, o);
    const mortar = .6 + .1 * noise(u * 90, v * 90, 90, 90, 8);
    for (let k = 0; k < 3; k++) o.rgb[k] = mix(mortar * [.92, .9, .84][k], o.rgb[k], body);
    o.h = -jd * (1 - body) + relief(c.id, u, v, c) - bevel * (1 - smooth(0, Math.max(.01, bevel * 6), e)); o.r = mix(.97, roughTile ?? f.roughness, body) + (o.rv ?? 0); o.ao = mix(.5, 1, smooth(0, aoSpan, e)); o.m = 0;
  };
}
const speckle = (u, v, n, seed) => noise(u * n, v * n, n, n, seed);

const G = {
  brick: masonry('brick', (id, u, v, c, o) => {
    const t = tone(id, 3), glaze = hash(id, 9, 12) > .88 ? .72 : 1, sp = speckle(u, v, 512, 3), cl = fbm(u, v, 3, 5, 3);
    o.rgb = [(.56 + .1 * t) * glaze * (.9 + .2 * sp) * (.93 + .14 * cl), (.27 + .06 * t) * glaze * (.9 + .2 * sp) * (.93 + .14 * cl), (.20 + .05 * t) * glaze * (.9 + .2 * sp) * (.93 + .14 * cl)];
  }, { stagger: true }),
  'long-brick': masonry('long-brick', (id, u, v, c, o) => { const t = tone(id, 4), sp = speckle(u, v, 512, 4); o.rgb = [(.66 + .06 * t) * (.92 + .16 * sp), (.64 + .06 * t) * (.92 + .16 * sp), (.58 + .05 * t) * (.92 + .16 * sp)]; }, { stagger: true }),
  block: masonry('block', (id, u, v, c, o) => { const t = tone(id, 5), sp = speckle(u, v, 400, 5), pit = hash(Math.floor(u * 600), Math.floor(v * 600), 6) > .97 ? .78 : 1; const g = (.62 + .06 * t) * (.9 + .2 * sp) * pit; o.rgb = [g, g * .98, g * .93]; }, { stagger: true }),
  tile: masonry('tile', (id, u, v, c, o) => { const t = tone(id, 6), sh = noise(u * 8, v * 8, 8, 8, 2); const g = .74 + .09 * t + .04 * sh; o.rgb = [g, g * .97, g * .92]; o.rv = -.1 + .1 * t; }, { roughTile: .35, bevel: .003 }),
  mosaic: masonry('mosaic', (id, u, v, c, o) => { const t = tone(id, 7), g = .70 + .12 * t; o.rgb = [g, g * .98, g * .94]; }, { roughTile: .3, bevel: .0015, aoSpan: .004 }),
  stone: masonry('stone', stoneColor, { stagger: true, bevel: .003 }),
  'stone-large': masonry('stone-large', stoneColor, { stagger: false, bevel: .003 }),
  'stone-rough': masonry('stone-rough', stoneColor, { stagger: true, relief: (id, u, v, c) => (.004 + .01 * hash(id, 2, 81)) * (1 - Math.min(1, Math.hypot(c.fx - c.w / 2, c.fy - c.h / 2) / c.w)) + .0015 * speckle(u, v, 300, 81) }),
  terracotta: masonry('terracotta', (id, u, v, c, o) => {
    const t = tone(id, 8), groove = Math.abs(c.fx % .1 - .05) < .004 ? .86 : 1, g = (.66 + .06 * t) * groove;
    o.rgb = [g, g * .55, g * .38];
  }, { bevel: .003 }),
  'glass-block': masonry('glass-block', (id, u, v, c, o) => { const t = tone(id, 9), d = Math.hypot(c.fx / c.w - .5, c.fy / c.h - .5); const g = .62 + .12 * t - .15 * d; o.rgb = [g * .88, g * .98, g * .96]; o.rv = -.1; }, { roughTile: .15 }),
  concrete(u, v, o) {
    const f = spec.concrete, x = u * REPEAT, y = v * REPEAT, w = fit(1.8), h = fit(.9), jx = Math.min(x % w, w - x % w), jy = Math.min(y % h, y % h > h / 2 ? h - y % h : y % h), joint = Math.min(jx, jy);
    const line = 1 - smooth(.002, .006, joint), tie = fit(.45), hx = (x % tie) - tie / 2, hy = (y % tie) - tie / 2, hole = 1 - smooth(.010, .014, Math.hypot(hx, hy));
    const mott = fbm(u, v, 4, 41, 5), pores = hash(Math.floor(u * 600), Math.floor(v * 600), 9) > .985 ? 1 : 0, board = noise(u * 6, v * 220, 6, 220, 4);
    const g = .52 + .08 * (mott - .5) + .02 * (board - .5) - .12 * pores - .10 * line - .22 * hole;
    o.rgb = [g, g * .985, g * .95]; o.h = -.004 * line - .01 * hole - .0012 * pores + .0006 * board + .002 * line * 0; o.r = f.roughness + .04 - .08 * mott; o.ao = 1 - .5 * hole - .25 * line - .3 * pores; o.m = 0;
  },
  stucco(u, v, o) {
    const sand = speckle(u, v, 500, 3), sand2 = speckle(u, v, 180, 7), swirl = fbm(u, v, 3, 81, 4), w = worley(u, v, 5, 83), crack = w.id % 5 === 0 ? 1 - smooth(.004, .02, w.d2 - w.d1) : 0;
    const g = .80 + .09 * (swirl - .5) + .06 * (sand - .5) + .04 * (sand2 - .5) - .16 * crack;
    o.rgb = [g, g * .985, g * .955]; o.h = .0016 * (sand - .5) + .0010 * (sand2 - .5) - .0015 * crack; o.r = .93 + .04 * sand; o.ao = 1 - .3 * crack - .08 * (1 - sand); o.m = 0;
  },
  'stucco-line': (u, v, o) => { G.stucco(u, v, o); lines(u, v, o, spec['stucco-line']); },
  tower: (u, v, o) => {
    G.stucco(u, v, o); lines(u, v, o, spec.tower);
    // 다섯 칸에 한 칸은 아래 위로 이어 칠한 띠.
    if (Math.floor(u * REPEAT / (REPEAT / 5)) === 2) { o.rgb = o.rgb.map((c, i) => c * [.88, .84, .78][i]); }
  },
  hanok(u, v, o) {
    G.stucco(u, v, o);
    // 한옥 벽: 2 m마다 서는 가는 기둥, 처마 밑 창방 한 줄(이 4 m 칸의 위쪽 0.12 m). 2 m마다 가로띠를 두면 서양식 목조 벽으로 보인다.
    const x = u * REPEAT, y = v * REPEAT, bay = REPEAT / 2, px = Math.min(x % bay, bay - x % bay), tim = px < .045 || y < .12 ? 1 : 0;
    const grain = noise(u * 12, v * 300, 12, 300, 5);
    if (tim) { o.rgb = [.43 + .08 * grain, .30 + .06 * grain, .20 + .04 * grain]; o.h = .012; o.r = .78; o.ao = .9; }
    else o.rgb = o.rgb.map((c, i) => c * [1.02, 1.0, .95][i]);
  },
  glass(u, v, o) {
    const f = spec.glass, x = u * REPEAT, y = v * REPEAT, pane = fit(1.5), px = x % pane, py = y % pane, edge = Math.min(px, pane - px, py, pane - py), fr = 1 - smooth(.022, .028, edge), cap = 1 - smooth(.005, .008, Math.abs(edge - .021));
    const id = Math.floor(x / pane) + Math.floor(y / pane) * 3, t = hash(id, 2, 71), grad = (px + (pane - py)) / (2 * pane), sky = smooth(0, 1, grad) * .12 + fbm(u, v, 2, 72, 3) * .05;
    const gl = [.10 + .03 * t + sky * .6, .17 + .03 * t + sky * .8, .20 + .035 * t + sky];
    o.rgb = gl.map((c, i) => mix(c, [.34, .36, .37][i] * (1 - .35 * cap), fr));
    o.h = fr * .006 + cap * .002; o.r = mix(f.roughness + .0 * t, .4, fr); o.ao = mix(1, .55, fr); o.m = mix(.3, .6, fr);
  },
  'metal-cassette'(u, v, o) {
    const f = spec['metal-cassette'], x = u * REPEAT, y = v * REPEAT, w = fit(1.2), h = fit(.8), px = x % w, py = y % h, id = Math.floor(x / w) + Math.floor(y / h) * 4, e = Math.min(px, w - px, py, h - py);
    const gap = 1 - smooth(.004, .014, e), tn = tone(id, 11), brush = noise(u * 30, v * 3, 30, 3, 6), dent = fbm(u, v, 3, 52, 3);
    const g = .6 + .04 * tn + .04 * (brush - .5) + .03 * (dent - .5), screw = [[.04, .04], [w - .04, .04], [.04, h - .04], [w - .04, h - .04]].some(([sx, sy]) => Math.hypot(px - sx, py - sy) < .008);
    o.rgb = [g * (1 - .5 * gap) * .94, g * (1 - .5 * gap) * .96, g * (1 - .5 * gap)]; if (screw) o.rgb = o.rgb.map(c => c * .6);
    o.h = -.015 * gap + (screw ? .002 : 0); o.r = f.roughness + .06 * (brush - .5) + .1 * gap; o.ao = 1 - .5 * gap; o.m = .75 * (1 - .4 * gap);
  },
  panel: ribs('panel', .19, 'sin'),
  'metal-rib': ribs('metal-rib', .2, 'trap'),
  slate: ribs('slate', .13, 'sin', { rough: .8, color: [.30, .31, .32] }),
  louver(u, v, o) {
    const f = spec.louver, y = v * REPEAT, h = fit(.15), ph = (y % h) / h, slat = ph < .8 ? 1 : 0, tilt = ph / .8, g = .55 + .08 * noise(u * 40, v * 4, 40, 4, 3);
    o.rgb = [g * .96, g * .98, g]; o.h = slat ? .012 * tilt : -.02; o.r = f.roughness + .05 * noise(u * 20, v * 20, 20, 20, 4); o.ao = slat ? .6 + .4 * tilt : .25; o.m = .6 * (slat ? 1 : .4);
  },
  wood(u, v, o) {
    const f = spec.wood, x = u * REPEAT, w = fit(.12), plank = Math.floor(x / w), fx = x % w, gap = 1 - smooth(.001, .003, Math.min(fx, w - fx)), tn = hash(plank, 4, 101);
    const grain = noise(u * 80 + tn * 9, v * 6, 80, 6, 102 + (plank & 7)), ring = Math.sin((fx / w + grain * 1.4) * 14) * .5 + .5, knot = hash(plank, Math.floor(v * 3), 103) > .94 ? 1 - smooth(.01, .05, Math.hypot(fx - w / 2, (v * REPEAT % .4) - .2)) : 0;
    const g = .50 + .08 * tn + .07 * (ring - .5) + .05 * (grain - .5) - .15 * knot, nail = Math.hypot(fx - w / 2, ((v * REPEAT) % fit(.4)) - fit(.4) / 2) < .006 ? .6 : 1;
    o.rgb = [g * .88 * (1 - .5 * gap) * nail, g * .60 * (1 - .5 * gap) * nail, g * .38 * (1 - .5 * gap) * nail]; o.h = -.003 * gap + .0008 * ring; o.r = f.roughness + .06 * (grain - .5); o.ao = 1 - .6 * gap; o.m = 0;
  },
  'roof-tile'(u, v, o) {
    const f = spec['roof-tile'], x = u * REPEAT, y = v * REPEAT, w = fit(.3), h = fit(.35), ph = (x % w) / w, course = (y % h) / h, id = Math.floor(x / w) + Math.floor(y / h) * 13;
    const hump = Math.sin(ph * Math.PI), trough = ph > .5 ? 1 : 0, lap = smooth(0, .12, course) * (1 - smooth(.88, 1, course)) * .4 + .6, tn = hash(id, 8, 91), moss = smooth(.72, .95, fbm(u, v, 4, 92, 4)) * .5;
    const g = (.34 + .07 * tn + .05 * (trough ? hump : .6)) * (.6 + .4 * lap);
    o.rgb = [g * (1 + .35 * moss), g * (1 + .55 * moss), g * (1 + .2 * moss)]; o.h = .03 * hump * (trough ? 1 : .55) - .025 * (1 - lap); o.r = f.roughness - .3 + .15 * moss + .1 * tn; o.ao = .45 + .55 * lap; o.m = 0;
  },
  'metal-roof'(u, v, o) {
    const f = spec['metal-roof'], x = u * REPEAT, w = fit(.45), px = x % w, seam = 1 - smooth(.01, .03, Math.min(px, w - px)), brush = noise(u * 30, v * 3, 30, 3, 6), pan = Math.floor(x / w);
    const g = .42 + .04 * hash(pan, 3, 5) + .04 * (brush - .5), screw = Math.abs(((v * REPEAT) % .6) - .3) < .008 && Math.min(px, w - px) < .05;
    o.rgb = [g * .92, g * .98, g * 1.04]; if (screw) o.rgb = o.rgb.map(c => c * .6);
    o.h = .025 * seam; o.r = f.roughness + .1 * seam + .05 * (brush - .5); o.ao = 1 - .3 * seam; o.m = .75;
  },
};

function stoneColor(id, u, v, c, o) {
  const t = tone(id, 7), vein = fbm(u, v, 5, 31 + (id & 15), 4), fine = speckle(u, v, 400, 1), salt = hash(Math.floor(u * 700), Math.floor(v * 700), 4);
  let g = .56 + .10 * t + .12 * (vein - .5) + .05 * (fine - .5);
  g += salt > .93 ? .16 : salt < .06 ? -.18 : 0;
  o.rgb = [g, g * .97, g * .94];
  o.rv = hash(id, 2, 33) > .55 ? .1 : -.2;
}
function lines(u, v, o, f) {
  const x = u * REPEAT, y = v * REPEAT, w = fit(f.unitM[0]), h = fit(f.unitM[1]), e = Math.min(x % w, w - x % w, y % h, h - y % h) - f.joint.mm / 2000, line = 1 - smooth(0, .004, e);
  o.rgb = o.rgb.map(c => c * (1 - .22 * line)); o.h -= f.joint.depthMm / 1000 * line; o.ao *= 1 - .3 * line;
}
function ribs(name, pitch, shape, { rough, color } = {}) {
  const f = spec[name], w = fit(pitch), d = f.joint.depthMm / 1000;
  return (u, v, o) => {
    const x = u * REPEAT, ph = (x % w) / w, rib = Math.sin(ph * Math.PI * 2) * .5 + .5, trap = shape === 'trap' ? smooth(.2, .45, rib) : rib, grain = noise(u * 24, v * 2, 24, 2, 12), rust = smooth(.6, .9, fbm(u, v, 3, 61, 4)) * .35;
    const g = color ? color[0] + .05 * (grain - .5) : .56 + .08 * (grain - .5) + .06 * trap, screw = Math.abs(((v * REPEAT) % .6) - .3) < .006 && Math.abs(ph - .5) < .06;
    o.rgb = color ? [g, color[1] + .05 * (grain - .5), color[2] + .05 * (grain - .5)] : [g * (1 + .45 * rust), g * (1 - .1 * rust), g * (1 - .45 * rust)];
    if (screw) o.rgb = o.rgb.map(c => c * .6);
    o.h = d * trap; o.r = (rough ?? f.roughness) + .15 * rust + .06 * (grain - .5); o.ao = .7 + .3 * trap; o.m = (f.metalness) * (1 - rust);
  };
}

/** 한 마감의 한 장을 만든다. 색(RGBA8: 알베도 sRGB + 금속성)과 데이터(RGBA8: 법선 x, y + 거칠기 + 주변광 차폐). */
export function synthesize(name, size = SIZE) {
  const kind = KINDS.find(k => k.name === name), px = REPEAT / size;
  const heights = new Float32Array(size * size), color = new Uint8Array(size * size * 4), data = new Uint8Array(size * size * 4);
  const o = { rgb: [0, 0, 0], h: 0, r: .8, ao: 1, m: 0, rv: 0 }, sums = [0, 0, 0];
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    o.rv = 0; o.h = 0; o.m = kind.metalness;
    G[name]((i + .5) / size, (j + .5) / size, o);
    const at = j * size + i;
    heights[at] = o.h;
    for (let c = 0; c < 3; c++) { const value = Math.min(1, Math.max(0, o.rgb[c])); sums[c] += value; color[at * 4 + c] = Math.round(value * 255); }
    color[at * 4 + 3] = Math.round(Math.min(1, Math.max(0, o.m)) * 255);
    data[at * 4 + 2] = Math.round(Math.min(1, Math.max(.04, o.r)) * 255); data[at * 4 + 3] = Math.round(Math.min(1, Math.max(0, o.ao)) * 255);
  }
  const at = (i, j) => heights[wrap(j, size) * size + wrap(i, size)];
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const dx = (at(i + 1, j) - at(i - 1, j)) / (2 * px), dy = (at(i, j + 1) - at(i, j - 1)) / (2 * px);
    const s = 1 / Math.hypot(dx, dy, 1), k = (j * size + i) * 4;
    data[k] = Math.round((-dx * s * .5 + .5) * 255); data[k + 1] = Math.round((-dy * s * .5 + .5) * 255);
  }
  const n = size * size;
  return { kind, color, data, mean: sums.map(s => lin(s / n)), size };
}

/** 때·얼룩 마스크(색 공간 없음): r 얼룩, g 세로 흘러내림, b 잔 알갱이, a 큰 얼룩. 4 m 한 장. */
export function synthesizeGrime(size = SIZE) {
  const out = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const u = (i + .5) / size, v = (j + .5) / size, k = (j * size + i) * 4;
    out[k] = Math.round(fbm(u, v, 4, 201, 5) * 255);
    out[k + 1] = Math.round(Math.min(1, fbm(u, v, 14, 202, 3, .12) * 1.5) ** 1.4 * 255);
    out[k + 2] = Math.round(noise(u * 300, v * 300, 300, 300, 203) * 255);
    out[k + 3] = Math.round(fbm(u, v, 2, 204, 4) * 255);
  }
  return out;
}

export { hex, lin, fit };
