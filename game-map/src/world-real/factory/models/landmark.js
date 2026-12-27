// 정본: [3D 에셋 생성·적층·조립](../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 명소 건물의 클래스. 학교, 병원, 역 같은 종류마다 하나이고, 명소마다 자기 윤곽·높이·층수·이름·정면을 넣어 인스턴스를 만든다.
// building = { ring, height, floors, year }는 지도 자료에서 오고, args = { type, name, facing 정면 방위(북 0, 동 90), skin { finish, wall, trim, frame, window } 외벽 자료, look 실제 사진에서 본 생김새(glass, window { kind, perFloor }, base, bands, sign), seed }는 인스턴스에 적는다. y 0은 건물 바닥이다.
import { lofted, seeded, turnedProfile } from '../../mesh-utils.js';
import * as THREE from 'three';
import { faces, frontOf, middle } from '../../jongno/facade-kit.js';
import { Mason, face } from './mason.js';
import { blades, chillers, cladding, curtain, pierced, roomGlow } from './curtain.js';
import { letters } from './letters.js';

const FOOT = -2.5, metal = { rough: .42, metal: .45 }, matt = { rough: .85 }, glow = { rough: .5, metal: .1, glow: .9 };
const GLASS = ['#4f626b', '#44565f', '#5a6e77', '#50656f'], BLUE = ['#5d8798', '#6a94a4', '#527c8e', '#76a0ae'];
const shade = (hex, k) => '#' + [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('');
const rect = (a, b, c, d, w) => [[a, c, w], [b, c, w], [b, d, w], [a, d, w]];

/** 창의 종류: 칸 폭, 창 폭, 아래 벽, 위 벽(m). 외벽 자료나 사진이 정한다. */
const WINDOWS = { pair: [2.9, 1.9, .95, .6], ribbon: [3.6, 3.45, 1, .65], curtain: [1.6, 1.5, .25, .2], tall: [2.1, 1.05, .35, .35], punch: [2.6, 1.25, 1, .75], grid: [1.9, 1.6, .6, .4], slit: [1.7, .55, .5, .45], balcony: [3.9, 3.4, .55, .35], corridor: [3.4, 2.6, 1.15, .5], lattice: [2.4, 1.5, .8, .6], arch: [3, 1.3, .7, .45] };

/** 종류에 적힌 창이 없을 때의 창. */
const PLAIN = { bay: 3, width: 1.7, sill: .95, head: .55 };

/** 밤에 비는 건물: 성당·교회·절, 살창을 단 한옥과 궁궐 전각, 박물관·미술관·기념관, 이름으로만 알 수 있는 궁궐 문·사당·정자. 대학의 주년 기념관은 강의동이라 뺀다. */
const heritage = /^(사직단|종묘|경복궁 |창덕궁 |창경궁 |경희궁 |덕수궁 )|대웅전|극락보전|판전|부군당|무후묘|대교당|총무당|순교성지|보신각|^(팔각정|석파정|황학정|용왕정|중명전|길상사|보광사|불광사|영화사|삼천사|성불사|지덕사|청권사)$/u;
const settled = ({ type, name = '', skin }) => type === 'church' || type === 'hanok' || skin?.window === 'lattice' || heritage.test(name);
const quiet = a => settled(a) && (a.type !== 'hanok' || a.skin?.window === 'lattice') || a.type === 'faith' || a.type === 'temple' || museum(a), museum = ({ type, name = '' }) => type === 'culture' && /박물관|미술관|기념관|역사관|전시관/u.test(name) && !/주년/u.test(name);

/** 윤곽을 감싸는 네모의 짧은 변. */
const middleSpan = ring => { const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]); return Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)); };

/** 모든 명소가 물려받는 몸: 벽, 창, 1층, 출입구, 지붕, 옥상, 간판. 종류마다 다른 것만 아래에서 바꾼다. */
class Landmark {
  body = { kind: 'stucco', color: '#d5d1c7' }; trim = '#8f9496'; base = { kind: 'stone-large', color: '#a9a59c' }; glass = GLASS; frame = '#3a4246';
  win = PLAIN; ink = '#f4f4f0'; board = '#33424c'; canopy = [5, 2.4]; bands = false; steps = 2;

  constructor(m, a) {
    this.m = m; this.a = a; this.rand = seeded(a.seed ?? 1); this.lamps = seeded((a.seed ?? 1) + 7919); this.H = Math.max(2.8, a.height); this.N = Math.max(1, Math.round(a.floors));
    this.G = this.N === 1 ? this.H - .5 : Math.min(this.H * .4, Math.max(3.2, this.H / this.N * 1.15)); this.F = this.N > 1 ? (this.H - this.G - .7) / (this.N - 1) : 0;
    const raw = faces(a.ring), yard = (a.holes ?? []).flatMap(hole => faces(hole).map(e => ({ ...e, nx: -e.nx, nz: -e.nz }))); this.edges = [...raw, ...yard].map(e => { const f = face(0, 0, e.nx, e.nz), same = f.tx * e.tx + f.tz * e.tz > 0, o = same ? e.a : e.b; return { ...face(o[0], o[1], e.nx, e.nz), L: e.length }; });
    this.look = a.look ?? {};
    this.front = a.facing === undefined ? this.edges.reduce((best, e) => e.L > best.L ? e : best) : this.edges[raw.indexOf(frontOf(raw, a.facing))]; this.mid = middle(a.ring); this.quiet = quiet(a);
  }
  /** 창을 정한다: 종류의 기본 창 → 외벽 자료의 창 → 사진을 보고 적은 창과 유리색. 뒤에 오는 것이 이긴다. 교회·절·궁궐처럼 모양이 정해진 전각은 종류의 창을 지킨다. */
  openings() {
    const { a, look } = this, seen = look.window?.kind, kind = seen ?? a.skin?.window, shape = WINDOWS[kind], k = shape ? .94 + this.rand() * .12 : 1, fixed = !seen && settled(a);
    const usual = this.win === PLAIN ? 0 : this.count();
    if (shape && !(fixed && this.win !== PLAIN)) this.win = { bay: shape[0] * k, width: shape[1] * k, sill: shape[2], head: shape[3] };
    if (shape && !fixed) this.kind = kind;
    if (look.glass) this.glass = [look.glass, look.glass, shade(look.glass, .9), shade(look.glass, 1.1)];
    const per = look.window?.perFloor; if (per > 1 && per < 60) { const bay = (this.front.L - 2 * this.margin()) / per, k = bay / this.win.bay; if (bay > .9 && bay < 9) this.win = { ...this.win, bay, width: Math.min(bay * .92, this.win.width * k) }; }
    // 기본 창으로 이미 유리를 벽에 붙이던 건물은 창이 줄어도 구멍을 뚫지 않는다. 나머지는 구멍을 뚫는 창의 수가 기본 창일 때를 넘지 않게 위층부터 유리를 붙인다. 가까이서 보는 1~3층은 늘 뚫는다.
    this.crowded = usual > 320; this.deep = usual && this.kind ? Math.max(3, Math.floor(this.N * usual / Math.max(1, this.count()))) : this.N;
  }
  /** 밤에 불이 켜지는 방의 종류(curtain.js의 nightRooms). */
  get rooms() { return this.quiet ? 'quiet' : this.kind === 'curtain' ? 'glass' : 'window'; }
  floorY(k) { return this.G + k * this.F; }
  finishes() { const { m, a } = this, old = a.year ? Math.min(.6, Math.max(.1, (2026 - a.year) / 80)) : .3; const skin = this.plain ? undefined : a.skin; if (skin) { this.frame = skin.frame ?? this.frame; if (!this.own) this.trim = skin.trim ?? this.trim; } this.wall = m.finish(skin?.finish ?? this.body.kind, skin?.wall ?? this.body.color, old * .6, old); this.foot = m.finish(this.base.kind, this.look.base?.color ?? this.base.color, old * .6, old); this.top = m.finish('concrete', a.roof ?? '#8f9390', .2, .35); }

