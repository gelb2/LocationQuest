// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#봉은사)
// 봉은사의 대웅전, 법왕루, 선불당, 지장전, 영각, 미륵전, 판전, 종루, 연회다원. 전각마다 사진의 카메라와 치수를 함께 풀어 옮겼다. 높이 0은 기둥 받침돌 윗면이다.
import { Mason, face } from '../mason.js';
import { ball, turned } from './round-parts.js';
import { bare, onlyOn } from './temple-carved.js';
import { brush, hall, lattice, room } from './temple-hall.js';
import { bars, flowers, guardian, lotusLeaf, scripture } from './temple-paint.js';

const none = { eaves: null }, paint = { rough: .7, metal: 0 }, X = { x: [.04, .96] };
const bong = { post: '#74302a', board: '#3c2a26', green: '#31695d', beam: '#3a766c', red: '#86483a', arm: '#33627a', rafter: '#386c58', rafterEnd: '#c08a66', eave: '#273f37', soffit: '#24423a', panel: '#2b5a50', white: '#c9c3a4', yellow: '#b98f4c', inlay: '#6a403c', purlin: '#2f5f54' };
const tiles = { tile: '#6b6e6d', crest: '#727575', edge: '#55595a' }, crown = [[.42, '#2f8576'], [.24, '#345f8c'], [.1, '#c39a50']];
const ribs = (kind, hue) => Object.assign((at, m, f, x0, x1, y0, y1, w) => lattice(at, m, f, x0, x1, y0, y1, w, kind, hue, {}), { lattice: true }), slant = hue => ribs('cross', hue), grid = hue => ribs('grid', hue);
/** 고리 안의 卍. 위 팔은 왼쪽, 오른쪽 팔은 위로 꺾인다. */
function manja({ box, quad }, m, f, y, r, { ring, sign, field }) {
  const s = r * .62, t = r * .17, put = (a, b, c, d) => box(f, a, b, y + c, y + d, .05, .05, sign, 'f', paint), n = 20, on = (i, k, w) => m.on(f, Math.sin(i * 2 * Math.PI / n) * r * k, y + Math.cos(i * 2 * Math.PI / n) * r * k, w);
  for (let i = 0; i < n; i++) { quad(on(i + 1, 1, .045), on(i, 1, .045), on(i, .87, .045), on(i + 1, .87, .045), ring, paint); if (field && i % 2) quad(on(i + 1, .87, .04), on(i, .87, .04), on(i - 1, .87, .04), m.on(f, 0, y, .04), field, paint); }
  put(-t / 2, t / 2, -s, s); put(-s, -t / 2, -t / 2, t / 2); put(t / 2, s, -t / 2, t / 2); put(-s, -t / 2, s - t, s); put(t / 2, s, -s, -s + t); put(s - t, s, t / 2, s); put(-s, -s + t, -s, -t / 2);
}
/** 합각의 삼보: 위에 하나, 아래에 둘을 놓은 동그라미. r은 반지름, gap은 위아래 가운데 사이 */
function discs({ quad }, m, f, y, r, gap, hue) {
  for (const [u, h] of [[0, gap * .5], [-gap * .56, -gap * .5], [gap * .56, -gap * .5]]) { const n = 12, p = i => m.on(f, u + Math.sin(i * 2 * Math.PI / n) * r, y + h + Math.cos(i * 2 * Math.PI / n) * r, .05); for (let i = 1; i < n - 1; i += 2) quad(p(0), p(i + 2), p(i + 1), p(i), hue, paint); }
}
/** 돌계단: 벽면 f 앞으로 내려가는 n단 */
function steps(m, f, u0, u1, y0, y1, n, tread, stone, low) {
  if (!m.fine) { m.sheet(f, [[u0, y0, n * tread], [u1, y0, n * tread], [u1, y1, 0], [u0, y1, 0]], stone, [0, 1, 1], none); return; }
  for (let i = 0; i < n; i++) m.slab(f, u0, u1, i ? y0 + (y1 - y0) * i / n : low, y0 + (y1 - y0) * (i + 1) / n, 0, tread * (n - i), stone, 'ftlr', none);
}
/** 북 모양 소맷돌: 비탈을 따라 내려오다 둥근 돌로 끝난다. x는 안쪽 면, s는 바깥 방향 */
function drum(m, x, s, z, deep, y0, y1, stone, { wide = .3, r = .42 } = {}) {
  const n = m.fine ? 10 : 5, cz = z + deep, cy = y0 + r, turn = i => { const a = Math.PI * (.75 - 1.25 * i / n); return [cz + Math.cos(a) * r, cy + Math.sin(a) * r]; }, line = [[z, y0], [z, y1 + .34], ...Array.from({ length: n + 1 }, (_, i) => turn(i))];
  for (const k of [0, 1]) { const at = x + s * wide * k, side = k ? s : -s; m.poly((side > 0 ? line : line.toReversed()).map(([a, b]) => [at, b, a]).toReversed(), stone, [side, 0, 0], none); }
  for (let i = 1; i < line.length - 1; i++) { const [[a, b], [c, d]] = [line[i], line[i + 1]], q = [[x, b, a], [x + s * wide, b, a], [x + s * wide, d, c], [x, d, c]]; m.poly(s > 0 ? q.toReversed() : q, stone, [0, 1, .4], none); }
}

