// 정본: [민간 차량](../../../design/BATTLE-CANON.md#민간-차량)
// 궤도에 밟힌 차의 모양. 차종마다 밟은 방향이 다른 세 벌(세로·가로·비스듬히)을 로딩 때 만들어 돌려 쓴다.
// 성한 차의 모형을 잘게 나눈 뒤 궤도 자국만큼 누르고, 판을 우그러뜨리고, 유리를 깨고, 칠을 벗기고, 떨어진 문짝·바퀴·유리 조각을 둘레에 놓는다.
import * as T from 'three';

const dust = [.17, .152, .125], metal = [.24, .245, .25], scrape = [.045, .043, .042], frost = [.27, .32, .325];
/** 밟은 쪽: 궤도가 지나간 방향(차의 앞뒤가 x). */
export const ways = [[1, 0], [0, 1], [.72, .69]];
/** 탱크와 차의 방향으로 세 벌 가운데 하나를 고른다. `turned` 는 앞뒤가 z 인 버스다. */
export function wayOf(tankYaw, matrix, turned) {
  const k = turned ? 8 : 0, length = Math.hypot(matrix[k], matrix[k + 2]) || 1, along = Math.abs((Math.sin(tankYaw) * matrix[k] + Math.cos(tankYaw) * matrix[k + 2]) / length);
  return along > .86 ? 0 : along < .45 ? 1 : 2;
}