  /** 벽 끝에서 창까지 비우는 폭. */
  margin() { return .4; }
  /** 벽면 한 층에 서는 창의 수와 간격. 벽의 35% 넘게 비고 창 하나가 7할 넘게 들어갈 자리가 남으면, 그 벽면만 간격과 폭을 함께 좁혀(15%까지) 하나를 더 넣는다. */
  row(e) {
    const { bay, width } = this.win, fit = (e.L - 2 * this.margin()) / bay, n = Math.floor(fit + 1e-6);
    if (!this.kind || n < 1 || fit - n < .7 || e.L - n * bay <= e.L * .35) return { bay, width, n };
    const k = fit / (n + 1); return { bay: bay * k, width: width * k, n: n + 1 };
  }
  /** 벽면 한 층의 창. [왼쪽, 오른쪽, 아래, 위] 목록. */
  windows(e, y0, y1) {
    // 층이 낮아 창 높이가 0.4 m도 남지 않으면 아래 벽과 위 벽을 함께 줄인다.
    const room = y1 - y0, thick = this.win.sill + this.win.head, squeeze = room - thick < .4 ? Math.max(0, room * .6 / thick) : 1, sill = this.win.sill * squeeze, head = this.win.head * squeeze;
    const { bay, width, n } = this.row(e), lead = (e.L - n * bay) / 2;
    if (e.L < 2.2) return [];
    if (!n) return [[e.L / 2 - .45, e.L / 2 + .45, y0 + sill, y1 - head]];
    return Array.from({ length: n }, (_, i) => [lead + i * bay + (bay - width) / 2, lead + i * bay + (bay + width) / 2, y0 + sill, y1 - head]);
  }
  /** 벽을 따라 i번째 창의 불빛. 유리벽은 세 칸이 한 방이라 함께 켜고 끈다. */
  night(i, roll = this.rand()) { if (this.rooms !== 'glass' || i % 3 === 0) this.roll = roll; return roomGlow(this.rooms, this.roll); }
  /** 창이 많은 큰 건물은 구멍을 뚫지 않고 틀과 유리를 벽에 붙인다. */
  storey(e, y0, y1, seed) {
    const { m } = this, list = this.windows(e, y0, y1);
    if (m.fine && !this.many && y0 < this.floorY(this.deep - 1) - .01) { pierced(m, e, 0, e.L, y0, y1, 0, list, this.wall, { tones: this.glass, frame: this.frame, seed, depth: .22, bay: 1.2, row: 3, rooms: this.rooms, backed: Boolean(this.kind) }); return; }
    m.slab(e, 0, e.L, y0, y1, 0, 0, this.wall, 'f');
    // 틀이 서로 맞닿는 창은 한 줄의 틀을 판 한 장으로 그린다.
    let from; const joins = i => this.kind && list[i + 1] && list[i + 1][0] - list[i][1] < .17;
    list.forEach(([a, b, c, d], i) => {
      from ??= a; if (m.fine && !joins(i)) { m.leaf(e, rect(from - .07, b + .07, c - .07, d + .07, .03), this.frame, metal); from = undefined; }
      m.leaf(e, rect(a, b, c, d, .05), this.glass[Math.floor(this.rand() * this.glass.length)], { rough: .14, metal: .28, glow: this.night(i) });
      if (m.fine && b - a > (this.kind === 'grid' ? 1.75 : 1.6)) m.leaf(e, rect((a + b) / 2 - .03, (a + b) / 2 + .03, c, d, .07), this.frame, metal);
    });
  }
  /** 건물의 창 수. */
  count() { return this.edges.reduce((n, e) => n + this.windows(e, 0, 3).length, 0) * this.N; }
  walls() {
    const { m } = this; this.many = this.flush || this.crowded || this.count() > 320;
    this.edges.forEach((e, i) => {
      m.slab(e, 0, e.L, FOOT, 0, 0, .05, this.foot, 'ft'); this.ground(e, i);
      for (let k = 0; k < this.N - 1; k++) this.storey(e, this.floorY(k), this.floorY(k + 1), i * 31 + k);
      this.crown(e);
      if (this.bands && this.N > 1) for (let k = 0; k < this.N; k++) m.leaf(e, rect(0, e.L, this.floorY(k) - .14, this.floorY(k) + .14, .06), this.trim, matt);
    });
  }
  /** 사진에서 본 색 띠: 높이의 비율로 적힌 자리를 벽 바로 앞에 얇게 두르되 창은 남긴다. */
  stripes() {
    for (const { from, to, color } of this.look.bands ?? []) {
      const y0 = this.H * from, y1 = this.H * to; if (!(y1 > y0)) continue;
      for (const e of this.edges) {
        if (y1 - y0 < 1.2) { this.m.leaf(e, rect(0, e.L, y0, y1, .065), color, matt); continue; }
        for (let k = 0; k < this.N; k++) {
          const low = k ? this.floorY(k - 1) : 0, high = k ? this.floorY(k) : this.G, a = Math.max(y0, low), b = Math.min(y1, high); if (b - a < .3) continue;
          let u = 0; for (const [p, q, c, d] of this.windows(e, low, high)) { if (p - u > .05) this.m.leaf(e, rect(u, p, a, b, .025), color, matt); if (c - .08 > a) this.m.leaf(e, rect(p, q, a, Math.min(b, c - .08), .025), color, matt); if (d + .08 < b) this.m.leaf(e, rect(p, q, Math.max(a, d + .08), b, .025), color, matt); u = q; }
          if (e.L - u > .05) this.m.leaf(e, rect(u, e.L, a, b, .025), color, matt);
        }
      }
    }
  }
  ground(e, i) { if (e === this.front) this.lobby(e); else this.storey(e, 0, this.G, i + 500); }
  /** 정면 1층: 가운데 유리 현관, 양옆은 창. */
  lobby(e) {
    const { m, G } = this, half = Math.min(this.canopy[0] / 2, e.L * .35), c = e.L / 2, a = c - half, b = c + half;
    m.slab(e, 0, a, 0, G, 0, 0, this.wall, 'f'); m.slab(e, b, e.L, 0, G, 0, 0, this.wall, 'f');
    for (const [u, v, y0, y1] of this.windows(e, 0, G)) if (v < a - .2 || u > b + .2) { m.leaf(e, rect(u - .07, v + .07, y0 - .07, y1 + .07, .03), this.frame, metal); m.leaf(e, rect(u, v, y0, y1, .05), this.glass[0], { rough: .14, metal: .28, glow: this.night(0, this.lamps()) }); }
    const door = Math.min(G - .5, 3.2); m.slab(e, a, b, door, G, 0, 0, this.wall, 'f'); curtain(m, e, a, b, 0, door, .02, { bay: 1.1, row: 2.3, tones: ['#62777a', '#55696c'], frame: '#b9bfc0', line: .09, seed: 8, lit: .5 });
    this.porch(e, a, b, door);
  }
  porch(e, a, b, y) {
    const { m } = this, out = this.canopy[1]; m.slab(e, a - .4, b + .4, y, y + .35, 0, out, this.foot, 'flrtu');
    for (const u of [a, b]) m.bar(e, u, y / 2, out - .3, [.22, y, .22], this.trim, metal);
    for (let i = 0; i < this.steps; i++) m.slab(e, a - 1 - (this.steps - i) * .3, b + 1 + (this.steps - i) * .3, FOOT, -.15 * i, 0, out + (i + 1) * .35, this.foot, 'flrt');
  }
  /** 처마 위 난간벽. */
  crown(e) { const { m, H } = this; m.slab(e, 0, e.L, H - .7, H + .5, 0, 0, this.wall, 'f'); m.slab(e, 0, e.L, H + .38, H + .5, -.3, .08, this.foot, 'ftu'); m.slab(e, 0, e.L, H, H + .4, -.28, -.28, this.wall, 'f'); }
  roof() { this.lid(this.a.ring, this.a.holes ?? [], this.H); }
  lid(ring, holes, y) { const open = r => (r[0][0] === r.at(-1)[0] && r[0][1] === r.at(-1)[1] ? r.slice(0, -1) : r).map(([x, z]) => new THREE.Vector2(x, z)), outer = open(ring), inner = holes.map(open), all = [outer, ...inner].flat(); for (const t of THREE.ShapeUtils.triangulateShape(outer, inner)) this.m.poly(t.map(i => [all[i].x, y, all[i].y]), this.top, [0, 1, 0]); }
  /** 옥상: 계단실, 실외기. 윤곽 안쪽의 가운데에 건물 크기에 맞춰 놓는다. */
  rooftop() {
    const { m, H } = this, [x, z] = this.mid, s = Math.min(3.2, Math.max(1.4, Math.sqrt(this.a.area ?? 150) * .12)); if (!this.inside(x, z)) return;
    m.box(x - s, x + s, H, H + 2.7, z - s * .8, z + s * .8, this.wall); if (m.fine) m.leaf(face(x - s, z + s * .8, 0, 1), rect(s - .45, s + .45, H, H + 2, .03), '#7d8688', metal);
    for (const [dx, dz] of [[s * 2.4, 0], [-s * 2.4, s], [0, s * 2.4]]) if ([[-1, -1], [1, 1], [-1, 1], [1, -1]].every(([p, q]) => this.inside(x + dx + p * s * .7, z + dz + q * s * .5))) chillers(m, x + dx - s * .6, x + dx + s * .6, z + dz - s * .4, z + dz + s * .4, H, 1.3);
  }
  inside(x, z) { return this.within(this.a.ring, x, z) && !(this.a.holes ?? []).some(hole => this.within(hole, x, z)); }
  within(r, x, z) { let hit = false; for (let i = 1; i < r.length; i++) { const [a, b] = r[i - 1], [c, d] = r[i]; if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) hit = !hit; } return hit; }
  /** 정면 위쪽의 이름. 벽 길이에 맞춰 글자 크기를 정한다. */
  sign(e = this.front, y = this.H + .56, max = 1.3, color = this.ink, back = this.board, out = 0) {
    const seen = this.look.sign; if (seen) { color = seen.color ?? color; back = seen.back === undefined ? back : seen.back; }
    const text = seen?.text?.slice(0, 18) ?? this.a.name, room = e.L * .8; if (!text) return;
    const size = Math.min(max, room / (text.length * 1.12)); if (size < .22) return;
    const wide = text.length * size * 1.12, u = (e.L - wide) / 2, y0 = y;
    if (back) this.m.slab(e, u - size * .5, u + wide + size * .4, y0 - size * .35, y0 + size * 1.35, out, out + .16, this.m.finish('metal-cassette', back, .1, .1), 'flrtu');
    if (this.m.fine) letters(this.m, e, text, u, y0, (back ? .2 : .1) + out, size, color, { finish: glow });
  }
  feature() {}
  /**
   * 사진에서 눈에 띈 부위: 종류 공통 모양으로 안 되는 것을 부품으로 덧붙인다(args.extra, 60개까지).
   * 좌표는 정면 기준이다: u는 정면 왼쪽 끝에서 오른쪽으로(m), y는 바닥에서 위로(m), w는 벽에서 바깥으로(m).
   * op: bevel {at,size,color,soft,turn} · rod {from,to,radius,color} · ball {at,size,color} · turn {at,profile,sides,color} · loft {path,radius,color} · wall {u0,u1,y0,y1,w0,w1,finish,color}
   */
  extras() {
    const list = this.a.extra; if (!Array.isArray(list)) return; const { m } = this, e = this.front, at = ([u, y, w]) => m.place(m.on(e, u, y, w)), yaw = Math.atan2(e.nx * m.cos + e.nz * m.sin, -e.nx * m.sin + e.nz * m.cos);
    for (const op of list.slice(0, 60)) {
      if (op.op === 'bevel') m.parts.box(op.size, at(op.at), op.color ?? this.trim, { turn: [0, yaw + (op.turn ?? 0), 0], soft: Math.max(.01, op.soft ?? .02), ...matt });
      else if (op.op === 'rod') m.parts.bar(at(op.from), at(op.to), op.radius ?? .1, op.color ?? this.trim, { sides: 8, ...metal });
      else if (op.op === 'ball') m.parts.ball(op.size, at(op.at), op.color ?? this.trim, matt);
      else if (op.op === 'turn') m.parts.add(turnedProfile(op.profile, Math.min(32, op.sides ?? 16)), at(op.at), op.color ?? this.trim, matt);
      else if (op.op === 'loft') m.parts.add(lofted(new THREE.CatmullRomCurve3(op.path.slice(0, 16).map(p => new THREE.Vector3(...at(p)))), () => Math.min(2, Math.max(.02, op.radius ?? .1))), undefined, op.color ?? this.trim, matt);
      else if (op.op === 'wall') m.slab(e, op.u0, op.u1, op.y0, op.y1, op.w0 ?? 0, op.w1 ?? .3, m.finish(op.finish ?? 'concrete', op.color ?? this.trim, .2, .3), 'flrtu');
    }
  }
  put() { this.openings(); this.finishes(); this.walls(); this.roof(); this.rooftop(); this.feature(); this.extras(); this.stripes(); this.sign(); }
  make() { this.put(); return this.m.build(this.a.name || this.a.type); }
}

