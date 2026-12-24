// 정본: [걷는 사람](../../../design/GRAPHICS-RENDERING-CANON.md#걷는-사람)
import { roadIsFootpath } from './road-roles.js';

const step = 2, scan = .5, body = .5, shortest = 14, claim = 1.5, side = .5;

/** 걸을 수 있는 면과 걸을 수 없는 면. 지면 그림(street-plan.js)이 차도로 칠하는 곳, 건물 안, 자전거길, 계단은 걸을 수 없다. */
export function walkShapes({ street, mobility, structures }) {
  const foot = street.roadSurfaces.filter(shape => shape.role === 'sidewalk');
  const closed = [...street.roadSurfaces.filter(shape => shape.role !== 'sidewalk'), ...street.crosswalks ?? [], ...mobility.bikePaths ?? [], ...structures?.buildings ?? []];
  for (const road of mobility.roads) {
    if (road.recorded) continue;
    (roadIsFootpath(road) && road.role !== 'cycleway' && road.role !== 'steps' ? foot : closed).push(road);
  }
  return { foot, closed };
}

const spare = [], tallest = 4096, starts = new Uint32Array(tallest + 1), filled = new Uint32Array(tallest);
let crossings = new Float64Array(16384);
/** 다각형 하나를 구멍까지 한 번에 칠한다. 칸의 가운데가 안에 들면 그 칸을 칠한다. 변마다 지나는 줄에만 만나는 자리를 적어, 구멍이 많은 큰 차도도 변의 길이만큼만 든다. */
function paint(cells, wide, tall, west, north, { ring, holes }, value) {
  let low = Infinity, high = -Infinity;
  for (const [, z] of ring) { low = Math.min(low, z); high = Math.max(high, z); }
  const first = Math.max(0, Math.ceil((low - north) / side - .5)), last = Math.min(tall - 1, Math.floor((high - north) / side - .5));
  if (last < first) return;
  const rows = last - first + 1;
  const edges = visit => {
    for (let h = -1; h < (holes?.length ?? 0); h++) {
      const line = h < 0 ? ring : holes[h];
      for (let i = 1, a = line[0]; i < line.length; i++) {
        const b = line[i], up = a[1] > b[1], top = up ? b[1] : a[1], low = up ? a[1] : b[1];
        const to = Math.min(last, Math.ceil((low - north) / side - .5) - 1);
        for (let row = Math.max(first, Math.ceil((top - north) / side - .5)); row <= to; row++) visit(row - first, a[0] + (b[0] - a[0]) * (north + (row + .5) * side - a[1]) / (b[1] - a[1]));
        a = b;
      }
    }
  };
  starts.fill(0, 0, rows + 1);
  edges(row => { starts[row + 1]++; });
  for (let row = 0; row < rows; row++) starts[row + 1] += starts[row];
  if (starts[rows] > crossings.length) crossings = new Float64Array(starts[rows] * 2);
  filled.fill(0, 0, rows);
  edges((row, x) => {
    const from = starts[row];
    let at = from + filled[row]++;
    for (; at > from && crossings[at - 1] > x; at--) crossings[at] = crossings[at - 1];
    crossings[at] = x;
  });
  for (let row = 0; row < rows; row++) for (let i = starts[row] + 1; i < starts[row + 1]; i += 2) {
    const from = Math.max(0, Math.ceil((crossings[i - 1] - west) / side - .5)), to = Math.min(wide - 1, Math.floor((crossings[i] - west) / side - .5));
    if (to >= from) cells.fill(value, (row + first) * wide + from, (row + first) * wide + to + 1);
  }
}

/** 선을 같은 간격으로 나눈 점과 그 오른쪽 방향. [x, z, rx, rz]가 이어진다. */
function resample(line) {
  const out = [];
  let left = 0;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], length = Math.hypot(bx - ax, bz - az);
    if (!length) continue;
    const dx = (bx - ax) / length, dz = (bz - az) / length;
    let at = left;
    for (; at <= length; at += step) out.push(ax + dx * at, az + dz * at, -dz, dx);
    left = at - length;
  }
  return out;
}

/** 서울처럼 중앙선 기록이 없는 조각의 걷는 선. 보행로는 그 중심선을, 차도는 양옆 보도의 가운데를 따른다.
 * 결과의 `line` 은 점의 목록이고 `room` 은 그 선에서 옆으로 벗어나도 되는 거리(m)다. */