/** 대웅전: 정면 5칸, 측면 4칸, 3출목 다포, 겹처마 팔작. 앞마당에서 넓은 계단과 가운데 계단을 차례로 오른다. */
export function bongeunsaDaeungjeon(lib, options) {
  const m = new Mason(lib, options), { fine } = m, blue = '#4a56a8', lilac = '#8d95c6', dark = '#3a312b';
  const leaf = x => [{ x, y: [.92, 2.9], hue: '#5f6f74', frame: dark, mark: slant('#2f2b27') }, { x, y: [.2, .88], hue: '#4a4a3c', frame: dark, mark: flowers('#2c3a36', ['#7d8f6a', '#9a5a48']) }], pane = x => ({ x, y: [.18, 2.9], hue: '#8096aa', frame: '#c4c8c6' }), gap = x => ({ x, y: [.18, 2.9], hue: '#17161a' });
  const door = (l, g, d, r) => ({ type: 'panels', rows: [{ x: [0, .025], y: [.14, 3.02], hue: blue }, { x: [.975, 1], y: [.14, 3.02], hue: blue }, { y: [2.96, 3.06], hue: blue }, ...leaf(l), ...g.map(pane), ...d.map(gap), ...leaf(r), { ...X, y: [3.2, 3.72], n: 3, hue: '#5a6672', frame: '#4c2f29', mark: flowers('#6d7f72', ['#a86a5a', '#c9b98a', '#7f9ab0']) }] });
  const outer = door([.05, .3], [[.32, .46]], [[.47, .7]], [.71, .95]), inner = door([.04, .3], [[.31, .5]], [[.51, .68]], [.7, .96]), middle = door([.04, .2], [[.22, .39], [.62, .79]], [[.4, .61]], [.8, .96]);
  // 옆면과 뒷면: 세 단 벽화. 맨 위는 부처의 일생, 가운데는 눈 덮인 산, 아래는 신장이다.
  const life = scripture(['#74845c', '#97a06a', '#a89a5a', '#d6b13a', '#e4c8a0', '#d9d4c0']), snow = scripture(['#cfd4e4', '#8f97ac', '#a9b0c6', '#9a6248', '#d8b89a', '#c4cbe0']), warrior = guardian(['#8e3a3c', '#4f6a58', '#c99a72', '#c0504a']);
  const story = { type: 'panels', rows: [{ ...X, y: [.34, 1.34], hue: '#a9b2d6', frame: lilac, mark: warrior }, { ...X, y: [1.58, 2.52], hue: '#b4bacb', frame: lilac, mark: snow }, { ...X, y: [2.76, 3.7], hue: '#93995e', frame: '#a5492f', mark: life }] };
  const gate = { type: 'panels', rows: [...[[.03, .17], [.83, .97]].flatMap(x => [[.3, 1.05], [1.2, 1.75], [1.9, 2.8]].map(y => ({ x, y, hue: '#c3c6c4', frame: '#7c2f28' }))), { x: [.19, .81], y: [.14, 2.98], hue: lilac, under: true }, { x: [.23, .77], y: [.92, 2.86], n: 2, hue: '#6b7a5c', frame: '#2c4a40', mark: slant('#27403a') }, { x: [.23, .77], y: [.2, .88], n: 2, hue: '#35483f', frame: '#2c4a40', mark: flowers('#4a6a5c', ['#8f4a40', '#7f93b4']) }, { x: [.1, .9], y: [3.2, 3.72], n: 3, hue: '#6d7568', frame: '#3a2a26', mark: flowers('#8a7a5a', ['#c9c3a8', '#a86a5a']) }] };
  if (!fine) { for (const d of [outer, inner, middle]) d.rows = d.rows.filter((_, i) => i !== 0 && i !== 1 && i !== 4 && i !== d.rows.length - 2); gate.rows.splice(0, 6); }
  hall(m, {
    front: [3.4, 3.5, 4.6, 3.5, 3.4], side: [3.3, 3.3, 3.3, 3.3], base: { h: 0 }, post: { tall: 3.81, r: .26, stone: .1, crown: [[.62, '#2f8576'], [.4, '#345f8c'], [.14, '#c39a50']], verse: [.3, 3.5] }, tie: 1, bracket: { steps: 3, step: .45, rise: .36, between: [2, 2, 3], sides: [2, 2], arm: [.28, .38], tongue: .08, motif: ['#a4553f', '#3f8f7c'] },
    roof: { ...tiles, kind: 'paljak', out: 3.55, rise: 4.6, drop: .2, ridge: 8.1, hip: .46, curl: 1.36, crestTall: .72, saddle: .8, rafter: .38, lap: .45, belly: true, gable: { color: '#6a2f28', barge: '#6f7a86', emblem: (at, m, f, y) => { if (f.nx > 0) manja(at, m, f, y, 1, { ring: '#c8ab3a', sign: '#c8ab3a' }); }, at: .4 } },
    doors: [[outer, inner, middle, inner, outer], [gate, gate, story, story], [story, bare(story)], [bare(story), bare(story), bare(gate), bare(gate)]],
    sign: { text: '殿雄大', y: 5.32, w: 1.5, width: 2.7, height: .82, lean: .34, size: .62, pitch: .28, thick: .17, edge: .1, frame: '#5c3428', board: '#17181a', ink: '#c9a24a' }, color: bong,
  });
  const stone = m.finish('stone-large', '#c3beb2', .25, .4), cap = m.finish('stone', '#cbc7bc', .2, .3), low = -3.4, up = -.95, yard = -2.1, front = 8.95, land = 11.3, side = 11.2, back = -8.4;
  m.block([-side, side, back, front], low, [-side, side, back, front], -.2, stone, 'fblr', none); m.block([-side - .08, side + .08, back - .08, front + .08], -.2, [-side - .08, side + .08, back - .08, front + .08], 0, cap, fine ? 'fblrtu' : 'fblrt', none);
  m.box(-side, side, low, up, front, land, cap, 'flrt', none); steps(m, face(0, land, 0, 1), -side + .5, side - .5, yard, up, 7, .36, cap, low); steps(m, face(0, front, 0, 1), -4.75, 4.75, up, 0, 5, .34, cap, up);
  for (const s of [-1, 1]) {
    drum(m, s * 4.75, s, front, 1.75, up, 0, cap);
    // 가운데 계단을 셋으로 나누는 조각 비탈돌
    const x = s * 1.62; m.sheet(face(x, front, 0, 1), [[-.4, up + .1, 1.95], [.4, up + .1, 1.95], [.4, .16, 0], [-.4, .16, 0]], cap, [0, 1, 1], none); if (fine) for (const k of [-1, 1]) m.sheet(face(x + k * .4, front, k, 0), [[0, up, 0], [-k * 1.95, up, 0], [-k * 1.95, up + .1, 0], [0, .16, 0]], cap, [0, 0, 1], none);
    m.box(s * side - .25, s * side + .25, low, -.55, land + 2.2, land + 2.7, cap, 'fblrt', none); m.sheet(face(s * (side - .25), 0, -s, 0), [[s * land, low, 0], [s * (land + 2.4), low, 0], [s * (land + 2.4), -1.5, 0], [s * land, -.62, 0]].map(([u, y, w]) => [u, y, w]), cap, [0, 0, 1], none);
  }
  return m.build('봉은사 대웅전');
}