class School extends Landmark {
  body = { kind: 'stucco', color: '#e0d6c2' }; trim = '#b7653f'; bands = true; win = { bay: 2.7, width: 2.2, sill: .85, head: .5 }; canopy = [6.5, 3]; steps = 3; frame = '#e6e8e6'; board = null; ink = '#2d4a6b';
  sign() { const e = this.front, c = e.L; if (!this.a.name) return; const size = Math.min(1.5, c * .36 / (this.a.name.length * 1.12)); if (this.m.fine && size > .2) letters(this.m, e, this.a.name, c * .05, this.H + .56, 0, size, this.ink, { finish: matt }); }
}
class University extends Landmark {
  body = { kind: 'stone', color: '#c9c3b6' }; base = { kind: 'stone-rough', color: '#9a948a' }; win = { bay: 3.4, width: 2.1, sill: .6, head: .45 }; canopy = [9, 3.4]; steps = 5; board = null; ink = '#4a4138';
  sign() { super.sign(this.front, Math.min(this.G - .5, 3.2) + .42, .8, this.ink, null, this.canopy[1] - .3); }
}
class Kids extends Landmark {
  body = { kind: 'stucco', color: '#f0e6cf' }; win = { bay: 2.6, width: 1.7, sill: .8, head: .6 }; board = '#4d8a63';
}
class Apartment extends Landmark {
  body = { kind: 'stucco', color: '#e3e0d8' }; trim = '#7f8f9c'; canopy = [3.6, 2]; steps = 1; board = null; win = { bay: 3.8, width: 3, sill: .7, head: .4 }; frame = '#aeb6b8';
  /** 자료의 창은 모서리 세로 띠(0.7 m)를 비켜 선다. */
  margin() { return this.kind ? .7 : .4; }
  ground(e, i) { const { m, G } = this; if (e === this.front) return super.lobby(e); m.slab(e, 0, e.L, 0, G, 0, .06, this.foot, 'ft'); if (i % 2 === 0 && e.L > 6) m.leaf(e, rect(e.L / 2 - 1, e.L / 2 + 1, .2, G - .8, .1), '#4b585d', metal); }
  /** 옥상 구조물, 모서리 세로 띠, 옆벽의 동 번호. */
  feature() {
    const { m, H } = this, crown = m.finish('concrete', '#7f8f9c', .1, .2); for (const e of this.edges) if (e.L > 3) { m.leaf(e, rect(0, Math.min(.7, e.L * .1), this.G, H, .07), this.trim, matt); m.slab(e, 0, e.L, H + .5, H + 2.1, -.5, .1, crown, 'fltru'); }
    const number = /^\d{2,4}/u.exec(this.a.name)?.[0]; if (!number) return; const side = this.edges.filter(e => e.L > 7).sort((a, b) => a.L - b.L).slice(0, 2); for (const e of side) { const size = Math.min(4.2, e.L / 4.2); if (m.fine) letters(m, e, number, (e.L - number.length * size * .84) / 2, H * .82 - size, .12, size, '#4e5f6c', { thick: .2, finish: matt }); }
  }
  sign() { if (!/^\d{2,4}/u.test(this.a.name ?? '')) super.sign(this.front, this.H + .7, 1.15, '#f1f3f2', null, .08); }
}
/** 넓은 윤곽의 초고층: 윤곽 전체는 아래 상가이고, 탑은 긴 축의 양 끝에 선다. */
class Complex extends Apartment {
  make() {
    const { m, a } = this, r = a.ring, [cx, cz] = this.mid, low = Math.min(5, Math.max(3, Math.round(this.N * .12))), y = low * 4.4; let xx = 0, zz = 0, xz = 0;
    for (const [x, z] of r) { xx += (x - cx) ** 2; zz += (z - cz) ** 2; xz += (x - cx) * (z - cz); }
    const turn = Math.atan2(2 * xz, xx - zz) / 2, ux = Math.cos(turn), uz = Math.sin(turn), along = r.map(([x, z]) => (x - cx) * ux + (z - cz) * uz), cross = r.map(([x, z]) => (z - cz) * ux - (x - cx) * uz), far = Math.max(...along), near = Math.min(...along), wide = Math.max(...cross) - Math.min(...cross), most = Math.min(15, Math.max(9, wide * .36)), spots = [];
    for (const [from, to] of [[near, 0], [far, 0]]) search: for (let side = most; side >= 8; side -= 1) for (let k = 0, at = from; k < 60; k++, at += (to - from) / 60) { const mid = cross.reduce((s, v) => s + v, 0) / cross.length, found = [0, .2, -.2, .4, -.4].map(q => mid + q * wide).find(v => [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([p, q]) => { const s = at + p * side * .92, w = v + q * side * .92; return this.inside(cx + s * ux - w * uz, cz + s * uz + w * ux); })); if (found !== undefined) { spots.push([at, found, side]); break search; } }
    const apart = spots.length > 1 && Math.hypot(spots[0][0] - spots[1][0], spots[0][1] - spots[1][1]) > spots[0][2] + spots[1][2] + 2 ? spots : spots.slice(0, 1); if (!apart.length) return super.make();
    new Retail(m, { ...a, height: y, floors: low }).put();
    for (const [s, w, side] of apart) { const c = [cx + s * ux - w * uz, cz + s * uz + w * ux], k = side * .34, plan = [[-side, -side + k], [-side + k, -side], [side - k, -side], [side, -side + k], [side, side - k], [side - k, side], [-side + k, side], [-side, side - k]].map(([p, q]) => [c[0] + p * ux - q * uz, c[1] + p * uz + q * ux]); const tower = new Apartment(new Lift(m, y), { ...a, name: '', ring: [...plan, plan[0]], holes: [], area: side * side * 3.6, height: this.H - y, floors: this.N - low }); tower.put(); }
    return m.build(a.name || a.type);
  }
}
/** 같은 벽·부품 더미에 y만 올려 짓는 석공. */
class Lift extends Mason { constructor(m, y) { super(m.lib, { at: [m.at[0], m.at[1] + y, m.at[2]], turn: Math.atan2(m.sin, m.cos), fine: m.fine, wall: m.wall, parts: m.parts, trees: m.trees }); } }

