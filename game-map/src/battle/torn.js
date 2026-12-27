// 정본: [들이받기와 무너짐](../../../design/BATTLE-CANON.md#들이받기와-무너짐)
// 층이 갈라진 자리의 단면: 들쭉날쭉 깨진 벽과 콘크리트 두께, 휜 철근, 안쪽의 칸막이벽과 기둥. 건물 원점 기준의 삼각형으로 만든다.
// 값은 작업 자리(work.js)에 바로 적는다. 자리를 주지 않고 부르면 따로 잡은 배열을 돌려준다.
import { containsPoint } from '../mapped/polygon-coverage.js';
import { copied } from './cut.js';
import { battleWork } from './work.js';

const concrete = [.2, .187, .168], inner = [[.3, .275, .225], [.24, .265, .235], [.32, .305, .275], [.22, .2, .18]], rust = [.1, .058, .04], dark = [.09, .085, .08];

// 지금 적는 기록과 다음 꼭짓점 번호.
let work, out, next;
function begin(into) {
  work = into;
  out = work.open();
  out.position = work.buffers.position;
  out.normal = work.buffers.normal;
  out.uv = work.buffers.uv;
  out.color = work.buffers.color;
  next = out.first;
}
function finish() {
  const record = out;
  work.seal(record, next - record.first);
  work = out = undefined;
  return record;
}
// 네 모서리(0~3)와 철근 끝을 셈하는 자리(배정밀도). 모서리 하나는 x, y, z 다.
const points = new Float64Array(12 * 3), tone = new Float64Array(3);
function set(i, x, y, z) { points[i * 3] = x; points[i * 3 + 1] = y; points[i * 3 + 2] = z; }
function face(i, j, k, color) {
  work.need(next - out.first + 3);
  const a = i * 3, b = j * 3, c = k * 3;
  const ux = points[b] - points[a], uy = points[b + 1] - points[a + 1], uz = points[b + 2] - points[a + 2], vx = points[c] - points[a], vy = points[c + 1] - points[a + 1], vz = points[c + 2] - points[a + 2];
  const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
  const { position, normal, uv } = work.buffers, colors = work.buffers.color;
  for (let corner = 0; corner < 3; corner++, next++) {
    const p = corner === 0 ? a : corner === 1 ? b : c, to = next * 3;
    position[to] = points[p]; position[to + 1] = points[p + 1]; position[to + 2] = points[p + 2];
    normal[to] = x / l; normal[to + 1] = y / l; normal[to + 2] = z / l;
    uv[next * 2] = 0; uv[next * 2 + 1] = 0;
    colors[to] = color[0]; colors[to + 1] = color[1]; colors[to + 2] = color[2];
  }
}
/** 모서리 0~3 의 사각형. `back` 이 있으면 뒷면도 낸다. */
function quad(color, back = color) {
  face(0, 1, 2, color); face(0, 2, 3, color);
  if (back) { face(0, 2, 1, back); face(0, 3, 2, back); }
}
/** 두께가 있는 벽과 기둥의 한 면. 속을 향한 뒷면은 다른 면에 가려 내지 않는다. `flip` 이면 꼭짓점을 거꾸로 돈다. */
function skin(color, flip) {
  if (flip) { face(0, 2, 1, color); face(0, 3, 2, color); }
  else { face(0, 1, 2, color); face(0, 2, 3, color); }
}
function toned(color, share) { tone[0] = color[0] * share; tone[1] = color[1] * share; tone[2] = color[2] * share; return tone; }