/** 법왕루: 정면 7칸, 측면 4칸 맞배. 앞마당 쪽은 돌기둥 위의 누각이고 가운데 세 칸 아래로 드나든다. */
export function bongeunsaBeobwang(lib, options) {
  const m = new Mason(lib, options), { fine } = m, at = brush(m), { box } = at, L = 14.7, W = 9.2, bay = 4.2, deep = 4.6, ground = -3.3, yard = -.95, green = '#2f7a66', cells = grid('#d9c3bd');
  const vents = { ...X, y: [.2, .52], n: 7, hue: '#8fae90', frame: '#3a2a28' }, transom = { ...X, y: [2.72, 3.14], n: 5, hue: '#6a7468', frame: '#33302c', mark: flowers('#8c8f78', ['#a8705c', '#c9bd98']) };
  const four = tone => ({ type: 'panels', rows: [{ ...X, y: [.74, 2.5], n: 4, hue: tone, frame: green, mark: cells }, transom, vents] }), front = four('#9a6a68'), rear = four('#a0564c');
  // 가운데 칸들은 문짝을 바깥으로 젖혀 둔다.
  const open = { type: 'panels', rows: [{ x: [.04, .18], y: [.74, 2.5], hue: '#a6685c', frame: green, mark: cells }, { x: [.2, .76], y: [.74, 2.5], hue: '#1b191a' }, { x: [.78, .96], y: [.74, 2.5], hue: '#a6685c', frame: green, mark: cells }, transom, vents] };
  const entry = { type: 'panels', rows: [{ x: [.06, .3], y: [.14, 2.5], hue: '#a0564c', frame: green, mark: cells }, { x: [.34, .94], y: [.14, 2.5], hue: '#2a1f1e' }, transom] };
  // 옆면: 맨 아래 통풍판, 분홍 회벽, 불화 두 단
  const story = scripture(['#5f8276', '#7f978a', '#9aa58c', '#8a4a3c', '#d9c3a0', '#c9d2c4']), side = { type: 'panels', rows: [vents, { ...X, y: [.74, 1.85], hue: '#c08a8c', frame: '#5b2a26' }, { ...X, y: [2.02, 3.14], hue: '#a9bdb2', frame: '#5b2a26', mark: story }] };
  const lean = t => (fine ? t : { ...t, rows: t.rows.filter(r => r !== vents && r !== transom).map(({ n, ...r }) => r) });
  hall(m, {
    front: Array(7).fill(bay), side: Array(4).fill(deep), base: { h: 0 }, post: { tall: 3.3, r: .26, stone: .06, crown: [[.5, '#2f8576'], [.2, '#345f8c'], [.1, '#c39a50']] }, tie: .6, bracket: { steps: 1, step: .5, rise: .3, between: [1, 1, 1, 1], arm: [.5, .5], tongue: .1, motif: ['#a4553f', '#8a8a4a'] },
    roof: { ...tiles, tile: '#585c60', crest: '#64686c', kind: 'matbae', out: 2.87, over: 2.65, rise: 4.75, drop: .1, curl: .42, crestTall: .62, saddle: .5, rafter: .42, belly: true, gable: { kind: 'stucco', color: '#c9a552', barge: '#3f8a7a', open: true } },
    doors: [[front, front, open, open, open, front, front].map(lean), lean(bare(side)), [rear, rear, rear, rear, rear, entry, rear].map(lean), lean(side)],
    signs: [{ text: '樓王法', y: 4.42, w: .72, width: 2.7, height: .74, lean: .1, size: .64, pitch: .3, thick: .2, edge: .02, frame: '#2b4a42', board: '#2b4a42', ink: '#dfe0d6' }, { at: 2, text: '場道大', y: 4.38, w: .78, width: 2.3, height: .84, lean: .3, size: .62, pitch: .16, thick: .2, edge: .05, frame: '#c9c5b4', board: '#dcd8cb', ink: '#2c3560' }], color: { ...bong, rafterEnd: '#c9583c', door: green },
  });
  // 합각의 보와 도리: 층층이 놓인 청록 보 사이로 노란 벽이 보인다.
  for (const s of [-1, 1]) { const g = face(s * L, 0, s, 0); for (const [half, y0, y1] of [[8.9, 4.35, 4.85], [6.6, 5.35, 5.8], [4.3, 6.5, 6.95], [2.1, 7.65, 8.05]]) box(g, -half, half, y0, y1, -.05, .3, bong.beam, fine ? 'fltru' : 'f', paint); if (fine) for (const [u, y0, y1] of [[-6.4, 4.85, 5.35], [6.4, 4.85, 5.35], [-4.1, 5.8, 6.5], [0, 5.8, 6.5], [4.1, 5.8, 6.5], [-1.9, 6.95, 7.65], [1.9, 6.95, 7.65], [0, 8.05, 9.3]]) box(g, u - .42, u + .42, y0, y1, -.05, .22, bong.arm, 'flr', paint); for (const z of [-9.2, -4.6, 0, 4.6, 9.2]) box(g, z - .28, z + .28, 3.3, 4.35, -.05, .32, bong.board, 'flr', paint); }
  // 아래층: 흰 돌기둥, 바깥 두 칸은 흰 줄눈의 회색 벽돌, 가운데 세 칸은 지나는 길
  const pier = m.finish('stone', '#d3cfc4', .2, .35), brick = m.finish('brick', '#8f8d88', .2, .3), dark = m.finish('stucco', '#3a3734', .2, .2), low = -4.6, zf = W - .15, inner = bay * 1.5;
  for (let i = 0; i < 8; i++) { const x = -L + i * bay; m.block([x - .56, x + .56, W - .5, W + .5], low, [x - .42, x + .42, W - .4, W + .4], 0, pier, fine ? 'fblrt' : 'flr', none); }
  for (const s of [-1, 1]) for (let i = 1; i < 5; i++) { const z = W - i * deep; m.block([s * L - .5, s * L + .5, z - .5, z + .5], low, [s * L - .42, s * L + .42, z - .42, z + .42], 0, pier, 'fblr', none); }
  const [a, b] = [[-L, -inner], [inner, L]]; for (const [x0, x1] of [a, b]) { m.box(x0, x1, low, -.02, -W + .15, zf, brick, 'flrb', none); }
  for (const s of [-1, 1]) for (const u of [2, 3]) box(face(s * bay * (u - .1), zf, 0, 1), -.85, .85, -2.35, -1.05, 0, .06, '#4a5250', fine ? 'flrtu' : 'f', { rough: .25, metal: .1 });
  if (fine) for (const s of [-1, 1]) for (const z of [2.5, 6.9]) box(face(s * L, z, s, 0), -.9, .9, -2.4, -1.1, 0, .06, '#3f4644', 'flrtu', { rough: .25, metal: .1 });
  m.box(-inner, inner, low, -.02, -W + 1, -W + 1.02, dark, 'f', none); m.box(-inner, inner, -.3, -.28, -W + 1, zf, dark, 'u', none); m.box(-inner, inner, -.3, -.02, zf - .1, zf, m.finish('wood', '#3c2a26', .2, .3), 'f', none); m.floor([[-inner, -W + 1], [inner, -W + 1], [inner, zf], [-inner, zf]], ground + .02, dark);
  // 대웅전 마당 쪽: 돌바닥과 기둥 받침
  const step = m.finish('stone', '#c6c2b7', .25, .35); m.box(-L - 1, L + 1, low, yard + .55, -W - 1.7, -W + .3, step, 'blrt', none); steps(m, face(0, zf + .3, 0, 1), -inner - .4, inner + .4, ground - 1, ground, 5, .36, step, low - .6);
  at.flush(); return m.build('봉은사 법왕루');
}