/** `geometry` 를 밟힌 모양으로. `edge` 는 나눌 변의 길이(m), `wheel` 은 떨어진 바퀴의 반지름이다. */
export function crumple(geometry, way, { edge = .34, wheel = .33, seed = 1, turned = false } = {}) {
  let state = seed * 7919 % 2147483646 + 1;
  const random = () => (state = state * 16807 % 2147483647) / 2147483647, spread = n => (random() - .5) * n;
  // 버스의 모형은 앞뒤가 z 다. 차처럼 x 로 돌려 셈하고 끝에 되돌린다.
  const from = geometry, cosine = Math.cos(Math.PI / 2);
  const names = ['position', 'color', ...from.attributes.paint ? ['paint'] : [], ...from.attributes.finish ? ['finish'] : []], size = names.reduce((sum, name) => sum + from.attributes[name].itemSize, 0);
  let lowX = Infinity, lowZ = Infinity, highX = -Infinity, highZ = -Infinity, high = -Infinity;
  // 원형을 복사하거나 회전하지 않고 삼각형의 꼭짓점을 읽을 때만 회전한다.
  const read = corner => {
    const i = from.index ? from.index.getX(corner) : corner;
    const point = names.flatMap(name => { const { array, itemSize } = from.attributes[name]; return Array.from(array.subarray(i * itemSize, (i + 1) * itemSize)); });
    if (turned) {
      const x = point[0], z = point[2];
      point[0] = Math.fround(cosine * x + z);
      point[2] = Math.fround(-x + cosine * z);
    }
    lowX = Math.min(lowX, point[0]); highX = Math.max(highX, point[0]); high = Math.max(high, point[1]);
    lowZ = Math.min(lowZ, point[2]); highZ = Math.max(highZ, point[2]);
    return point;
  };
  const tris = [], queue = [], count = from.index?.count ?? from.attributes.position.count;
  for (let i = 0; i < count; i += 3) queue.push([read(i), read(i + 1), read(i + 2)]);
  const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), middle = (a, b) => a.map((v, k) => (v + b[k]) / 2);
  while (queue.length) {
    const [a, b, c] = queue.pop(), l = [gap(a, b), gap(b, c), gap(c, a)], most = Math.max(...l);
    if (most < edge) { tris.push([a.slice(), b.slice(), c.slice()]); continue; }
    if (most === l[0]) { const m = middle(a, b); queue.push([a, m, c], [m, b, c]); } else if (most === l[1]) { const m = middle(b, c); queue.push([a, b, m], [a, m, c]); } else { const m = middle(c, a); queue.push([a, b, m], [m, b, c]); }
  }
  const half = (highZ - lowZ) / 2, reach = (highX - lowX) / 2, mx = (highX + lowX) / 2;
  const [ux, uz] = way, phase = random() * 9, offset = (random() < .5 ? -1 : 1) * (.18 + random() * .2) * Math.min(half, reach) * 2, noise = (x, z) => (Math.sin(x * 1.9 + phase) * Math.cos(z * 2.6 - phase) + Math.sin(x * 3.7 - z * 3.1 + phase * 2) * .5) / 1.5;
  // 같은 자리의 점은 같은 곳으로 옮겨 판이 벌어지지 않는다.
  const press = p => {
    const x = p[0] - mx, z = p[2], across = (-uz * x + ux * z - offset) / .72, track = Math.exp(-(across ** 4)), n = noise(x, z), along = ux * x + uz * z;
    const left = Math.max(.1, (.39 + .07 * n) * (1 - track) + (.16 + .03 * n) * track), up = p[1] / high;
    p[1] = p[1] * left + track * up * .03 * Math.sign(Math.sin(along * 17)) + up * .02 * noise(x * 2.6, z * 2.6);
    p[0] += up * .09 * noise(z * 1.5, x * 1.1) + Math.sign(x) * .05 * up; p[2] = z * (1.05 + .1 * (1 - up) + .05 * n) + up * .07 * noise(x * 1.3, z * 1.6);
    if (p[1] < .02) p[1] = .02;
    return [track, across, along];
  };
  const out = { position: [], normal: [], color: [], paint: [], finish: [] };
  const put = (points, tone, paint, finish) => {
    const [a, b, c] = points, n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])], l = Math.hypot(...n) || 1;
    for (const p of points) { out.position.push(p[0], p[1], p[2]); out.normal.push(n[0] / l, n[1] / l, n[2] / l); out.color.push(...tone); out.paint.push(paint); out.finish.push(...finish); }
  };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), hasPaint = Boolean(from.attributes.paint), finishAt = size - 3;
  for (const points of tris) {
    const mid = [0, 1, 2].map(k => (points[0][k] + points[1][k] + points[2][k]) / 3), tone = points[0].slice(3, 6), painted = hasPaint ? points[0][6] : 0, glassy = from.attributes.finish ? points[0][finishAt + 1] > .5 : !painted && tone[0] + tone[1] + tone[2] < .03 && tone[2] >= tone[0] * 1.15;
    let track = 0, across = 0, along = 0;
    for (const p of points) { const at = press(p); track = Math.max(track, at[0]); across += at[1] / 3; along += at[2] / 3; }
    if (glassy) {
      // 깨진 유리: 칸마다 흐려진 정도가 다르고, 군데군데 빠져 속이 보인다.
      if (random() < .07) continue;
      put(points, mix([.03, .036, .038], frost, .42 + .28 * noise(mid[0] * 3, mid[2] * 3) + random() * .3), 0, [.75, .05, 0]);
      continue;
    }
    // 긁힘은 궤도가 지나간 쪽으로 난 줄이고, 먼지는 넓은 얼룩이다.
    const line = Math.sin(across * 23 + phase) + spread(.5), worn = Math.max(0, Math.min(1, .44 + .36 * noise(mid[0] * 1.4, mid[2] * 1.7) + track * .3 + spread(.14) + (line > .8 ? .4 : 0))), under = line > .8 && track > .3 ? (Math.sin(along * 2.1 + phase) > .1 ? scrape : metal) : dust;
    // 칠한 면은 paint 가 칠의 몫이고, 나머지는 먼지·맨쇠·긁힘의 색이다.
    if (hasPaint && painted > .5) put(points, under, Math.max(.1, .95 - worn * .8), [.8, .1, 0]);
    else put(points, mix(tone, hasPaint ? dust : under, worn * .55), 0, [.85, .1, 0]);
  }
  const body = out.position.length / 3;
  const lay = (points, at, yaw, tone, paint, finish) => { const c = Math.cos(yaw), s = Math.sin(yaw); put(points.map(([x, y, z]) => [at[0] + x * c + z * s, at[1] + y, at[2] + z * c - x * s]), tone, paint, finish); };
  const around = (near, far) => { const a = random() * 6.283, d = near + random() * (far - near); return [mx + Math.cos(a) * (reach + d), Math.sin(a) * (half + d)]; };
  // 유리 조각: 차 둘레에 흩어진 작은 세모.
  for (let i = 0; i < 90; i++) { const [x, z] = around(-.15, .9), s = .035 + random() * .07, y = .025 + random() * .02; lay([[0, 0, 0], [s * .4, .01, s], [s, 0, s * .2]], [x, y, z], random() * 6.283, mix(frost, [.5, .58, .57], random()), 0, [.3, .1, 0]); }
  // 떨어져 휜 문짝 하나와 덮개 조각 둘.
  const sheet = (w, d, at, yaw, paint) => { const steps = 4, bend = .05 + random() * .12, grid = (i, j) => [(i / steps - .5) * w + spread(.03), .04 + bend * Math.sin(i / steps * 3.14) + random() * .05, (j / 2 - .5) * d]; const rows = Array.from({ length: steps + 1 }, (_, i) => [0, 1, 2].map(j => grid(i, j))); for (let i = 0; i < steps; i++) for (let j = 0; j < 2; j++) for (const tri of [[rows[i][j], rows[i][j + 1], rows[i + 1][j + 1]], [rows[i][j], rows[i + 1][j + 1], rows[i + 1][j]]]) lay(tri, at, yaw, random() < .3 ? scrape : dust, paint * (.45 + random() * .5), [.8, .1, 0]); };
  const side = random() < .5 ? -1 : 1;
  sheet(1.05, .82, [mx + spread(1.2), 0, side * (half + .5)], spread(.9), 1);
  for (let i = 0; i < 2; i++) { const [x, z] = around(.15, .6); sheet(.5 + random() * .4, .2 + random() * .2, [x, 0, z], random() * 6.283, i); }
  // 빠져 누운 바퀴.
  const tyre = [.02, .021, .022], rim = [.26, .28, .29], [wx, wz] = [mx + (random() < .5 ? -1 : 1) * reach * .62, -side * (half + wheel * .95)], sides = 12;
  for (let i = 0; i < sides; i++) { const a = i / sides * 6.2832, b = (i + 1) / sides * 6.2832, at = (q, k, y) => [Math.cos(q) * wheel * k, y, Math.sin(q) * wheel * k]; for (const [tri, tone] of [[[at(a, 1, .2), at(b, .62, .22), at(b, 1, .2)], tyre], [[at(a, 1, .2), at(a, .62, .22), at(b, .62, .22)], tyre], [[[0, .17, 0], at(b, .62, .22), at(a, .62, .22)], rim], [[at(a, 1, .02), at(a, 1, .2), at(b, 1, .2)], tyre], [[at(a, 1, .02), at(b, 1, .2), at(b, 1, .02)], tyre]]) lay(tri, [wx, 0, wz], 0, tone, 0, [.9, .05, 0]); }
  // 이웃한 판과 이어진 자리는 법선을 이어 우그러진 철판으로 보이게 하고, 크게 꺾인 자리만 모서리로 남긴다.
  const sums = new Map(), keyOf = i => out.position.slice(i * 3, i * 3 + 3).map(v => Math.round(v * 500)).join();
  for (let i = 0; i < body; i++) { const key = keyOf(i), sum = sums.get(key) ?? [0, 0, 0]; for (let k = 0; k < 3; k++) sum[k] += out.normal[i * 3 + k]; sums.set(key, sum); }
  for (let i = 0; i < body; i++) { const sum = sums.get(keyOf(i)), l = Math.hypot(...sum) || 1, flat = out.normal.slice(i * 3, i * 3 + 3), dot = (flat[0] * sum[0] + flat[1] * sum[1] + flat[2] * sum[2]) / l; if (dot > .55) { const n = flat.map((v, k) => v * .3 + sum[k] / l * .7), m = Math.hypot(...n); for (let k = 0; k < 3; k++) out.normal[i * 3 + k] = n[k] / m; } }
  const countVerts = out.position.length / 3, made = new T.BufferGeometry();
  made.setAttribute('position', new T.BufferAttribute(new Float32Array(out.position), 3));
  made.setAttribute('normal', new T.BufferAttribute(new Float32Array(out.normal), 3));
  if (turned) made.rotateY(-Math.PI / 2);
  const srcN = made.attributes.normal.array, packedN = new Int8Array(countVerts * 4);
  for (let i = 0; i < countVerts; i++) for (let c = 0; c < 3; c++) packedN[i * 4 + c] = Math.round(Math.max(-1, Math.min(1, srcN[i * 3 + c])) * 127);
  made.setAttribute('normal', new T.BufferAttribute(packedN, 4, true));
  const packedC = new Uint8Array(countVerts * 4);
  for (let i = 0; i < countVerts; i++) {
    for (let c = 0; c < 3; c++) packedC[i * 4 + c] = Math.round(Math.max(0, Math.min(1, out.color[i * 3 + c])) * 255);
    packedC[i * 4 + 3] = 255;
  }
  made.setAttribute('color', new T.BufferAttribute(packedC, 4, true));
  if (hasPaint) made.setAttribute('paint', new T.BufferAttribute(new Float32Array(out.paint), 1));
  if (from.attributes.finish) {
    const packedF = new Uint16Array(countVerts * 4);
    for (let i = 0; i < countVerts; i++) {
      for (let c = 0; c < 3; c++) packedF[i * 4 + c] = T.DataUtils.toHalfFloat(out.finish[i * 3 + c]);
      packedF[i * 4 + 3] = 0x3c00;
    }
    made.setAttribute('finish', new T.Float16BufferAttribute(packedF, 4));
  }
  made.userData = { pooled: true };
  made.computeBoundingSphere();
  return made;
}