// 벽 한 줄의 깨진 높이: 거리와 높이.
const spots = new Float64Array(2 * 4096), probe = [0, 0];
let random, level, way, keep, turned;
// 지금 벽의 시작점과 방향.
let fromX, fromZ, dx, dz, nx, nz;
function at(i, u, off, y) { set(i, fromX + dx * u - nx * off, level + y, fromZ + dz * u - nz * off); }
/** 높이가 들쭉날쭉한 벽 한 줄. 바깥면, 안쪽 면, 깨진 윗면을 낸다. */
function wall(ax, az, bx, bz, tall, thick, front, back, bars) {
  const span = Math.hypot(bx - ax, bz - az);
  if (span < .6) return;
  fromX = ax; fromZ = az; dx = (bx - ax) / span; dz = (bz - az) / span; nx = dz; nz = -dx;
  const steps = Math.max(2, Math.round(span / 1.25));
  if ((steps + 1) * 2 > spots.length) work.need(Infinity);
  // 몇 칸마다 크게 깨져 나가고, 그 사이는 잘게 이가 빠진다.
  let run = random() * 1.1;
  for (let i = 0; i <= steps; i++) {
    if (random() < .3) run = random() * random() * 1.5;
    const u = i === 0 || i === steps ? span * i / steps : span * (i + (random() - .5) * .7) / steps;
    spots[i * 2] = u;
    spots[i * 2 + 1] = way * Math.max(.08, tall * Math.min(1, run * .62 + random() * .34));
  }
  for (let i = 1; i <= steps; i++) {
    const u0 = spots[i * 2 - 2], h0 = spots[i * 2 - 1], u1 = spots[i * 2], h1 = spots[i * 2 + 1], mid = (u0 + u1) / 2;
    if (!keep(ax + dx * mid, az + dz * mid)) continue;
    const shade = .72 + random() * .4, near = .12, far = near + thick;
    at(0, u0, near, 0); at(1, u1, near, 0); at(2, u1, near, h1); at(3, u0, near, h0); skin(toned(front, shade), turned);
    at(0, u0, far, 0); at(1, u0, far, h0 * .9); at(2, u1, far, h1 * .9); at(3, u1, far, 0); skin(toned(back, shade), turned);
    at(0, u0, near, h0); at(1, u1, near, h1); at(2, u1, far, h1 * .9); at(3, u0, far, h0 * .9); skin(toned(concrete, .9 + random() * .5), turned);
    if (bars && random() < bars) {
      const u = mid, off = near + thick / 2, long = way * (.7 + random() * 1.3), lean = (random() - .5) * 1.1, over = (random() - .3) * .8, w = .035, h = (h0 + h1) / 2 * .8;
      // 모서리 4~6 은 밑동, 꺾인 자리, 끝이다.
      at(4, u, off, h); at(5, u + lean * .3, off - over * .3, h + long * .6); at(6, u + lean, off - over, h + long * .85);
      for (let s = 4; s < 6; s++) { bar(s, s + 1, dx * w, dz * w); bar(s, s + 1, nx * w, nz * w); }
    }
  }
}
/** 모서리 `p` 와 `q` 를 잇는 철근 한 면. 폭은 (wx, wz) 다. */
function bar(p, q, wx, wz) {
  const px = points[p * 3], py = points[p * 3 + 1], pz = points[p * 3 + 2], qx = points[q * 3], qy = points[q * 3 + 1], qz = points[q * 3 + 2];
  set(0, px - wx, py, pz - wz); set(1, px + wx, py, pz + wz); set(2, qx + wx, qy, qz + wz); set(3, qx - wx, qy, qz - wz);
  quad(rust);
}

// 기둥의 네 모서리와 윗면 높이, 그 안의 철근 자리.
const column = new Float64Array(8), tops = new Float64Array(4), corners = [-1, -1, 1, -1, 1, 1, -1, 1], rods = [-.2, -.2, .2, .2, -.2, .2];

