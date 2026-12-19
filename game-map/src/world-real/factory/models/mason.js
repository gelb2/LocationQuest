// 정본: [3D 에셋 생성·적층·조립](../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 명소 전용 모형의 조립 도구. 모형은 자기 좌표(x 정면을 보고 오른쪽, y 위, z 정면 바깥쪽, 미터)로 짓고 Mason이 조각 좌표로 옮겨 쌓는다.
// 돌·콘크리트·타일은 마감 배열의 벽(Soup), 유리·금속·청동은 부품 재질(Parts) 한 장으로 나간다: 모형 하나에 메시 두 장이다.
import * as THREE from 'three';
import { Parts } from '../../parts.js';
import { Soup } from '../soup.js';

/** 벽 한 면의 좌표계. 바깥에서 벽을 볼 때 u는 오른쪽, y는 위, w는 바깥쪽이다. (ox, oz)는 u = 0, w = 0인 자리, (nx, nz)는 바깥 방향. */
export const face = (ox, oz, nx, nz) => ({ ox, oz, nx, nz, tx: nz, tz: -nx });
export const front = face(0, 0, 0, 1);

const lerp = (a, b, t) => a + (b - a) * t;

export class Mason {
  /** at = 모형 원점의 조각 좌표 [x, y, z], turn = 위에서 볼 때 시계 반대 방향 회전(라디안). fine이 false면 멀리서 보는 모형이다. */
  constructor(lib, { at = [0, 0, 0], turn = 0, fine = true, wall = new Soup(lib.tileSize.map(v => [v.x, v.y])), parts = new Parts(), trees = [] } = {}) {
    Object.assign(this, { lib, at, fine, cos: Math.cos(turn), sin: Math.sin(turn), wall, parts });
    this.finishes = new Map();
    /** 지도의 나무 모형으로 그릴 나무(makeTrees의 줄과 같은 형식). 모형에는 넣지 않는다. */
    this.trees = trees;
  }

  /** 이 뒤에 짓는 부위를 모형 좌표에서 오른쪽으로 옮긴다(덩어리마다 잰 자리를 맞출 때). */
  slide = 0;

  /** 모형 좌표의 점을 조각 좌표로. */
  place([x, y, z]) { x += this.slide; return [this.at[0] + x * this.cos + z * this.sin, this.at[1] + y, this.at[2] - x * this.sin + z * this.cos]; }
  on(f, u, y, w) { return [f.ox + f.tx * u + f.nx * w, y, f.oz + f.tz * u + f.nz * w]; }

  /** 돌 마감 하나: 마감 이름, 색, 마모, 때. */
  finish(kind, color, wear = .3, dirt = .45) {
    const key = kind + color + wear + dirt;
    if (!this.finishes.has(key)) this.finishes.set(key, { layer: this.lib.layerOf[kind], tint: this.lib.tintFor(kind, color, .2, 4), wear, dirt });
    return this.finishes.get(key);
  }

  /** 볼록 다각형 한 장(모형 좌표). eaves를 주면 그 높이에서 빗물 자국이 흘러내린다. hint는 바깥 방향. */
  poly(points, finish, hint, { eaves, shade } = {}) {
    const { wall } = this, start = wall.slot.length, h = hint && [hint[0] * this.cos + hint[2] * this.sin, hint[1], -hint[0] * this.sin + hint[2] * this.cos];
    const tint = shade ? finish.tint.map(v => v * shade) : finish.tint;
    wall.poly(points.map(p => this.place(p)), { layer: finish.layer, tint, wear: finish.wear, dirt: finish.dirt, drop: 40, hint: h });
    if (eaves !== undefined) for (let i = start, p = wall.position.length - (wall.slot.length - start) / 4 * 3; i < wall.slot.length; i += 4, p += 3) wall.slot[i + 3] = Math.max(0, eaves + this.at[1] - wall.position[p + 1]);
  }

