// 정본: [건물에 가린 것은 보내지 않는다](../../../design/RENDERING-STRATEGY-CANON.md#건물에-가린-것은-보내지-않는다)
// 가리개로 쓸 건물을 고른다. 조각을 지을 때 건물마다 자리와 높이를 적어 두고, 장마다 화면을 크게 차지하는 것부터 골라 벽으로 바꾼다.
// 벽은 실제 건물의 속에 들어가게 잡는다. 볼록한 건물은 눈에서 본 왼쪽 끝과 오른쪽 끝을 잇는 면 하나를 쓴다. 그 면은 건물을 가로지르므로 거기 닿는 시선은 벽이나 지붕에 먼저 막힌다. 오목하거나 안마당이 있는 건물은 눈을 보는 긴 벽 둘을 쓴다.
import { coverRules } from '../shared/building-cover.js';
import { isPilotis } from './factory/pilotis.js';

const { houses: most, reach, shrink } = coverRules;
/** 건물 이만큼마다 쉬며 적는다. */
const step = 300;
/** 줄이고 나서 이보다 좁거나 낮은 벽은 한 칸도 덮지 못한다(m). */
const least = 1;

/** 뚫렸거나 이 자리에 그대로 서 있지 않는 건물은 가리개가 아니다: 1층이 빈 필로티, 따로 만든 모형이 대신하는 건물, 한옥. 유리벽은 이 지도에서 속이 비치지 않으므로 쓴다. */
const solid = (item, replaced) => !replaced.has(item.id) && !isPilotis(item) && item.roof !== 'hanok' && item.heightM > shrink + least && item.ring.length > 3;

/** 조각의 가리개 목록. `buildings` 의 차례는 전투의 건물 기록(`tile.houses`)과 같고, `replaced` 는 벽을 세우지 않는 건물, 마지막은 조각의 자리다. */
export function* coverHouseSteps(buildings, replaced, [ox, oz]) {
  const picked = [], points = [];
  for (let i = 0; i < buildings.length; i++) {
    if (i % step === step - 1) yield;
    const item = buildings[i];
    if (!solid(item, replaced)) continue;
    const from = points.length / 2, { ring } = item;
    let area = 0, west = Infinity, east = -Infinity, north = Infinity, south = -Infinity;
    for (let k = 0; k < ring.length - 1; k++) {
      const [x, z] = ring[k], [u, v] = ring[k + 1];
      area += x * v - u * z;
      if (x < west) west = x; if (x > east) east = x; if (z < north) north = z; if (z > south) south = z;
    }
    // 위에서 볼 때 도는 방향을 하나로 맞춘다.
    for (let k = 0; k < ring.length - 1; k++) { const [x, z] = ring[area > 0 ? k : ring.length - 2 - k]; points.push(x + ox, z + oz); }
    const count = points.length / 2 - from;
    // 가운데가 빈 건물을 가로지르는 면은 그 안마당에 선 것을 가린다.
    let round = !item.holes?.length;
    for (let k = 0; k < count && round; k++) {
      const a = (from + k) * 2, b = (from + (k + 1) % count) * 2, c = (from + (k + 2) % count) * 2;
      round = (points[b] - points[a]) * (points[c + 1] - points[b + 1]) - (points[b + 1] - points[a + 1]) * (points[c] - points[b]) >= -.02;
    }
    // 사진 측량의 높이는 용마루까지다. 경사 지붕은 벽이 그 14% 아래에서 끝난다(buildings.js 의 rise).
    const top = item.baseY + item.heightM * (item.vworldTop && item.roof !== 'flat' ? .86 : 1);
    picked.push({ at: i, id: item.id, from, count: round ? count : -count, x: (west + east) / 2 + ox, z: (north + south) / 2 + oz, r: Math.hypot(east - west, south - north) / 2, base: item.baseY, top });
  }
  const n = picked.length, list = { n, ids: picked.map(({ id }) => id), at: new Uint32Array(n), from: new Uint32Array(n), count: new Int16Array(n), points: Float64Array.from(points), place: new Float32Array(n * 5) };
  picked.forEach(({ at, from, count, x, z, r, base, top }, i) => { list.at[i] = at; list.from[i] = from; list.count[i] = count; list.place.set([x, z, r, base, top], i * 5); });
  return list;
}

/** 전투에서 온전히 서 있는 건물인가. 맞았거나 밀렸거나 기울거나 떨어져 나간 건물은 그 장부터 가리개가 아니다. */
const whole = house => house.state === 'intact' && house.hp >= house.maxHp && !house.group && !house.leanAngle && !house.targetLean && !house.shake && !house.pushed && !house.bare && !house.special && !house.over;

const stands = group => Boolean(group?.visible && group.parent);