/** `level` 높이에서 위(`way` 1)나 아래(-1)로 남은 깨진 벽. `inside` 가 참이면 칸막이벽과 기둥도 세운다. */
export function tornEdge({ ring, holes }, height, side, hue, noise, floor, kept = everywhere, inside = side > 0, into) {
  if (!into) return owned(shared => tornEdge({ ring, holes }, height, side, hue, noise, floor, kept, inside, shared));
  const reach = Math.min(2.3, floor * .72);
  level = height; way = side; random = noise; keep = kept;
  let area = 0;
  for (let i = 1; i < ring.length; i++) area += ring[i - 1][0] * ring[i][1] - ring[i][0] * ring[i - 1][1];
  // 윤곽이 반대로 도는 건물이 드물게 있다. 바깥면이 늘 밖을 보게 한다.
  turned = side > 0 === area > 0;
  begin(into);
  for (let l = -1; l < holes.length; l++) {
    const line = l < 0 ? ring : holes[l];
    for (let i = 1; i < line.length; i++) wall(line[i - 1][0], line[i - 1][1], line[i][0], line[i][1], reach, .26, hue, inner[2], .42);
  }
  if (inside) columns(ring, holes, reach);
  return finish();
}
function everywhere() { return true; }
/** 윤곽 안이고 남기는 쪽인지. */
function open(shape, x, z) { probe[0] = x; probe[1] = z; return containsPoint(shape, probe) && keep(x, z); }
const shape = { ring: undefined, holes: undefined };
function columns(ring, holes, reach) {
  shape.ring = ring; shape.holes = holes;
  let w = Infinity, e = -Infinity, n = Infinity, s = -Infinity;
  for (let i = 0; i < ring.length; i++) { const x = ring[i][0], z = ring[i][1]; if (x < w) w = x; if (x > e) e = x; if (z < n) n = z; if (z > s) s = z; }
  const bay = Math.max(5.4, Math.sqrt((e - w) * (s - n) / 90));
  for (let x = w + bay * .5; x < e; x += bay) for (let z = n + bay * .5; z < s; z += bay) {
    if (!open(shape, x, z)) continue;
    const tall = reach * (.35 + random() * .75), half = .28, share = .8 + random() * .4;
    for (let i = 0; i < 4; i++) { column[i * 2] = x + corners[i * 2] * half; column[i * 2 + 1] = z + corners[i * 2 + 1] * half; }
    for (let i = 0; i < 4; i++) tops[i] = level + tall * (.7 + random() * .4);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, px = column[i * 2], pz = column[i * 2 + 1], qx = column[j * 2], qz = column[j * 2 + 1];
      set(0, px, level - .8, pz); set(1, px, tops[i], pz); set(2, qx, tops[j], qz); set(3, qx, level - .8, qz);
      skin(toned(concrete, share), false);
    }
    set(0, column[0], tops[0], column[1]); set(1, column[6], tops[3], column[7]); set(2, column[4], tops[2], column[5]); set(3, column[2], tops[1], column[3]);
    quad(toned(concrete, 1.25), null);
    for (let i = 0; i < 6; i += 2) {
      const u = rods[i], v = rods[i + 1], a = (random() - .5) * .7, b = (random() - .5) * .7, long = .6 + random() * .9, foot = level + tall * .7;
      set(0, x + u - .035, foot, z + v); set(1, x + u + .035, foot, z + v); set(2, x + u + a + .035, foot + long, z + v + b); set(3, x + u + a - .035, foot + long, z + v + b);
      quad(rust);
    }
    for (let side = 0; side < 2; side++) {
      const tx = side ? x : x + bay, tz = side ? z + bay : z;
      if (random() < .5 && open(shape, tx, tz) && open(shape, (x + tx) / 2, (z + tz) / 2)) {
        const front = inner[Math.floor(random() * 4)], back = inner[Math.floor(random() * 4)];
        wall(x, z, tx, tz, reach * 1.05, .14, front, back, .12);
      }
    }
  }
}
/** 자리를 주지 않고 부른 곳: 공용 자리에서 만든 뒤 따로 옮긴다. */
function owned(make) {
  const shared = battleWork(), mark = shared.mark();
  try { return copied(make(shared)); }
  finally { shared.rewind(mark); }
}
/** 깨진 바닥판: 면마다 짙기가 다른 콘크리트. `into` 를 주면 그 자리의 바닥 기록에 색을 더한다. */
export function brokenFloor(floor, noise, into) {
  const color = into ? into.buffers.color : new Float32Array(floor.count * 3), base = into ? floor.first * 3 : 0;
  for (let i = 0; i < floor.count; i += 3) { const share = .5 + noise() * .55; for (let k = 0; k < 9; k++) color[base + i * 3 + k] = concrete[k % 3] * share; }
  if (!into) return { count: floor.count, position: floor.position, normal: floor.normal, uv: floor.uv, color };
  floor.color = color;
  return floor;
}
/** 윗덩이의 밑면: 아래를 보는 어두운 천장. */
export function underside(floor, into) {
  if (!into) return owned(shared => underside(floor, shared));
  const { count, position } = floor, base = floor.first ?? 0;
  begin(into);
  for (let i = 0; i < count; i += 3) {
    for (let k = 0; k < 3; k++) { const p = (base + i + (k === 0 ? 0 : k === 1 ? 2 : 1)) * 3; set(k, position[p], position[p + 1], position[p + 2]); }
    face(0, 1, 2, dark);
  }
  return finish();
}