/** 선불당: 정면 8칸, 측면 3칸 팔작. 사방에 퇴칸을 두고 앞뒤 지붕면에 작은 합각을 둘씩 세웠다. 현판은 대웅전 마당을 보는 서쪽 합각 아래에 걸린다. */
export function bongeunsaSeonbul(lib, options) {
  const m = new Mason(lib, options), { fine } = m, at = brush(m), { box, quad, tri } = at, white = '#e6e2d6', post = '#8c3128', L = 10.11, W = 4.83, frame = '#4a3126';
  const color = { ...bong, post, board: '#8a2f26', green: '#2f7f68', beam: '#8a3a2e', panel: '#2f8a70', rafterEnd: '#d9d6c4', purlin: '#8a3a2e', arm: '#3a5f7a' };
  hall(m, {
    front: [1.86, ...Array(6).fill(2.73), 1.86], side: [3.5, 2.66, 3.5], base: { h: 0 }, post: { tall: 2.5, r: .2, stone: .02, crown: [[.16, '#3a6aa0'], [.05, '#d9d3bc'], [.12, '#2f8a70']] }, tie: .4, bracket: { steps: 1, step: .4, rise: .12, between: [0, 0, 0, 0], sides: [0, 0], arm: [.46, .46], tongue: .1 },
    roof: { ...tiles, tile: '#64696a', kind: 'paljak', out: 2.11, rise: 3.05, drop: .5, ridge: 10.69, hip: .32, curl: .5, crestTall: .5, saddle: .42, rafter: .36, lap: .35, slim: .85, belly: true, gable: { kind: 'stucco', color: '#efece3', at: .4, emblem: onlyOn(-1, (at, m, f, y) => discs(at, m, f, y, .3, .92, '#a3a097')) } },
    doors: [0, 0, 0, 0], sign: { at: 3, text: '堂佛選', y: 2.92, w: .55, width: 1.34, height: .46, lean: .3, size: .34, pitch: .24, thick: .17, edge: .07, frame: '#b98a5a', board: '#e3dfd2', ink: '#3a4f9a' }, color,
  });
  // 쪽마루와 안쪽 벽: 검은 기둥, 흰 벽 사이의 두 짝 띠살문
  const x = 8.25, z = 3.62, wood = '#6a4a36', bays = (f, half, n, leaf) => { const w = half * 2 / n; box(f, -half, half, .2, 3.15, -.04, 0, white, 'f', paint); if (!fine) { for (let i = 0; i < n; i++) { const u = -half + (i + .5) * w; box(f, u - w * .24, u + w * .24, .55, 2.3, 0, .03, leaf, 'f', paint); } box(f, -half, half, .2, .5, 0, .03, frame, 'f', paint); return; }
    for (let i = 0; i <= n; i++) box(f, -half + i * w - .11, -half + i * w + .11, .2, 3.1, 0, .12, frame, 'flr', paint); box(f, -half, half, .2, .5, 0, .06, frame, 'ft', paint); box(f, -half, half, 2.32, 2.44, 0, .09, frame, 'ftu', paint);
    for (let i = 0; i < n; i++) { const u = -half + (i + .5) * w; for (const s of [-1, 1]) { const [a, b] = s < 0 ? [u - w * .27, u - .01] : [u + .01, u + w * .27]; box(f, a, b, .5, 2.32, 0, .05, frame, 'flr', paint); box(f, a + .06, b - .06, .95, 2.25, .05, .055, leaf, 'f', paint); bars(4, 9, frame, .025)(at, m, f, a + .06, b - .06, .95, 2.25, .06); } } };
  for (const s of [-1, 1]) { bays(face(s * x, 0, s, 0), z, 3, '#cfc8b8'); bays(face(0, s * z, 0, s), x, 6, '#cfc8b8'); }
  const deck = m.finish('wood', '#7a5a42', .3, .4), stone = m.finish('stone', '#c9bca2', .3, .4), rock = m.finish('stone', '#cfc3ab', .3, .4);
  m.floor([[-L, -W], [L, -W], [L, W], [-L, W]], .2, deck); m.box(-L - .02, L + .02, .04, .2, -W - .02, W + .02, deck, 'fblr', none);
  m.box(-L - .9, L + .9, -1.6, -.3, -W - .9, W + .9, stone, 'fblrt', none);
  if (fine) { const row = [-L, ...Array.from({ length: 7 }, (_, i) => -8.19 + i * 2.73), L]; for (const u of row) for (const s of [-1, 1]) m.box(u - .27, u + .27, -.3, 0, s * W - .27, s * W + .27, rock, 'fblrt', none); for (const s of [-1, 1]) for (const v of [-1.33, 1.33]) m.box(s * L - .27, s * L + .27, -.3, 0, v - .27, v + .27, rock, 'fblrt', none); for (const v of [-3.1, 0, 3.1]) m.box(-L - .75, -L - .25, -.3, -.08, v - .8, v + .8, rock, 'fblrt', none); }
  // 지붕면의 작은 합각: 붉은 박공 안의 흰 바탕에 푸른 무늬, 초록 고리 속의 卍
  const tile = m.finish('roof-tile', '#64696a', .25, .4);
  for (const s of [-1, 1]) for (const c of [-7, 7]) { const zf = 5.25, r = 2.05, y0 = 4.1, y1 = 5.55, own = (u, y, d) => [c + u, y, s * d], f = face(c, s * (zf - .42), 0, s);
    for (const k of [-1, 1]) { const pts = [own(k * r, y0, zf), own(0, y1, zf), own(0, y1, 1.9), own(k * r, y0, 4.3)]; m.poly(pts, tile, [k, 1.2, 0], none); quad(own(k * r, y0 - .06, zf), own(0, y1 - .06, zf), m.on(f, k * s * 0, y1 - .1, 0), m.on(f, k * s * r, y0 - .1, 0), '#2f7a64', paint); quad(own(k * r, y0 - .24, zf - .02), own(k * r, y0, zf - .02), own(0, y1, zf - .02), own(0, y1 - .28, zf - .02), color.board, paint); }
    m.sheet(f, [[-r, y0 - .1, 0], [r, y0 - .1, 0], [0, y1 - .1, 0]], m.finish('wood', '#7c2a22', .2, .3), [0, 0, 1]); box(face(c, s * 3.6, 0, s), -.1, .1, y1 - .05, y1 + .2, -1.7, 1.68, '#5c6060', fine ? 'fltr' : 'lr');
    if (fine && (c < 0 || s > 0)) tri('#c9d0e2', paint, m.on(f, -1.35, y0 + .02, .03), m.on(f, 1.35, y0 + .02, .03), m.on(f, 0, y1 - .42, .03)); if (fine && c < 0) manja(at, m, f, y0 + .42, .38, { ring: '#5fae8c', sign: '#a8503c', field: '#ece8dc' }); }
  at.flush(); return m.build('봉은사 선불당');
}