export function* walkLines(data, blocked = () => false) {
  const [west, north, east, south] = data.manifest.bounds, wide = Math.ceil((east - west) / side), tall = Math.ceil((south - north) / side);
  const at = spare.findIndex(cells => cells.length === wide * tall), cells = at < 0 ? new Uint8Array(wide * tall) : spare.splice(at, 1)[0].fill(0);
  const { foot, closed } = walkShapes(data);
  let painted = 0;
  for (const [shapes, value] of [[foot, 1], [closed, 0]]) for (const shape of shapes) {
    paint(cells, wide, tall, west, north, shape, value);
    if (++painted % 50 === 0) yield;
  }
  const free = (x, z) => {
    const col = Math.floor((x - west) / side), row = Math.floor((z - north) / side);
    return col >= 0 && row >= 0 && col < wide && row < tall && cells[row * wide + col] === 1;
  };
  const claimed = new Map(), found = [];
  const cell = (x, z) => Math.floor(x / claim) * 65536 + Math.floor(z / claim);
  // 한 보도에 두 길의 선이 겹치지 않게 먼저 놓은 선의 둘레를 비운다.
  const taken = (x, z, own) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const by = claimed.get(cell(x + i * claim, z + j * claim));
      if (by !== undefined && by !== own) return true;
    }
    return false;
  };
  let own = 0;
  function keep(run) {
    if ((run.length - 1) * step < shortest) return;
    own++;
    let room = 1.2;
    for (const row of run) room = Math.min(room, row[2]);
    const line = [];
    const finish = () => {
      let length = 0;
      for (let i = 1; i < line.length; i++) length += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
      if (length >= shortest) {
        for (const [x, z] of line) claimed.set(cell(x, z), own);
        found.push({ line: line.slice(), room });
      }
      line.length = 0;
    };
    for (let i = 0; i < run.length; i++) {
      const [x, z] = run[i], last = line.at(-1);
      const open = !taken(x, z, own) && !blocked([x, z]);
      let good = open;
      if (good && last) {
        const dx = x - last[0], dz = z - last[1], length = Math.hypot(dx, dz);
        good = length > .3 && length < step * 2;
        // 점과 점 사이도 몸이 지나는 폭으로 다시 본다.
        for (let part = 0; good && part <= 4; part++) for (const out of [-room - body, 0, room + body]) {
          if (!free(last[0] + dx * part / 4 - dz / length * out, last[1] + dz * part / 4 + dx / length * out)) { good = false; break; }
        }
      }
      if (good) { line.push([x, z]); continue; }
      finish();
      if (open) line.push([x, z]);
    }
    finish();
  }
  function trace(points, hand, from, to) {
    let run = [], before;
    const end = () => { if (run.length) keep(run); run = []; before = undefined; };
    for (let at = 0; at < points.length; at += 4) {
      const x = points[at], z = points[at + 1], rx = points[at + 2] * hand, rz = points[at + 3] * hand;
      let start, shift, half;
      for (let d = from; d <= to + scan; d += scan) {
        const good = d <= to && free(x + rx * d, z + rz * d);
        if (good) { start ??= d; continue; }
        if (start === undefined) continue;
        if (d - scan - start >= 1) { half = (d - scan - start) / 2; shift = start + half; break; }
        start = undefined;
      }
      if (shift === undefined || before !== undefined && Math.abs(shift - before) > 1) end();
      if (shift === undefined) continue;
      before = shift;
      run.push([x + rx * shift, z + rz * shift, Math.max(.1, half - body)]);
    }
    end();
  }
  const roads = [...data.mobility.roads].sort((a, b) => roadIsFootpath(b) - roadIsFootpath(a));
  let done = 0;
  for (const road of roads) {
    if (road.role === 'steps' || road.role === 'cycleway') continue;
    const foot = roadIsFootpath(road);
    for (const line of road.centerlines ?? []) {
      const points = resample(line);
      if (points.length < 4 * shortest / step) continue;
      if (foot) trace(points, 1, -2, 2);
      else for (const hand of [-1, 1]) trace(points, hand, road.widthM / 2 - 1, road.widthM / 2 + 7);
    }
    if (++done % 6 === 0) yield;
  }
  spare.push(cells);
  return found;
}