class Office extends Landmark {
  /** 업무 건물, 역, 강당은 창이 바뀌어도 유리를 벽에 붙인다. */
  flush = true;
  body = { kind: 'metal-cassette', color: '#b9c0c2' }; canopy = [7, 2.6]; board = null; ink = '#f7f7f2';
  /** 자료의 창이 유리벽이 아니면 그 창을 낸다. 벽 양 끝의 세로 날(0.6 m)은 비켜 선다. */
  get plainWall() { return Boolean(this.kind) && this.kind !== 'curtain'; }
  margin() { return this.plainWall ? .7 : .4; }
  storey(e, y0, y1, seed) { const { m } = this; if (this.plainWall) return super.storey(e, y0, y1, seed); if (e.L < 2) return m.slab(e, 0, e.L, y0, y1, 0, 0, this.wall, 'f'); m.slab(e, 0, e.L, y0, y0 + .8, 0, 0, this.wall, 'f'); curtain(m, e, 0, e.L, y0 + .8, y1, -.05, { bay: this.N > 9 ? 2.4 : 1.6, row: 3, tones: BLUE, frame: '#8c989d', line: .08, seed, rooms: this.quiet ? 'quiet' : 'glass' }); }
  feature() { const { m, H } = this; this.edges.forEach(e => { if (e.L > 4) { m.slab(e, 0, .6, 0, H, 0, .25, this.wall, 'flr'); m.slab(e, e.L - .6, e.L, 0, H, 0, .25, this.wall, 'flr'); } }); if (this.N > 9 && this.inside(...this.mid)) m.parts.bar(m.place([this.mid[0], H + 2.6, this.mid[1]]), m.place([this.mid[0], H + 10, this.mid[1]]), .12, '#c9cdcd', { sides: 6, end: .03, ...metal }); }
}
class Civic extends Landmark {
  body = { kind: 'stone', color: '#d8d6cf' }; win = { bay: 2.4, width: 1.9, sill: .9, head: .6 }; canopy = [6, 3]; board = '#2f5d8c'; bands = true; trim = '#9aa3a6'; steps = 3;
}
class Police extends Civic { own = true; board = '#23457f'; trim = '#2f5d9c'; }
class FireHouse extends Civic {
  own = true;
  board = '#b5322a'; trim = '#c2443a';
  /** 정면 1층은 소방차가 나오는 빨간 문. */
  lobby(e) { const { m, G } = this, n = Math.max(1, Math.floor(e.L / 4.6)), w = e.L / n; m.slab(e, 0, e.L, G - .5, G, 0, 0, this.wall, 'f'); for (let i = 0; i < n; i++) { m.slab(e, i * w, i * w + .4, 0, G - .5, 0, 0, this.wall, 'f'); m.slab(e, (i + 1) * w - .4, (i + 1) * w, 0, G - .5, 0, 0, this.wall, 'f'); cladding(m, e, i * w + .4, (i + 1) * w - .4, 0, G - .5, -.15, { color: '#b9362c', seam: '#7c2019', bay: 4, row: .5, seed: i + 2 }); } }
}
class Hospital extends Landmark {
  own = true;
  body = { kind: 'metal-cassette', color: '#e9ebe8' }; trim = '#4f9c86'; bands = true; canopy = [10, 4.5]; win = { bay: 2.6, width: 2.1, sill: .9, head: .55 }; board = null; ink = '#2d7f6a'; glass = BLUE;
}
class Church extends Landmark {
  body = { kind: 'brick', color: '#a4563e' }; win = { bay: 3.2, width: 1, sill: .7, head: .3 }; board = null; ink = '#f0ece0'; canopy = [4, 2.2]; steps = 4;
  /** 정면의 종탑, 뾰족지붕, 십자가. */
  feature() { const { m, H } = this, e = this.front, c = e.L / 2, w = Math.min(2.6, e.L * .2), up = H + Math.max(5, H * .4), p = m.on(e, c, up, -w + .5); m.slab(e, c - w, c + w, this.G + .4, up, -2 * w + .5, .5, this.wall, 'flrtu'); m.slab({ ...face(p[0] - e.nx * w, p[2] - e.nz * w, -e.nx, -e.nz) }, -w, w, H, up, 0, 0, this.wall, 'f'); m.spire(p, w, w * 3, m.finish('concrete', '#5c6b70', .2, .2), { crockets: 0, finial: false, turn: Math.atan2(e.nz, e.nx) + Math.PI / 4 }); curtain(m, e, c - w * .4, c + w * .4, this.G + 1, H - .4, .55, { bay: .7, row: 1.2, tones: ['#7c5a9a', '#4f79a8', '#b0734a', '#5c8f6b'], frame: '#4d3c35', seed: 6 }); const y = up + w * 3; m.bar(e, c, y + 1, -w + .5, [.16, 2.4, .16], '#f3f2ea', glow); m.bar(e, c, y + 1.4, -w + .5, [1.2, .16, .16], '#f3f2ea', glow); }
}
class Culture extends Landmark {
  body = { kind: 'stone-large', color: '#cfc9bd' }; canopy = [8, 3.4]; glass = BLUE; board = null; ink = '#3c4a50'; win = { bay: 4.2, width: 2.6, sill: .5, head: .5 }; steps = 4;
  /** 자료의 창은 정면 유리벽에 걸리거나 그 뒤에 가리는 자리를 비운다. */
  windows(e, y0, y1) { const list = super.windows(e, y0, y1), { L } = e; return this.kind && e === this.front && y0 >= this.G && this.H - this.G >= 2.5 && L >= 7 ? list.filter(([a, b]) => b < L * .22 - .2 || a > L * .78 + .2) : list; }
  /** 정면 가운데는 여러 층을 한 번에 여는 유리벽, 그 앞에 세로 날. */
  feature() { const { m, H, G } = this, e = this.front, a = e.L * .22, b = e.L * .78; if (H - G < 2.5 || e.L < 7) return; curtain(m, e, a, b, G + .5, H - 1.5, .3, { bay: 1.5, row: 2, tones: BLUE, frame: '#dfe4e4', seed: 9, rooms: this.quiet ? 'quiet' : 'glass' }); for (const u of [a, b]) m.slab(e, u - .2, u + .2, G + .4, H - 1.3, 0, .6, this.foot, 'flrtu'); m.slab(e, a - .2, b + .2, H - 1.5, H - 1.2, 0, .7, this.foot, 'flrtu'); if (m.fine) for (let u = a + 1.5; u < b - 1; u += 1.5) m.slab(e, u - .04, u + .04, G + .5, H - 1.5, .3, .62, m.finish('wood', '#9c7a56', .2, .2), 'flr'); }
  sign() { super.sign(this.front, this.H - 1.1, .9, this.ink, null, .02); }
}
class Station extends Landmark {
  flush = true;
  body = { kind: 'metal-cassette', color: '#cfd4d6' }; canopy = [14, 5]; board = '#1f4f93'; glass = BLUE; steps = 1;
  storey(e, y0, y1, seed) { if (this.kind && this.kind !== 'curtain') return super.storey(e, y0, y1, seed); if (e.L < 2) return this.m.slab(e, 0, e.L, y0, y1, 0, 0, this.wall, 'f'); this.m.slab(e, 0, e.L, y0, y0 + .5, 0, 0, this.wall, 'f'); curtain(this.m, e, 0, e.L, y0 + .5, y1, 0, { bay: 1.8, row: 1.8, tones: BLUE, frame: '#b4bcbf', seed, rooms: this.quiet ? 'quiet' : 'glass' }); }
  /** 정면 위로 나온 활 모양 금속 지붕. */
  feature() { const { m, H } = this, e = this.front, n = m.fine ? 16 : 6, at = i => [e.L * i / n, H + .5 + Math.sin(Math.PI * i / n) * Math.min(3.2, e.L * .08)]; const steel = m.finish('metal-cassette', '#8fa0aa', .1, .15); for (let i = 1; i <= n; i++) { const [a, p] = at(i - 1), [b, q] = at(i); m.sheet(e, [[a, p, -6], [b, q, -6], [b, q, 2], [a, p, 2]], steel, [0, 1, 0]); m.leaf(e, [[a, p - .5, 2], [b, q - .5, 2], [b, q, 2], [a, p, 2]], '#e8ecec', metal); m.leaf(e, [[a, H, .04], [b, H, .04], [b, q, .04], [a, p, .04]], BLUE[i % 4], { rough: .14, metal: .28 }); } }
  sign() { super.sign(this.front, Math.min(this.H - 1.4, this.G + .6), 1.5, '#ffffff', this.board); }
}
class Parking extends Landmark {
  body = { kind: 'concrete', color: '#b9b9b3' }; board = '#2b62a8'; canopy = [6.5, 1];
  storey(e, y0, y1) { const { m } = this; m.slab(e, 0, e.L, y0 - .3, y0 + 1.05, 0, 0, this.wall, 'ft'); m.leaf(e, rect(0, e.L, y0 + 1.05, y1 - .3, -.6), '#2b3033', matt); for (let u = 0; u < e.L; u += 5.5) m.slab(e, u, Math.min(e.L, u + .5), y0 + 1.05, y1 - .3, -.5, 0, this.wall, 'flr'); if (m.fine) blades(m, e, 0, e.L, [y0 + 1.5, y0 + 1.9], -.06, 0, '#c9cfd1', .06); }
  feature() { const { m, H } = this, e = this.front, s = Math.min(1.6, e.L * .1); m.slab(e, .6, .6 + s * 1.6, H - s * 1.9, H - .2, 0, .3, m.finish('metal-cassette', '#2b62a8', .1, .1), 'flrtu'); m.leaf(e, rect(.6 + s * .5, .6 + s * .7, H - s * 1.6, H - .5, .34), '#ffffff', glow); m.leaf(e, rect(.6 + s * .7, .6 + s * 1.15, H - s * .75, H - .5, .34), '#ffffff', glow); m.leaf(e, rect(.6 + s * .95, .6 + s * 1.15, H - s * 1.05, H - .5, .34), '#ffffff', glow); m.leaf(e, rect(.6 + s * .7, .6 + s * 1.15, H - s * 1.2, H - s * 1.02, .34), '#ffffff', glow); }
}
class Retail extends Landmark {
  /** 큰 매장은 창이 많아 구멍을 뚫지 않고 유리를 벽에 붙인다. */
  flush = true;
  /** 외벽 자료나 사진에 창이 있으면 그 창을 낸다. 창 자료가 없는 창고형 매장만 판벽으로 막는다. */
  get open() { return Boolean(this.look.window?.kind ?? this.a.skin?.window); }
  /** 벽 위쪽을 두르는 띠. 창이 있으면 맨 위 창보다 위에 두른다. */
  feature() { const top = this.open ? this.H - .3 : this.H - 2.5; if (this.a.skin?.trim) for (const e of this.edges) this.m.leaf(e, rect(0, e.L, top - .4, top, .05), this.a.skin.trim, matt); }
  body = { kind: 'metal-cassette', color: '#d9d8d3' }; board = '#c8412f'; canopy = [12, 3.5];
  storey(e, y0, y1, seed) { if (this.open || e.L < 2) return super.storey(e, y0, y1, seed); cladding(this.m, e, 0, e.L, y0, y1, 0, { color: this.a.skin?.wall ?? '#d9d8d3', bay: 3, row: 1.6, seed: seed + 1 }); }
  ground(e, i) { if (e === this.front) return super.lobby(e); if (e.L < 4) return this.m.slab(e, 0, e.L, 0, this.G, 0, 0, this.wall, 'f'); curtain(this.m, e, 0, e.L, 0, this.G - .8, -.05, { bay: 2.4, row: 3, tones: GLASS, frame: '#a9b1b3', seed: i, lit: .5 }); this.m.slab(e, 0, e.L, this.G - .8, this.G, 0, .2, this.wall, 'flrtu'); }
  sign() { super.sign(this.front, this.H - 2.4, 2.2); }
}
class Shops extends Landmark {
  body = { kind: 'brick', color: '#b08a6c' }; win = { bay: 2.8, width: 2.1, sill: .85, head: .7 }; frame = '#50595c';
  /** 정면 1층은 점포: 유리 앞면과 위의 간판띠. */
  lobby(e) { const { m, G } = this, n = Math.max(1, Math.round(e.L / 4.5)), w = e.L / n, tones = ['#37596e', '#8a3f34', '#476b4a', '#5a4a6d', '#b88a3a']; for (let i = 0; i < n; i++) { const a = i * w, b = a + w; m.slab(e, a, a + .25, 0, G, 0, 0, this.wall, 'f'); m.slab(e, b - .25, b, 0, G, 0, 0, this.wall, 'f'); curtain(m, e, a + .25, b - .25, 0, G - 1, -.1, { bay: 1.3, row: 2.6, tones: GLASS, frame: '#aab1b2', seed: i + 4, lit: .6 }); m.slab(e, a + .1, b - .1, G - 1, G - .1, 0, .22, m.finish('metal-cassette', tones[Math.floor(this.rand() * 5)], .1, .2), 'flrtu'); m.slab(e, a, b, G - .1, G, 0, 0, this.wall, 'f'); } }
  sign() { super.sign(this.front, this.N > 1 ? this.G + .15 : this.G - .85, .62); }
}
class House extends Landmark { body = { kind: 'brick', color: '#a8694e' }; canopy = [2, 1.2]; steps = 1; win = { bay: 2.8, width: 1.3, sill: .9, head: .6 }; sign() { super.sign(this.front, Math.min(this.G - .2, this.H - .8), .5); } }
class Hall extends Landmark {
  flush = true;
  body = { kind: 'metal-cassette', color: '#c3c9c8' }; board = '#35505f'; canopy = [7, 2.6];
  storey(e, y0, y1, seed) { const { m } = this; if (this.kind) return super.storey(e, y0, y1, seed); cladding(m, e, 0, e.L, y0, y1, 0, { color: this.a.skin?.wall ?? '#c3c9c8', bay: 1.2, row: 6, seed: seed + 2 }); if (e.L > 4 && y1 - y0 > 2.4) curtain(m, e, .8, e.L - .8, y1 - 1.5, y1 - .5, .03, { bay: 1.6, row: 1, tones: GLASS, frame: '#8c979a', seed, rooms: this.quiet ? 'quiet' : 'window' }); }
}
/** 둥글거나 팔각에 가까운 강당: 꼭대기로 모이는 지붕. */
class Round extends Hall {
  roof() { const { m, H } = this, r = this.a.ring, [x, z] = this.mid, rise = Math.min(9, Math.sqrt(this.a.area) * .22); for (let i = 1; i < r.length; i++) { const [a, b] = [r[i - 1], r[i]]; m.poly([[a[0], H + .5, a[1]], [b[0], H + .5, b[1]], [x, H + rise, z]], this.top, [(a[0] + b[0]) / 2 - x, rise, (a[1] + b[1]) / 2 - z]); } }
  rooftop() {} crown(e) { this.m.slab(e, -.1, e.L + .1, this.H - .7, this.H + .5, 0, .35, this.wall, 'flrtu'); }
}