  /** 벽면 좌표 [u, y, w]의 다각형. out은 벽면 좌표의 바깥 방향이고 기본은 벽의 앞이다. */
  sheet(f, points, finish, out = [0, 0, 1], opts) {
    this.poly(points.map(([u, y, w]) => this.on(f, u, y, w)), finish, [f.tx * out[0] + f.nx * out[2], out[1], f.tz * out[0] + f.nz * out[2]], opts);
  }

  /** 아래 사각형과 위 사각형을 잇는 몸체. rect = [x0, x1, z0, z1]. sides는 그릴 면: f 앞, b 뒤, l 왼쪽, r 오른쪽, t 위, u 아래. */
  block(low, y0, high, y1, finish, sides = 'fblr', opts = {}) {
    const eaves = opts.eaves === null ? undefined : opts.eaves ?? y1;
    const [a0, a1, b0, b1] = low, [c0, c1, d0, d1] = high, o = { ...opts, eaves };
    if (sides.includes('f')) this.poly([[a0, y0, b1], [a1, y0, b1], [c1, y1, d1], [c0, y1, d1]], finish, [0, .1, 1], o);
    if (sides.includes('b')) this.poly([[a0, y0, b0], [a1, y0, b0], [c1, y1, d0], [c0, y1, d0]], finish, [0, .1, -1], o);
    if (sides.includes('l')) this.poly([[a0, y0, b0], [a0, y0, b1], [c0, y1, d1], [c0, y1, d0]], finish, [-1, .1, 0], o);
    if (sides.includes('r')) this.poly([[a1, y0, b0], [a1, y0, b1], [c1, y1, d1], [c1, y1, d0]], finish, [1, .1, 0], o);
    if (sides.includes('t') && c1 > c0 && d1 > d0) this.poly([[c0, y1, d0], [c1, y1, d0], [c1, y1, d1], [c0, y1, d1]], finish, [0, 1, 0], { shade: opts.shade });
    if (sides.includes('u')) this.poly([[a0, y0, b0], [a1, y0, b0], [a1, y0, b1], [a0, y0, b1]], finish, [0, -1, 0], { shade: opts.shade });
  }
  box(x0, x1, y0, y1, z0, z1, finish, sides = 'fblrt', opts) { this.block([x0, x1, z0, z1], y0, [x0, x1, z0, z1], y1, finish, sides, opts); }

  /** 벽면에 붙은 상자: u0~u1, y0~y1, w0~w1. 앞, 양옆, 위, 아래를 고른다(f l r t u). */
  slab(f, u0, u1, y0, y1, w0, w1, finish, sides = 'flr', opts = {}) {
    const o = { eaves: y1, ...opts };
    if (sides.includes('f')) this.sheet(f, [[u0, y0, w1], [u1, y0, w1], [u1, y1, w1], [u0, y1, w1]], finish, [0, 0, 1], o);
    if (sides.includes('l')) this.sheet(f, [[u0, y0, w0], [u0, y0, w1], [u0, y1, w1], [u0, y1, w0]], finish, [-1, 0, 0], o);
    if (sides.includes('r')) this.sheet(f, [[u1, y0, w0], [u1, y0, w1], [u1, y1, w1], [u1, y1, w0]], finish, [1, 0, 0], o);
    if (sides.includes('t')) this.sheet(f, [[u0, y1, w0], [u1, y1, w0], [u1, y1, w1], [u0, y1, w1]], finish, [0, 1, 0]);
    if (sides.includes('u')) this.sheet(f, [[u0, y0, w0], [u1, y0, w0], [u1, y0, w1], [u0, y0, w1]], finish, [0, -1, 0]);
  }