/** 지장전: 정면 5칸, 측면 3칸 다포 팔작. 네 귀의 추녀를 붉은 활주가 받친다. */
export function bongeunsaJijang(lib, options) {
  const m = new Mason(lib, options), { fine } = m, teal = '#3f8f7a', pale = '#9fc0ae';
  const door = n => ({ type: 'panels', rows: [{ ...X, y: [.62, 2.36], n, hue: pale, frame: teal, mark: slant('#4f9a84') }, { ...X, y: [.14, .58], n, hue: '#6a5a48', frame: teal, mark: flowers('#3f6a5a', ['#c98a72', '#d9c9a0']) }, { ...X, y: [2.5, 3.2], n: 1, hue: '#2f6a5c', frame: teal, mark: grid('#58a08c') }] });
  const saint = scripture(['#c98a4a', '#d9a05a', '#c9a06a', '#d9743a', '#e9d0a8', '#e0c890']), lotus = scripture(['#3f7a4a', '#5a9a5a', '#4f8a4a', '#e9e4d8', '#e9d0a8', '#d9a0a8']), low = { ...X, y: [.14, 1.1], hue: '#c9b3ac', frame: '#6a2f28' };
  const west = [{ type: 'panels', rows: [low, { ...X, y: [1.3, 3.16], hue: '#c98a4a', frame: '#4a7a5a', mark: saint }] }, { type: 'panels', rows: [low, { ...X, y: [1.3, 3.16], hue: '#6aa85a', frame: '#4a7a5a', mark: lotus }] }, { type: 'panels', rows: [{ x: [.04, .2], y: [.9, 2.2], hue: '#c9c3a8', frame: '#6a2f28' }, { x: [.26, .96], y: [.14, 2.2], n: 2, hue: '#4f8a78', frame: teal, mark: grid('#3a7464') }, { x: [.04, .96], y: [2.36, 3.16], hue: '#c9b26a', frame: '#4a7a5a', mark: lotusLeaf }] }];
  if (!fine) for (const w of west) w.rows = w.rows.slice(-2);
  const plain = { type: 'panels', rows: [low, { ...X, y: [1.3, 3.16], hue: '#c9a86a', frame: '#4a7a5a' }] }, east = [bare(west[2]), plain, plain];
  hall(m, {
    front: [2.95, 2.9, 4.6, 2.9, 2.95], side: [3.2, 3.2, 3.2], base: { h: 0, out: 2.35 }, post: { tall: 3.3, r: .2, stone: .06, crown: [[.4, '#3f9a88'], [.14, '#3a6a9a'], [.08, '#c9a050']], verse: [.4, 3.1] }, tie: .8, bracket: { steps: 3, step: .4, rise: .28, between: [1, 1, 2], sides: [1, 1], arm: [.28, .38], tongue: .08, motif: ['#a8452f', '#3f8f7c'] },
    roof: { ...tiles, tile: '#5b6063', crest: '#686d70', kind: 'paljak', out: 3.65, rise: 3.55, drop: .3, ridge: 7.9, hip: .44, curl: .95, crestTall: .55, saddle: .45, rafter: .38, lap: .4, belly: true, prop: { r: .13, stone: .12 }, gable: { color: '#8a332a', barge: '#4f9a90', at: .4, emblem: onlyOn(-1, (at, m, f, y) => { const n = 18, p = (i, k) => m.on(f, Math.sin(i * 2 * Math.PI / n) * k, y + .12 + Math.cos(i * 2 * Math.PI / n) * k, .05); for (let i = 0; i < n; i++) at.quad(p(i + 1, .98), p(i, .98), p(i, .82), p(i + 1, .82), '#b9c3d6', paint); discs(at, m, f, y + .08, .3, .72, '#d8a63a'); }) } },
    doors: [[door(3), door(3), door(5), door(3), door(3)], east, plain, west],
    sign: { text: '殿藏地', y: 4.62, w: 1.45, width: 2.3, height: .72, lean: .34, size: .54, pitch: .3, thick: .17, edge: .1, frame: '#4a2f28', board: '#2a2323', ink: '#d9a83a' }, color: { ...bong, green: '#33786a', post: '#8c2f28', rafterEnd: '#c96a52', red: '#a5442f' },
  });
  const stone = m.finish('stone-large', '#d9d5c8', .2, .35), cap = m.finish('stone', '#dedacf', .2, .3), low0 = -2.9, yard = -1.2, x = 10.55, z = 7.2;
  m.block([-x, x, -z, z], low0, [-x, x, -z, z], -.18, stone, 'fblr', none); m.block([-x - .1, x + .1, -z - .1, z + .1], -.18, [-x - .1, x + .1, -z - .1, z + .1], 0, cap, fine ? 'fblrtu' : 'fblrt', none);
  for (const [f, u] of [[face(0, z, 0, 1), 0], [face(-x, 0, -1, 0), 2.6]]) { steps(m, f, u - 1.9, u + 1.9, yard, 0, 7, .32, cap, low0); for (const k of [-1.9, 1.9]) { const a = u + k - .16, b = u + k + .16; m.sheet(f, [[a, yard + .75, 2.5], [b, yard + .75, 2.5], [b, .72, 0], [a, .72, 0]], cap, [0, 1, 1], none); m.slab(f, a, b, low0, yard + .75, 2.3, 2.5, cap, 'f', none); for (const [v, s] of [[a, -1], [b, 1]]) m.sheet(f, [[v, low0, 0], [v, low0, 2.5], [v, yard + .75, 2.5], [v, .72, 0]], cap, [s, 0, 0], none); } }
  return m.build('봉은사 지장전');
}

/** 영각: 정면 3칸, 측면 2칸 맞배. 붉은 풍판 위에 푸른 구름무늬 띠를 둘렀다. */
export function bongeunsaYeonggak(lib, options) {
  const m = new Mason(lib, options), { fine } = m, teal = '#3f9a90', robe = scripture(['#a3a184', '#8f927a', '#a8a284', '#a2503c', '#dfd0b4', '#c9c3a4']);
  const door = { type: 'panels', rows: [{ ...X, y: [.66, 2.06], n: 4, hue: '#c3cfbf', frame: teal, mark: grid('#4f9a8e') }, { ...X, y: [.14, .62], n: 4, hue: '#d9dcd6', frame: teal, mark: flowers('#5a86b0', ['#c9674a', '#d9a94a']) }] };
  const side = { type: 'panels', rows: [{ ...X, y: [.14, 1.02], hue: '#c98f5c', frame: '#7c2f28' }, { ...X, y: [1.14, 2.08], hue: '#a19f80', frame: '#7c2f28', mark: robe }] };
  hall(m, {
    front: [2.75, 3.06, 2.75], side: [2.85, 2.85], base: { h: 0 }, post: { tall: 2.16, r: .17, stone: .08, crown: [[.22, '#3a6aa0'], [.08, '#d9c79a'], [.12, '#2f8a7a']], verse: [.12, 2.05], verseColor: '#1f2a4a' }, tie: .48, bracket: { steps: 1, step: .4, rise: .16, between: [1, 1, 1], arm: [.4, .4], tongue: .09, motif: ['#a85a3c', '#4a9c84'] },
    roof: { ...tiles, tile: '#5f6467', kind: 'matbae', out: 2.05, over: 1.2, rise: 2.1, drop: .3, curl: .3, crestTall: .42, saddle: .3, rafter: .34, belly: true, gable: { color: '#9c3a30', barge: '#4a5f9a', skirt: { hang: .75, spread: .7, color: '#9c3a30' } } },
    doors: [door, side, bare(side), bare(side)], sign: { text: '閣影', y: 2.86, w: .72, width: 1.15, height: .56, lean: .34, size: .4, pitch: .28, thick: .17, edge: .08, frame: '#8a3a2c', board: '#1d1b1c', ink: '#d9a83a' }, color: { ...bong, post: '#a03a30', board: '#a8392e', green: '#3f8a70', beam: '#4a8f7a', arm: '#3a7a8a', red: '#b04f3a', rafterEnd: '#c9654f' },
  });
  const stone = m.finish('stone', '#c3bcab', .3, .45); m.block([-5.1, 5.1, -3.7, 3.85], -2, [-5.1, 5.1, -3.7, 3.85], 0, stone, fine ? 'fblrt' : 'fblrt', none); steps(m, face(0, 3.85, 0, 1), -1.3, 1.3, -.75, 0, 4, .32, stone, -2);
  return m.build('봉은사 영각');
}