class Hanok extends Landmark {
  plain = true;
  body = { kind: 'stucco', color: '#eee7d8' }; base = { kind: 'stone-rough', color: '#aaa499' };
  /** 나무 기둥과 회벽, 살창. 지붕은 윤곽을 감싸는 네모의 기와 우진각. args.hall은 절과 사당의 전각이다: 층수로 어림한 높이가 깊이에 맞지 않으면 처마와 물매를 깊이로 정한다. */
  walls() { const { m } = this, wood = '#6b4630', span = middleSpan(this.a.ring), top = Math.max(2.6, this.H * .55, this.a.hall ? Math.min(6.4, span * .22 + 1.4) : 0); this.eave = top; if (this.a.hall) this.rise = Math.max(1.4, (span + 2.2) * .32); for (const [i, e] of this.edges.entries()) { m.slab(e, 0, e.L, FOOT, .35, 0, .5, this.foot, 'ft'); m.slab(e, 0, e.L, .35, top, 0, 0, this.wall, 'f'); const n = Math.max(1, Math.round(e.L / 2.6)), w = e.L / n; for (let k = 0; k <= n; k++) m.bar(e, k * w, (.35 + top) / 2, .03, [.24, top - .35, .24], wood, matt); m.leaf(e, rect(0, e.L, top - .3, top, .06), wood, matt); for (let k = 0; k < n; k++) if (w > 1.4 && (e === this.front || (k + i) % 2)) { m.leaf(e, rect(k * w + .3, (k + 1) * w - .3, .6, top - .45, .05), '#efe6cf', matt); if (m.fine) for (let u = k * w + .3; u < (k + 1) * w - .25; u += .26) m.leaf(e, rect(u - .02, u + .02, .6, top - .45, .07), wood, matt); } } }
  roof() {
    const { m } = this, e = this.front, tile = m.finish('roof-tile', '#4a4f52', .2, .4), us = [], ws = [], r8 = this.a.ring, around = r8.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - r8[i][0], p[1] - r8[i][1]), 0);
    // 육각·팔각 정자는 추녀가 가운데 한 점으로 모인다.
    if (r8.length > 6 && r8.length < 11 && 4 * Math.PI * this.a.area / around ** 2 > .84) {
      const [x, z] = this.mid, out = r8.map(([p, q]) => { const d = Math.hypot(p - x, q - z), k = (d + 1.1) / d; return [x + (p - x) * k, z + (q - z) * k]; }), peak = this.eave + Math.sqrt(this.a.area) * .32;
      for (let i = 1; i < out.length; i++) { const [a, b] = [out[i - 1], out[i]], hint = [(a[0] + b[0]) / 2 - x, 3, (a[1] + b[1]) / 2 - z]; m.poly([[a[0], this.eave, a[1]], [b[0], this.eave, b[1]], [x, peak, z]], tile, hint); m.poly([[a[0], this.eave, a[1]], [b[0], this.eave, b[1]], [x, this.eave, z]], m.finish('wood', '#7a5238', .2, .3), [0, -1, 0]); }
      return;
    }
    for (const [x, z] of this.a.ring) { us.push((x - e.ox) * e.tx + (z - e.oz) * e.tz); ws.push((x - e.ox) * e.nx + (z - e.oz) * e.nz); }
    const a = Math.min(...us) - 1.1, b = Math.max(...us) + 1.1, c = Math.min(...ws) - 1.1, d = Math.max(...ws) + 1.1, y = this.eave, h = this.rise ?? Math.max(1.3, Math.min(this.H - y + .4, Math.min(b - a, d - c) * .36)), wide = b - a >= d - c, inset = Math.min(b - a, d - c) * .34;
    const r = wide ? [[a + inset, y + h, (c + d) / 2], [b - inset, y + h, (c + d) / 2]] : [[(a + b) / 2, y + h, c + inset], [(a + b) / 2, y + h, d - inset]], p = [[a, y, c], [b, y, c], [b, y, d], [a, y, d]];
    const sides = wide ? [[p[3], p[2], r[1], r[0], [0, .8, 1]], [p[1], p[0], r[0], r[1], [0, .8, -1]], [p[0], p[3], r[0], r[0], [-1, .8, 0]], [p[2], p[1], r[1], r[1], [1, .8, 0]]] : [[p[3], p[2], r[1], r[1], [0, .8, 1]], [p[1], p[0], r[0], r[0], [0, .8, -1]], [p[0], p[3], r[1], r[0], [-1, .8, 0]], [p[2], p[1], r[0], r[1], [1, .8, 0]]];
    for (const [s, t, u, v, out] of sides) m.sheet(e, u === v ? [s, t, u] : [s, t, u, v], tile, out); m.sheet(e, p, m.finish('wood', '#7a5238', .2, .3), [0, -1, 0]);
    const ridge = r.map(([u, q, w]) => m.place(m.on(e, u, q + .12, w))); m.parts.bar(ridge[0], ridge[1], .2, '#5b6164', { sides: 6, ...matt });
  }
  rooftop() {} sign() { super.sign(this.front, this.eave - .75, .42, '#f1ead6', '#3a2a20'); }
}
/** 여러 층의 절: 아래층은 벽과 창이고 맨 위에 전각의 처마와 기와지붕을 얹는다. 만자나 현판은 사진으로 확인한 전용 모형에만 단다. */
class Temple extends Hanok {
  plain = false; body = { kind: 'stone', color: '#d3ccbd' }; base = { kind: 'stone-rough', color: '#a39c90' }; win = { bay: 3, width: 1.8, sill: .8, head: .6 }; canopy = [6, 2.6]; steps = 4; frame = '#5b4636';
  constructor(m, a) { const e = middleSpan(a.ring), rise = Math.min(e * .32, Math.max(2.4, (a.height ?? 9) * .3)); super(m, { ...a, height: (a.height ?? 9) - rise }); this.rise = rise; this.eave = this.H; }
  walls() { Landmark.prototype.walls.call(this); }
  crown(e) { this.m.slab(e, 0, e.L, this.H - .7, this.H, 0, 0, this.wall, 'f'); this.m.leaf(e, rect(0, e.L, this.H - .8, this.H - .25, .06), '#7a3a2c', matt); }
  sign() {}
}
/** 종교를 알 수 없거나 십자가 모형이 맞지 않는 종교 건물. 어떤 종교의 상징도 달지 않는다. */
class Faith extends Landmark { body = { kind: 'stone', color: '#cfc7b8' }; win = { bay: 2.8, width: 1.2, sill: .7, head: .5 }; canopy = [5, 2.4]; steps = 3; board = null; ink = '#4a4138'; }