  /** 벽면 위의 다각형에 구멍을 뚫는다. depth를 주면 구멍 안쪽 벽을 만들고, rim이면 바깥 테두리의 두께도 만든다. */
  plate(f, outline, holes, w, finish, { depth = 0, rim = 0, eaves, back = false } = {}) {
    const loops = [outline, ...holes], flat = loops.flat(), v = loops.map(loop => loop.map(([u, y]) => new THREE.Vector2(u, y)));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v[0], v.slice(1))) {
      const t = [flat[a], flat[b], flat[c]];
      this.sheet(f, t.map(([u, y]) => [u, y, w]), finish, [0, 0, 1], { eaves });
      if (back) this.sheet(f, t.map(([u, y]) => [u, y, w - (depth || rim)]), finish, [0, 0, -1], { eaves });
    }
    if (depth) for (const loop of holes) this.edge(f, loop, w, w - depth, finish, true, true);
    if (rim) this.edge(f, outline, w, w - rim, finish, true, false);
  }

  /** [x, z] 다각형의 바닥이나 지붕. */
  floor(path, y, finish) {
    for (const t of THREE.ShapeUtils.triangulateShape(path.map(([x, z]) => new THREE.Vector2(x, z)), [])) this.poly(t.map(i => [path[i][0], y, path[i][1]]), finish, [0, 1, 0]);
  }

  /** 모형 좌표의 자리, 크기, 돌림을 Parts.add가 받는 행렬로. */
  matrix(at, scale = [1, 1, 1], spin = 0) {
    return new THREE.Matrix4().compose(new THREE.Vector3(...this.place(at)), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(this.sin, this.cos) + spin), new THREE.Vector3(...scale));
  }

  /** 나무 한 그루의 자리. variant 0은 소나무, 그 밖은 넓은잎나무다. */
  tree([x, y, z], height, variant = 1, tint = '#ffffff') {
    const [tx, ty, tz] = this.place([x, y, z]), seed = Math.abs(Math.round(x * 31 + z * 17));
    this.trees.push({ x: tx, y: ty, z: tz, height, spread: height * (variant ? .62 : .5), turn: seed % 628 / 100, variant, tint });
  }

  /** 길을 따라 w0에서 w1까지 이어진 띠(개구부의 안쪽 벽이나 판의 두께). inward면 길의 안쪽을 본다. */
  edge(f, path, w0, w1, finish, closed = true, inward = true, shade) {
    const cu = path.reduce((s, p) => s + p[0], 0) / path.length, cy = path.reduce((s, p) => s + p[1], 0) / path.length;
    for (let i = closed ? 0 : 1; i < path.length; i++) {
      const a = path[(i || path.length) - 1], b = path[i], k = inward ? 1 : -1;
      this.sheet(f, [[...a, w0], [...b, w0], [...b, w1], [...a, w1]], finish, [(cu - (a[0] + b[0]) / 2) * k, (cy - (a[1] + b[1]) / 2) * k, 0], { shade });
    }
  }

  /** 점의 수가 같은 두 길 사이의 띠. 문틀과 창틀의 쇠시리를 한 겹씩 만든다. */
  band(f, a, wa, b, wb, finish, opts) {
    for (let i = 1; i < a.length; i++) this.sheet(f, [[...a[i - 1], wa], [...a[i], wa], [...b[i], wb], [...b[i - 1], wb]], finish, [0, 0, 1], opts);
  }

  /** 네모뿔과 그 모서리의 돌기, 꼭대기 장식. 첨탑 하나다. 자리는 모형 좌표의 밑면 가운데. */
  spire([x, y, z], half, height, finish, { crockets = 3, finial = true, sides = 4, turn = Math.PI / 4 } = {}) {
    const ring = (r, h) => Array.from({ length: sides }, (_, i) => { const a = turn + i * 2 * Math.PI / sides; return [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r]; });
    const r0 = half / Math.cos(Math.PI / sides), low = ring(r0, 0), high = ring(r0 * .12, height);
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides, a = turn + (i + .5) * 2 * Math.PI / sides;
      this.poly([low[i], low[j], high[j], high[i]], finish, [Math.cos(a), .2, Math.sin(a)], { eaves: y + height });
    }
    if (!this.fine) return;
    const bud = (p, s) => { for (const [dx, dz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { this.poly([[p[0] + dx * s, p[1], p[2]], [p[0], p[1], p[2] + dz * s], [p[0], p[1] + s * 1.5, p[2]]], finish, [dx, .5, dz]); this.poly([[p[0] + dx * s, p[1], p[2]], [p[0], p[1], p[2] + dz * s], [p[0], p[1] - s * .8, p[2]]], finish, [dx, -.5, dz]); } };
    if (finial) { const s = Math.max(.12, half * .34); bud([x, y + height + s * .2, z], s); }
    for (let n = 1; n <= crockets; n++) for (let i = 0; i < sides; i++) {
      const t = n / (crockets + 1), a = turn + i * 2 * Math.PI / sides, r = r0 * lerp(1, .12, t), s = Math.max(.07, half * .2), c = Math.cos(a), k = Math.sin(a), h = y + height * t;
      const p = [x + c * (r + s), h + s, z + k * (r + s)], base = [[x + c * r - k * s * .6, h, z + k * r + c * s * .6], [x + c * r + k * s * .6, h, z + k * r - c * s * .6]], top = [x + c * r * .96, h + s * 1.3, z + k * r * .96];
      this.poly([base[0], p, top], finish, [-k, .2, c]); this.poly([base[1], p, top], finish, [k, .2, -c]); this.poly([base[0], base[1], p], finish, [c, -1, k]);
    }
  }

  /** 유리·금속·나무 한 장(벽면 좌표). */
  leaf(f, points, color, finish) {
    const p = points.map(([u, y, w]) => this.place(this.on(f, u, y, w))), tri = [];
    const n = [f.nx * this.cos + f.nz * this.sin, 0, -f.nx * this.sin + f.nz * this.cos];
    for (let i = 2; i < p.length; i++) {
      const [a, b, c] = [p[0], p[i - 1], p[i]], q = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], r = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const s = (q[1] * r[2] - q[2] * r[1]) * n[0] + (q[0] * r[1] - q[1] * r[0]) * n[2];
      if (Math.abs(s) > 1e-9) tri.push(...a, ...(s > 0 ? [...b, ...c] : [...c, ...b]));
    }
    if (tri.length) this.parts.flat(tri, color, finish);
  }

  /** 부품 상자를 벽면에 놓는다. */
  bar(f, u, y, w, size, color, finish = {}) {
    const p = this.place(this.on(f, u, y, w)), yaw = Math.atan2(f.nx * this.cos + f.nz * this.sin, -f.nx * this.sin + f.nz * this.cos);
    this.parts.box(size, p, color, { turn: [0, yaw, 0], soft: .01, ...finish });
  }

  build(name) {
    const wall = this.wall.geometry('wall'), parts = this.parts.index.length ? this.parts.build() : undefined;
    for (const geometry of [wall, parts]) if (geometry) geometry.name = name;
    return { wall, parts, trees: this.trees, triangles: this.wall.count + (parts?.index.count ?? 0) / 3 };
  }
}

/** 볼록 다각형 a를 볼록 다각형 b(반시계 방향)로 자른다. */
export function clip(a, b) {
  for (let i = 0; i < b.length && a.length; i++) {
    const [px, py] = b[i], [qx, qy] = b[(i + 1) % b.length], side = ([x, y]) => (qx - px) * (y - py) - (qy - py) * (x - px), out = [];
    for (let k = 0; k < a.length; k++) {
      const p = a[k], q = a[(k + 1) % a.length], s = side(p), t = side(q);
      if (s >= 0) out.push(p);
      if (s * t < 0) { const m = s / (s - t); out.push([lerp(p[0], q[0], m), lerp(p[1], q[1], m)]); }
    }
    a = out;
  }
  return a;
}