/** 미륵전: 정면 5칸, 측면 3칸 팔작 누각. 앞쪽은 흰 돌기둥이 받치고 넓은 돌계단이 그 앞까지 오른다. */
export function bongeunsaMireuk(lib, options) {
  const m = new Mason(lib, options), { fine } = m, at = brush(m), { box } = at, teal = '#3f9a8c', L = 6.86, W = 4.32, terrace = -2.24;
  const door = n => ({ type: 'panels', rows: [{ ...X, y: [.72, 2.1], n, hue: '#64837a', frame: teal, mark: grid('#3f7a70') }, { ...X, y: [.3, .68], n, hue: '#dfe2e2', frame: teal, mark: flowers('#5a7fb8', ['#7f9acb', '#4a6aa8']) }, { ...X, y: [.12, .26], hue: '#c9b99a' }] });
  const west = { type: 'panels', rows: [{ ...X, y: [.95, 2.1], n: 2, hue: '#64837a', frame: teal, mark: grid('#3f7a70') }, { ...X, y: [.14, .82], hue: '#c9a06a', frame: '#7c2f28' }] };
  hall(m, {
    front: [2.46, 2.76, 3.28, 2.76, 2.46], side: [2.88, 2.88, 2.88], base: { h: 0 }, post: { tall: 2.25, r: .2, stone: .04, crown: [[.24, '#3a8a7a'], [.1, '#c9a050']], verse: [-.05, 2.15] }, tie: .5, bracket: { steps: 2, step: .4, rise: .17, between: [1, 1, 1], sides: [1, 1], arm: [.28, .36], tongue: .08, motif: ['#a85a3c', '#4a9c84'] },
    roof: { ...tiles, kind: 'paljak', out: 2.09, rise: 3.15, drop: .38, ridge: 6.05, hip: .44, curl: .62, crestTall: .48, saddle: .35, rafter: .34, lap: .4, belly: true, gable: { color: '#8a332a', barge: '#4a6aa8' } },
    doors: [[door(3), door(4), door(4), door(4), door(3)], west, west, west], sign: { text: '殿勒彌', y: 2.52, w: .62, width: 1.72, height: .56, lean: .32, size: .42, pitch: .26, thick: .17, edge: .1, frame: '#a03a2c', board: '#2c2420', ink: '#d9b24a' }, color: { ...bong, post: '#9c382e', green: '#3f8068', rafterEnd: '#cf7a5c', arm: '#3a7a8a' },
  });
  // 바닥 밑: 앞줄의 네모 돌기둥, 물러난 벽, 돌로 쌓은 축대
  const pier = m.finish('stone', '#d6cfc0', .2, .35), wall = m.finish('stone-large', '#c2bfb5', .25, .4), dark = m.finish('stucco', '#4a4640', .2, .3), low = -5.6, xs = [-6.86, -4.4, -1.64, 1.64, 4.4, 6.86];
  box(face(0, W, 0, 1), -L - .2, L + .2, -.24, -.02, -.3, .2, '#7c2f28', fine ? 'flrtu' : 'flr', paint); m.box(-L - .1, L + .1, -.26, -.24, -W, W, dark, 'u', none);
  for (const x of xs) m.block([x - .3, x + .3, W - .32, W + .28], terrace, [x - .24, x + .24, W - .26, W + .22], -.24, pier, fine ? 'fblr' : 'flr', none);
  for (const s of [-1, 1]) m.block([s * L - .3, s * L + .3, 1.14, 1.74], terrace, [s * L - .24, s * L + .24, 1.2, 1.68], -.24, pier, 'fblr', none);
  m.box(-L, L, terrace, -.24, -W, .4, wall, 'fblr', none); m.box(-L - .9, L + .9, low, terrace, -W - .9, W + 1, wall, 'fblrt', none);
  const f = face(0, W + 1, 0, 1); steps(m, f, -3.7, 3.7, -5.2, terrace, 16, .29, pier, low);
  for (const s of [-1, 1]) { const x = s * 3.92, a = x - .2, b = x + .2, d = 4.64; m.sheet(f, [[a, -4.5, d], [b, -4.5, d], [b, terrace + .55, 0], [a, terrace + .55, 0]], pier, [0, 1, 1], none); for (const [v, k] of [[a, -1], [b, 1]]) m.sheet(f, [[v, low, 0], [v, low, d], [v, -4.5, d], [v, terrace + .55, 0]], pier, [k, 0, 0], none); for (const [z, y] of [[W + 1 + d, -4.3], [W + 1, terrace + .8]]) { m.box(x - .28, x + .28, low, y, z - .28, z + .28, pier, 'fblrt', none); if (fine) turned(m, [x, z], ball(y + .26, .26, -60, 90, 4), 8, pier, none); } }
  at.flush(); return m.build('봉은사 미륵전');
}

/** 판전: 정면 5칸, 측면 3칸 맞배. 누런 큰 돌 기단과 붉은 풍판, 살이 고운 연청록 문. */
export function bongeunsaPanjeon(lib, options) {
  const m = new Mason(lib, options), { fine } = m, teal = '#5f9a8c', red = '#7f4036', yellow = '#c9a24e';
  const lotus = ({ quad }, m, f, x0, x1, y0, y1, w) => { const u = (x0 + x1) / 2, y = (y0 + y1) / 2, r = Math.min(x1 - x0, y1 - y0) * .36; for (const [k, hue, d] of [[1, '#a9907c', 0], [.72, '#86b8a8', .004], [.4, '#c98a78', .008]]) for (const t of [0, Math.PI / 4]) { const p = i => m.on(f, u + Math.cos(t + i * Math.PI / 2) * r * k, y + Math.sin(t + i * Math.PI / 2) * r * k, w + d); quad(p(0), p(1), p(2), p(3), hue, paint); } };
  /** 띠살: 세로살 사이로 가로살이 위아래와 가운데에 몰린다. */
  const strap = (at, m, f, x0, x1, y0, y1, w) => lattice(at, m, f, x0, x1, y0, y1, w, 'strap', teal, { strap: { gap: .085, bands: [[.02, .3], [.62, .98]], rungs: 5 } });
  const door = n => ({ type: 'panels', rows: [{ x: [.09, .91], y: [.72, 2.36], n, hue: '#b3beb8', frame: teal, mark: strap }, { x: [.09, .91], y: [.24, .7], n, hue: '#7fae9f', frame: teal, mark: lotus }, { x: [.03, .97], y: [2.4, 2.56], hue: red }] });
  const side = { type: 'panels', rows: [{ x: [.05, .95], y: [.36, .82], n: 4, hue: yellow, frame: red }, { x: [.05, .18], y: [.98, 1.98], hue: yellow, frame: red }, { x: [.82, .95], y: [.98, 1.98], hue: yellow, frame: red }, { x: [.2, .8], y: [.96, 2], n: 2, hue: '#a8372b', frame: '#8a2a22', mark: bars(0, 2, '#6f231c', .07) }, { ...X, y: [2.12, 2.6], hue: '#6a766c', frame: red }] };
  if (!fine) side.rows.pop();
  hall(m, {
    front: [2.8, 2.87, 3.2, 2.87, 2.8], side: [2.6, 2.95, 2.6], base: { h: 0 }, post: { tall: 2.72, r: .2, stone: .06, crown: [[.3, '#3a7a86'], [.1, '#c9b27a']], verse: [.3, 2.6], verseColor: '#232021' }, tie: .5, bracket: { steps: 1, step: .45, rise: .22, between: [1, 1, 1], arm: [.5, .5], tongue: .1, motif: ['#8a4a3a', '#4a8a78'] },
    roof: { ...tiles, tile: '#5c6164', kind: 'matbae', out: 1.95, over: 1.35, rise: 2.95, drop: -.1, curl: .25, crestTall: .42, saddle: .42, rafter: .36, belly: true, gable: { color: '#9c3428', barge: '#8a2f26', skirt: { hang: .95, spread: .75, color: '#a8372a' } } },
    doors: [[door(3), door(3), door(4), door(3), door(3)], side, side, side], sign: { text: '殿板', y: 3.52, w: .7, width: 2.05, height: .78, lean: .22, size: .6, pitch: .22, thick: .2, edge: .07, frame: '#5f4330', board: '#94744a', ink: '#e8b83c' }, color: { ...bong, post: '#7f4036', board: '#6f3a32', green: '#3a705f', beam: '#3f7868', arm: '#3f7a86', rafterEnd: '#c96f64', red: '#8f3f32' },
  });
  const stone = m.finish('stone-large', '#cfbf9f', .4, .5), cap = m.finish('stone', '#d3c6a8', .35, .4), white = m.finish('stone', '#dcdad2', .15, .25), z = 4.85, x = 9.1, yard = -1.18, low = -2.6;
  m.block([-x, x, -4.95, z], low, [-x, x, -4.95, z], -.04, stone, 'fblr', none); m.floor([[-x, -4.95], [x, -4.95], [x, z], [-x, z]], -.04, cap);
  steps(m, face(0, z, 0, 1), -1.35, 1.35, yard, -.06, 6, .3, white, low); for (const s of [-1, 1]) drum(m, s * 1.35, s, z, 1.6, yard, -.06, white, { wide: .26, r: .36 });
  if (fine) for (const u of [-5.8, -3.1, 3.1, 5.8]) m.box(u - 1, u + 1, -.04, .1, 4.12, 4.46, cap, 'fblrt', none);
  return m.build('봉은사 판전');
}