class Exit extends Landmark {
  plain = true;
  base = { kind: 'stone', color: '#b6b2a8' }; board = '#1f4f93';
  /** 지하철 출입구: 낮은 화강석 벽, 유리 옆면, 앞이 트인 계단, 얇은 금속 지붕. */
  walls() { const { m } = this, h = this.H = Math.min(3.6, Math.max(2.9, this.H)); this.edges.forEach((e, i) => { const open = e === this.front && e.L < 9; m.slab(e, 0, e.L, FOOT, open ? 0 : 1, 0, .05, this.foot, 'ft'); if (open) { m.leaf(e, rect(.3, e.L - .3, 0, h - .5, -1.2), '#24292b', matt); return; } curtain(m, e, 0, e.L, 1, h - .4, 0, { bay: 1.4, row: 2.2, tones: ['#9cc0c8', '#8fb3bd', '#a8cad1'], frame: '#5b6266', seed: i }); }); for (const e of this.edges) m.slab(e, -.3, e.L + .3, h - .4, h, -.2, .35, m.finish('metal-cassette', '#5b6266', .1, .2), 'ftu'); }
  rooftop() {} sign() { const e = this.front; super.sign(e.L > 2.5 ? e : this.edges.reduce((b, x) => x.L > b.L ? x : b), this.H - .4, .34, '#ffffff', this.board, .36); }
  feature() { const { m } = this, e = this.front, p = [e.L + .5, 1.1]; m.parts.bar(m.place(m.on(e, p[0], 0, p[1])), m.place(m.on(e, p[0], 3.6, p[1])), .06, '#4a4f52', { sides: 6, ...metal }); m.bar(e, p[0], 3.3, p[1], [.8, .8, .14], '#1f4f93', glow); }
}

export const classes = { exit: Exit, round: Round, complex: Complex, school: School, university: University, kids: Kids, apartment: Apartment, office: Office, civic: Civic, police: Police, fire: FireHouse, hospital: Hospital, church: Church, culture: Culture, station: Station, parking: Parking, retail: Retail, shops: Shops, house: House, hall: Hall, hanok: Hanok, temple: Temple, faith: Faith };
export function landmark(lib, { args, building, ...place }) {
  if (!Object.hasOwn(classes, args?.type)) throw new Error('모르는 명소 종류: ' + args?.type);
  const ring = building.ring, area = Math.abs(ring.reduce((sum, [x, z], i) => { const [p, q] = ring[(i + 1) % ring.length]; return sum + x * q - p * z; }, 0)) / 2;
  return new classes[args.type](new Mason(lib, place), { height: 9, floors: 2, ...building, area, ...args }).make();
}