/** 장마다 가리개를 고른다. 새 객체를 만들지 않는다. */
export function coverChooser() {
  const faces = new Float64Array(most * 12), score = new Float64Array(most), who = new Int32Array(most), home = new Array(most);
  let ex, ey, ez, size = 0, count = 0;

  /** 점수가 가장 낮은 것이 맨 앞에 오는 더미. */
  function sink(i) {
    for (;;) {
      let low = i;
      const l = i * 2 + 1, r = l + 1;
      if (l < size && score[l] < score[low]) low = l;
      if (r < size && score[r] < score[low]) low = r;
      if (low === i) return;
      swap(i, low); i = low;
    }
  }
  function swap(i, j) {
    const s = score[i], w = who[i], h = home[i];
    score[i] = score[j]; who[i] = who[j]; home[i] = home[j]; score[j] = s; who[j] = w; home[j] = h;
  }
  function take(points, list, i) {
    if (size < most) { let k = size++; score[k] = points; who[k] = i; home[k] = list; for (; k && score[k] < score[k - 1 >> 1]; k = k - 1 >> 1) swap(k, k - 1 >> 1); }
    else { score[0] = points; who[0] = i; home[0] = list; sink(0); }
  }
  /** 두 끝을 `shrink` 만큼 줄인 벽 하나. */
  function put(ax, az, bx, bz, low, high) {
    const dx = bx - ax, dz = bz - az, long = Math.sqrt(dx * dx + dz * dz);
    if (long < shrink * 2 + least || high - low < least) return;
    const u = dx / long * shrink, v = dz / long * shrink, at = count++ * 6;
    faces[at] = ax + u; faces[at + 1] = az + v; faces[at + 2] = bx - u; faces[at + 3] = bz - v; faces[at + 4] = low; faces[at + 5] = high;
  }
  function build(list, i) {
    const { points, place } = list, from = list.from[i], n = Math.abs(list.count[i]), low = place[i * 5 + 3], high = place[i * 5 + 4] - shrink;
    if (list.count[i] > 0) {
      // 눈에서 볼 때 왼쪽 끝과 오른쪽 끝.
      let l = from * 2, r = l;
      for (let k = from * 2 + 2, end = (from + n) * 2; k < end; k += 2) {
        const x = points[k] - ex, z = points[k + 1] - ez;
        if ((points[l] - ex) * z - (points[l + 1] - ez) * x < 0) l = k;
        if ((points[r] - ex) * z - (points[r + 1] - ez) * x > 0) r = k;
      }
      put(points[l], points[l + 1], points[r], points[r + 1], low, high);
      return;
    }
    let one = -1, two = -1, best = 0, next = 0;
    for (let k = 0; k < n; k++) {
      const a = (from + k) * 2, b = (from + (k + 1) % n) * 2, seen = -((points[a] - ex) * (points[b + 1] - ez) - (points[a + 1] - ez) * (points[b] - ex));
      if (seen <= next) continue;
      if (seen > best) { two = one; next = best; one = k; best = seen; } else { two = k; next = seen; }
    }
    if (one >= 0) side(points, from, n, one, low, high);
    if (two >= 0) side(points, from, n, two, low, high);
  }
  function side(points, from, n, k, low, high) { const a = (from + k) * 2, b = (from + (k + 1) % n) * 2; put(points[a], points[a + 1], points[b], points[b + 1], low, high); }

  return {
    faces,
    /** 고른 벽의 수를 돌려준다. `tiles` 는 지은 조각들이고 조각마다 `coverHouses`(위의 목록)와 전투의 건물 기록 `houses` 를 갖는다. 벽이 아직 화면에 서지 않은 조각(`housesGroup` 이 벽의 묶음)은 넘어간다. `drawn(x, z, r)` 는 거기 선 건물을 통째로 그리는지, `region` 은 옅어지는 자리(cover-split.js)다. */
    choose(camera, tiles, drawn, region) {
      size = count = 0;
      if (!camera.isPerspectiveCamera) return 0;
      camera.updateMatrixWorld();
      const e = camera.matrixWorld.elements, p = camera.projectionMatrix.elements, wide = 1 / p[0], tall = 1 / p[5], pad = Math.sqrt(1 + wide * wide), lift = Math.sqrt(1 + tall * tall);
      ex = e[12]; ey = e[13]; ez = e[14];
      for (const tile of tiles) {
        const list = tile.coverHouses;
        if (!list || !stands(tile.housesGroup) || !tile.group.visible) continue;
        const { place, n } = list, { houses } = tile;
        for (let i = 0, k = 0; i < n; i++, k += 5) {
          const x = place[k] - ex, z = place[k + 1] - ez, r = place[k + 2], flat = x * x + z * z;
          if (flat > reach * reach || flat < (r + 2) * (r + 2)) continue;
          const base = place[k + 3], top = place[k + 4], y = (base + top) / 2 - ey, ball = r + (top - base) / 2, ahead = -(x * e[8] + y * e[9] + z * e[10]), front = ahead > 0 ? ahead : 0;
          if (ahead < -ball || Math.abs(x * e[0] + y * e[1] + z * e[2]) > front * wide + ball * pad || Math.abs(x * e[4] + y * e[5] + z * e[6]) > front * tall + ball * lift) continue;
          const points = r * (top - base) / (flat + y * y);
          if (size === most && points <= score[0]) continue;
          if (!drawn(place[k], place[k + 1], r)) continue;
          if (houses) { const own = houses[list.at[i]]; if (own?.id === list.ids[i] && !whole(own)) continue; }
          if (region?.touches(place[k] - r, base, place[k + 1] - r, place[k] + r, top, place[k + 1] + r)) continue;
          take(points, list, i);
        }
      }
      for (let i = 0; i < size; i++) build(home[i], who[i]);
      for (let i = 0; i < size; i++) home[i] = undefined;
      return count;
    },
  };
}