/** 아래에 연꽃 구멍을 낸 널을 대고 동자기둥으로 난간대를 받친 난간. path는 바깥에서 볼 때 오른쪽에서 왼쪽으로 가는 길이다. */
function parapet(at, m, path, { floor, rail, fascia, panel, hole, beam, spindle, top, gap = .56 }) {
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1], [bx, bz] = path[i], L = Math.hypot(bx - ax, bz - az), f = face((ax + bx) / 2, (az + bz) / 2, (bz - az) / L, -(bx - ax) / L), h = L / 2, n = Math.max(1, Math.round(L / gap)), full = m.fine ? 'fbtu' : 'fb', mid = floor + (rail - floor) * .38;
    at.box(f, -h, h, floor - fascia, floor, -.12, .06, beam, m.fine ? 'fbut' : 'fu', paint); at.box(f, -h, h, floor, mid, -.05, .02, panel, m.fine ? 'fbt' : 'fb', paint); at.box(f, -h - .05, h + .05, rail - .07, rail, -.06, .1, top, m.fine ? 'fbtulr' : 'fbt', paint);
    if (!m.fine) continue;
    for (let k = 0; k <= n; k++) { const u = -h + L * k / n; at.box(f, u - .045, u + .045, floor, rail - .07, 0, .1, spindle, 'flrb', paint); if (k < n) { const c = u + L / n / 2, y = (floor + mid) / 2, p = (a, b, w) => m.on(f, c + a, y + b, w); at.quad(p(-.13, .02, .025), p(0, -.07, .025), p(.13, .02, .025), p(0, .07, .025), hole, paint); } }
  }
}

/** 종루: 정면 3칸, 측면 2칸 팔작. 단청하지 않은 나무 정자에 범종과 법고를 걸었다. */
export function bongeunsaJongnu(lib, options) {
  const m = new Mason(lib, options), { fine } = m, at = brush(m), { box, quad } = at, wood = '#7d5436', L = 3.73, W = 2.25;
  const bare = { post: '#80583a', board: '#6a4630', green: wood, beam: '#865b3b', red: '#744c31', arm: '#6d4830', blue: '#6d4830', yellow: '#8f6442', white: '#865b3b', inlay: '#744c31', rafter: '#8a6040', rafterEnd: '#a87a50', eave: '#8a4f34', soffit: '#744c31', panel: '#8a6040', purlin: wood };
  hall(m, {
    front: [2.5, 2.46, 2.5], side: [2.25, 2.25], base: { h: 0 }, post: { tall: 2.3, r: .17, stone: .02, verse: [.5, 2.2] }, tie: .38, bracket: { steps: 1, step: .42, rise: .1, between: [0, 0, 0], arm: [.42, .42], tongue: .1 },
    roof: { ...tiles, tile: '#53585b', crest: '#5f6467', kind: 'paljak', out: 1.88, rise: 1.72, drop: .42, ridge: 3.6, hip: .455, curl: .58, crestTall: .4, saddle: .32, rafter: .3, slim: .85, lap: .4, belly: true, gable: { color: '#80583a' } }, doors: [0, 0, 0, 0], color: bare,
  });
  const deck = m.finish('wood', '#7a5a42', .35, .45), stone = m.finish('stone', '#c2bfb6', .25, .4), low = -1.6, base = -.42, k = .66;
  m.floor([[-L - k, -W - k], [L + k, -W - k], [L + k, W + k], [-L - k, W + k]], .42, deck); m.box(-L - k, L + k, .21, .22, -W - k, W + k, deck, 'u', none);
  for (const x of [-L, -1.23, 1.23, L]) for (const z of fine ? [-W, 0, W] : [-W, W]) m.box(x - .3, x + .3, base, .2, z - .3, z + .3, stone, 'fblr', none);
  m.box(-L - 1.5, L + 1.5, low, base, -W - 1.5, W + 1.5, stone, 'fblrt', none);
  const look = { floor: .5, rail: 1.02, fascia: .3, panel: wood, hole: '#2f221a', beam: '#7a5236', spindle: '#6a4630', top: '#80583a' };
  parapet(at, m, [[1.1, W + k], [L + k, W + k], [L + k, -W - k], [-L - k, -W - k], [-L - k, W + k], [-1.23, W + k]].map(([x, z]) => [x, z]).toReversed(), look);
  steps(m, face(0, W + k, 0, 1), -1.15, 1.02, base, .42, 5, .3, stone, low);
  // 범종: 용뉴를 단 청동 종과 그 앞에 매단 당목
  const n = fine ? 14 : 6, bronze = { rough: .45, metal: .4 };
  const bell = fine ? [[.6, .72], [.64, .8], [.63, 1.1], [.58, 1.6], [.5, 1.95], [.36, 2.08], [0, 2.12]] : [[.62, .72], [.58, 1.6], [0, 2.1]], ring = (r, y, i) => [-.1 + Math.cos(i * 2 * Math.PI / n) * r, y, -.35 + Math.sin(i * 2 * Math.PI / n) * r];
  for (let j = 1; j < bell.length; j++) for (let i = 0; i < n; i++) { const [[r0, y0], [r1, y1]] = [bell[j - 1], bell[j]]; if (r1) quad(ring(r0, y0, i + 1), ring(r0, y0, i), ring(r1, y1, i), ring(r1, y1, i + 1), j === 1 ? '#5c5a48' : '#46463c', bronze); else at.tri('#46463c', bronze, ring(r0, y0, i + 1), ring(r0, y0, i), ring(0, y1, 0)); }
  if (fine) { box(face(-.1, -.35, 0, 1), -.07, .07, 2.08, 2.6, -.07, .07, '#3a3a32', 'fblr', paint); for (let i = 0; i < 8; i++) { const q = (j, z) => [-.1 + Math.cos(j * Math.PI / 4) * .12, 1.15 + Math.sin(j * Math.PI / 4) * .12, z]; quad(q(i, .45), q(i, 1.5), q(i + 1, 1.5), q(i + 1, .45), '#6f3f28', paint); at.tri('#d9d3c4', paint, q(i, 1.5), [-.1, 1.15, 1.5], q(i + 1, 1.5)); } }
  // 법고: 통에는 푸른 바탕의 용무늬, 북면 둘레에는 다섯 색
  const N = fine ? 16 : 8, drumAt = (i, r, z) => [2.48 + Math.sin(i * 2 * Math.PI / N) * r, 1.72 + Math.cos(i * 2 * Math.PI / N) * r, z], hues = ['#b8402f', '#2f5f9a', '#3f8a5a', '#c99a3a'], body = '#2f5a63';
  for (let i = 0; i < N; i++) { for (const [r0, z0, r1, z1] of [[.7, -.1, .84, .55], [.84, .55, .7, 1.2]]) quad(drumAt(i, r0, z0), drumAt(i + 1, r0, z0), drumAt(i + 1, r1, z1), drumAt(i, r1, z1), body, paint); for (const [z, w] of [[1.2, 1], [-.1, -1]]) { const rim = [drumAt(i, .7, z), drumAt(i + 1, .7, z), drumAt(i + 1, .56, z), drumAt(i, .56, z)], skin = [drumAt(i, .56, z), drumAt(i + 1, .56, z), [2.48, 1.72, z]]; quad(...(w > 0 ? rim.toReversed() : rim), hues[Math.floor(i / 2) % 4], paint); at.tri('#c9a866', paint, ...(w > 0 ? skin.toReversed() : skin)); } }
  if (fine) { for (const [k0, hue] of [[0, '#b8402f'], [8, '#2f5f9a']]) for (let i = k0; i < k0 + 8; i++) at.tri(hue, paint, drumAt(i + 1, .1, 1.205), drumAt(i, .1, 1.205), [2.48, 1.72, 1.205]); box(face(2.48, .55, 0, 1), -.5, .5, .42, 1.06, -.35, .35, '#24403f', 'fblrt', paint); }
  at.flush(); return m.build('봉은사 종루');
}

/** 연회다원: 합각을 앞으로 둔 두 날개 사이에 낮은 몸채가 물러난 누각. 0은 난간을 두른 위층 바닥이다. */
export function bongeunsaYeonhoe(lib, options) {
  const m = new Mason(lib, options), { fine } = m, at = brush(m), { box } = at, foot = -2.85, low = -4.4, Zf = 3.77, Zm = 1.46, back = -4.11, a1 = 8.6, a2 = 5.17, red = '#8f2f28', green = '#3f9a78';
  const color = { ...bong, post: '#7c2f28', board: red, green: '#3a7f66', beam: '#3f8a6c', arm: '#3a7a8a', rafterEnd: '#d9c27a', red: '#9a4a38', panel: '#3a7a5a', purlin: '#8a3a2e' }, roof = { ...tiles, tile: '#5a5f62', crest: '#666b6e', kind: 'paljak', rafter: .36, belly: true, lap: .4 }, gable = { color: '#94352b', barge: '#44598c', at: .34, emblem: (at, m, f, y) => discs(at, m, f, y, .22, .46, '#d8b04a') };
  const glass = n => ({ type: 'panels', rows: [{ ...X, y: [.3, 1.86], n, hue: '#86a4ae', frame: green }, { ...X, y: [1.94, 2.28], hue: '#4a7a56', frame: '#35604a', mark: lotusLeaf }, { ...X, y: [.02, .24], hue: red }] }), pane = glass(3), post = { tall: 2.34, r: .17, stone: .02, crown: [[.3, '#3a8a7a'], [.1, '#c9a050']] };
  hall(room(m, [0, 0, (Zm + back) / 2]), { front: [3.43, 3.47, 3.4, 3.47, 3.43], side: [2.76, 2.81], base: { h: 0 }, post: { ...post, verse: [.3, 2.2] }, tie: .42, bracket: { steps: 2, step: .4, rise: .16, between: [1, 1, 1], sides: [1], arm: [.28, .36], tongue: .08 }, roof: { ...roof, out: 2.7, rise: 2.45, drop: .02, ridge: 9.4, hip: .45, curl: .8, crestTall: .42, saddle: .85, gable: { ...gable, emblem: onlyOn(-1, gable.emblem) } }, doors: [[0, pane, pane, pane, 0], [0, 0], bare(pane), [0, 0]], color });
  // 날개: 앞쪽 반만 남겨 몸채 지붕에 잇는다.
  for (const s of [-1, 1]) hall(room(m, [s * (a1 + a2) / 2, 0, (Zf + back) / 2], s * Math.PI / 2, s < 0 ? [-1.3, 20] : [-20, 1.3]), { front: s < 0 ? [2.81, 2.39, 2.68] : [2.68, 2.39, 2.81], side: [3.43], base: { h: 0 }, post, tie: .42, bracket: { steps: 2, step: .4, rise: .16, between: [1, 1, 1], sides: [2], arm: [.28, .36], tongue: .08, motif: ['#a85a3c', '#4a9c84'] }, roof: { ...roof, out: 3.3, rise: 3.05, drop: .16, ridge: 4.7, hip: .446, curl: 1.15, crestTall: .42, saddle: .12, gable }, doors: [0, 0, 0, 0], color });
  // 날개 안쪽 벽, 붉은 난간과 바닥
  for (const s of [-1, 1]) { box(face(s * (a1 + a2) / 2, -1.3, 0, 1), -1.72, 1.72, 0, 2.7, -.05, 0, '#6a4a38', 'fb', paint); if (fine) for (const u of [-.8, .8]) box(face(s * (a1 + a2) / 2 + u, -1.3, 0, 1), -.7, .7, .3, 2.1, 0, .03, '#4a5a58', 'f', paint); }
  const k = .75, deck = m.finish('wood', '#7a4a3a', .3, .4), look = { floor: .02, rail: .98, fascia: .34, panel: '#3f9a74', hole: '#1f3a30', beam: '#94332a', spindle: '#7a4a38', top: '#94332a' };
  parapet(at, m, [[-a1 - k, back - k], [-a1 - k, Zf + k], [-a2 + k, Zf + k], [-a2 + k, Zm + k], [a2 - k, Zm + k], [a2 - k, Zf + k], [a1 + k, Zf + k], [a1 + k, back - k]].toReversed(), look);
  const plate = (x0, x1, z0, z1) => { m.floor([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], .01, deck); m.box(x0, x1, -.31, -.3, z0, z1, deck, 'u', none); }; plate(-a1 - k, -a2 + k, back - k, Zf + k); plate(a2 - k, a1 + k, back - k, Zf + k); plate(-a2 + k, a2 - k, back - k, Zm + k);
  // 아래층: 흰 둥근 돌기둥과 연분홍 벽, 돌담 위의 축대
  const pier = m.finish('stone', '#dcd9cf', .15, .3), wall = m.finish('stucco', '#cdbdb2', .2, .35), rubble = m.finish('stone-rough', '#a8a294', .4, .5), cap = m.finish('stone', '#cbc7bc', .2, .35), n = fine ? 12 : 6;
  for (const [x, z] of [[-a1, Zf], [-a2, Zf], [a2, Zf], [a1, Zf], [-1.7, Zm], [1.7, Zm], ...(fine ? [[-a2, Zm], [a2, Zm]] : []), ...[-1, 1].flatMap(s => [1.09, -1.3, back].map(z => [s * a1, z]))]) turned(m, [x, z], [[.42, foot], [.38, -.34]], n, pier, none);
  m.box(-a1 + .2, a1 - .2, foot, -.3, back, Zm - .15, wall, 'fblr', none); for (const x of [-3.43, 0, 3.43]) box(face(x, Zm - .15, 0, 1), -.95, .95, -.82, -.5, 0, .05, '#33383a', fine ? 'flrtu' : 'f', { rough: .3, metal: .1 });
  m.box(-a1 - 1.4, a1 + 1.4, low, foot - .22, back - 1, Zf + 1.4, rubble, 'fblr', none); m.box(-a1 - 1.5, a1 + 1.5, foot - .22, foot, back - 1.1, Zf + 1.5, cap, 'fblrt', none);
  at.flush(); return m.build('봉은사 연회다원');
}
