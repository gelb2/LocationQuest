// 정본: [건물에 가린 것은 보내지 않는다](../../../design/RENDERING-STRATEGY-CANON.md#건물에-가린-것은-보내지-않는다)
// 가리개로 쓸 건물을 고른다. 조각을 지을 때 건물마다 속에 들어가는 볼록한 덩어리로 나눠 적어 두고, 장마다 화면을 크게 차지하는 것부터 골라 벽과 지붕으로 바꾼다.
// 덩어리의 벽은 눈에서 본 왼쪽 끝과 오른쪽 끝을 잇는 면 하나다. 그 면은 건물의 속에 있으므로 거기 닿는 시선은 벽이나 지붕에 먼저 막힌다. 눈이 지붕보다 높으면 지붕 윗면도 그린다.
import { ShapeUtils, Vector2 } from 'three';
import { coverCorners, coverHouses, coverRules, coverSize } from '../shared/building-cover.js';
import { facadeSkirt } from '../mapped/facade-grid.js';
import { isPilotis } from './factory/pilotis.js';
import { coverRegionSize } from './cover-split.js';
import { stageEye } from './stage-pick.js';

const { shrink } = coverRules;
/** 건물 이만큼마다 쉬며 적는다. */
const step = 300;
/** 이보다 좁거나 낮은 벽(m)과 작은 덩어리(㎡)는 한 칸도 덮지 못한다. */
const least = 1, tiny = 6;
/** 이보다 좁은 벽만 좁은 벽으로 적어 둔다(m). 가리개를 찾는 거리에서도 이보다 넓은 벽은 빠지지 않는다. `mostSlits` 는 벽 하나를 가르는 좁은 벽 수의 상한이다. */
const slitWidth = 1.2, mostSlits = 24;

/** 뚫렸거나 이 자리에 그대로 서 있지 않는 건물은 가리개가 아니다: 1층이 빈 필로티, 따로 만든 모형이 대신하는 건물, 한옥. 유리벽은 이 지도에서 속이 비치지 않으므로 쓴다. */
const solid = (item, replaced) => !replaced.has(item.id) && !isPilotis(item) && item.roof !== 'hanok' && item.heightM > shrink + least && item.ring.length > 3;

const turn = (a, b, c) => (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
const areaOf = points => { let sum = 0; for (let k = 0; k < points.length; k++) { const a = points[k], b = points[(k + 1) % points.length]; sum += a.x * b.y - b.x * a.y; } return sum / 2; };
/** 자료의 이만한 굽음은 곧은 것으로 본다(㎡). */
const flat = -.02;

/** 외곽과 안마당을 한 방향으로 도는 점들로 바꾼다. 안마당은 거꾸로 돌아 바깥을 보는 쪽이 외곽과 같다. */
function linesOf(ring, holes = []) {
  const line = (points, side) => { const out = points.map(([x, z]) => new Vector2(x, z)); if (out.length > 1 && out[0].equals(out.at(-1))) out.pop(); return areaOf(out) * side < 0 ? out.reverse() : out; };
  return { outline: line(ring, 1), courts: holes.map(hole => line(hole, -1)) };
}

/** 바깥벽에서 `shrink` 만큼 안으로 들인 볼록한 덩어리들. 외곽이 볼록하면 하나이고, 꺾이거나 안마당이 있으면 삼각형으로 나눠 볼록한 동안 이어 붙인다. 덩어리끼리는 겹쳐도 된다. */
export function solidPieces(ring, holes = []) {
  const { outline, courts } = linesOf(ring, holes);
  if (outline.length < 3) return [];
  if (!courts.length && outline.every((a, k) => turn(a, outline[(k + 1) % outline.length], outline[(k + 2) % outline.length]) >= flat)) return inset(outline, () => true);
  const faces = ShapeUtils.triangulateShape(outline, courts), points = [outline, ...courts].flat(), n = points.length, across = new Map(), pieces = [];
  for (const face of faces) if (areaOf(face.map(k => points[k])) < 0) face.reverse();
  faces.forEach((face, i) => { for (let k = 0; k < 3; k++) across.set(face[k] * n + face[(k + 1) % 3], i); });
  const size = faces.map(face => areaOf(face.map(k => points[k]))), used = new Set(), whole = size.reduce((sum, each) => sum + each, 0);
  for (const seed of faces.map((_, i) => i).sort((a, b) => size[b] - size[a])) {
    if (used.has(seed)) continue;
    used.add(seed);
    const piece = [...faces[seed]];
    for (;;) {
      let best = 0, at, corner, face;
      for (let k = 0; k < piece.length; k++) {
        const a = piece[k], b = piece[(k + 1) % piece.length], next = across.get(b * n + a);
        if (next === undefined || size[next] <= best) continue;
        const c = faces[next].find(each => each !== a && each !== b);
        if (piece.includes(c) || turn(points[piece.at(k - 1)], points[a], points[c]) < flat || turn(points[c], points[b], points[piece[(k + 2) % piece.length]]) < flat) continue;
        best = size[next]; at = k; corner = c; face = next;
      }
      if (!best) break;
      piece.splice(at + 1, 0, corner);
      used.add(face);
    }
    pieces.push(...inset(piece.map(k => points[k]), (_, k) => !across.has(piece[(k + 1) % piece.length] * n + piece[k]), whole * .04));
  }
  return pieces;
}

/** 볼록한 도형의 바깥벽(`outer`)만 `shrink` 만큼 안으로 민다. */
function inset(points, outer, small = 0) {
  let kept = points;
  points.forEach((a, k) => {
    if (!outer(a, k) || kept.length < 3) return;
    const b = points[(k + 1) % points.length], dx = b.x - a.x, dy = b.y - a.y, long = Math.hypot(dx, dy);
    if (!long) return;
    const inside = p => ((p.y - a.y) * dx - (p.x - a.x) * dy) / long - shrink;
    kept = kept.flatMap((p, i) => {
      const q = kept[(i + 1) % kept.length], u = inside(p), v = inside(q), out = u >= 0 ? [p] : [];
      if (u >= 0 !== v >= 0) out.push(p.clone().lerp(q, u / (u - v)));
      return out;
    });
  });
  if (kept.length < 3 || areaOf(kept) < Math.max(tiny, small)) return [];
  // 꼭짓점이 많으면 빼도 가장 덜 줄어드는 것부터 뺀다. 남은 것을 이은 도형은 여전히 속에 있다.
  while (kept.length > coverCorners) {
    let least = Infinity, at = 0;
    kept.forEach((p, k) => { const lost = turn(kept.at(k - 1), p, kept[(k + 1) % kept.length]); if (lost < least) { least = lost; at = k; } });
    kept = kept.filter((_, k) => k !== at);
  }
  return [kept];
}

/** 덩어리마다 적는 값의 수(덩어리의 가운데 x, z 와 반지름, 아래와 위 높이, 그 건물 전체의 가운데 x, z 와 반지름)와, 좁은 벽마다 적는 값의 수(두 끝의 x, z 와 폭). */
const stride = 8, slitSize = 5;
function ballOf(points, ox, oz) {
  const xs = points.map(([x]) => x), zs = points.map(([, z]) => z), west = Math.min(...xs), east = Math.max(...xs), north = Math.min(...zs), south = Math.max(...zs);
  return [(west + east) / 2 + ox, (north + south) / 2 + oz, Math.hypot(east - west, south - north) / 2];
}

/** 조각의 가리개 목록. `buildings` 의 차례는 전투의 건물 기록(`tile.houses`)과 같고, `replaced` 는 벽을 세우지 않는 건물, 마지막은 조각의 자리다. */
export function* coverHouseSteps(buildings, replaced, [ox, oz]) {
  const picked = [], points = [], slits = [];
  for (let i = 0; i < buildings.length; i++) {
    if (i % step === step - 1) yield;
    const item = buildings[i];
    if (!solid(item, replaced)) continue;
    // 사진 측량의 높이는 용마루까지다. 경사 지붕은 벽이 그 14% 아래에서 끝난다(buildings.js 의 rise).
    const top = item.baseY + item.heightM * (item.vworldTop && item.roof !== 'flat' ? .86 : 1) - shrink;
    const all = ballOf(item.ring, ox, oz), slitFrom = slits.length / slitSize, { outline, courts } = linesOf(item.ring, item.holes);
    for (const line of [outline, ...courts]) line.forEach((a, k) => { const b = line[(k + 1) % line.length], wide = a.distanceTo(b); if (wide < slitWidth) slits.push(a.x + ox, a.y + oz, b.x + ox, b.y + oz, wide); });
    for (const piece of solidPieces(item.ring, item.holes)) {
      picked.push({ at: i, id: item.id, from: points.length / 2, count: piece.length, slitFrom, slitCount: slits.length / slitSize - slitFrom, place: [...ballOf(piece.map(({ x, y }) => [x, y]), ox, oz), item.baseY - facadeSkirt, top, ...all] });
      for (const { x, y } of piece) points.push(x + ox, y + oz);
    }
  }
  const n = picked.length, list = { n, ids: picked.map(({ id }) => id), at: new Uint32Array(n), from: new Uint32Array(n), count: new Uint8Array(n), slitFrom: new Uint32Array(n), slitCount: new Uint16Array(n), points: Float64Array.from(points), slits: Float64Array.from(slits), place: new Float32Array(n * stride) };
  picked.forEach(({ at, from, count, slitFrom, slitCount, place }, i) => { list.at[i] = at; list.from[i] = from; list.count[i] = count; list.slitFrom[i] = slitFrom; list.slitCount[i] = slitCount; list.place.set(place, i * stride); });
  return list;
}

/** 전투에서 온전히 서 있는 건물인가. 맞았거나 밀렸거나 기울거나 떨어져 나간 건물은 그 장부터 가리개가 아니다. */
const whole = house => house.state === 'intact' && house.hp >= house.maxHp && !house.group && !house.leanAngle && !house.targetLean && !house.shake && !house.pushed && !house.bare && !house.special && !house.over;

const stands = group => Boolean(group?.visible && group.parent);

/** 앞에서 고른 것을 다시 쓰려고 상태를 적어 두는 건물의 수. 실제 조각 네 곳에서 본 가장 많은 수는 443이다. 넘으면 다음 장에 다시 고른다. */
const askedMost = 2048;

/** 장마다 가리개를 고른다. 몇 채까지 어디서 고르는지는 그 장에 묶인 모드의 조건표(`stageEye().rules.reach.cover`)에서 읽는다. 새 객체를 만들지 않는다. */
export function coverChooser() {
  const room = coverHouses, faces = new Float64Array(coverSize), score = new Float64Array(room), who = new Int32Array(room), home = new Array(room), gap = new Float64Array(mostSlits * 2), thin = new Float64Array(1), fresh = new Float64Array(1);
  let ex, ey, ez, size = 0, most = 0, end = 0;
  // 앞에서 고를 때의 것. 카메라의 두 행렬(32), 덩어리 수의 상한, 좁은 벽의 기준, 그리는 끝과 원(6).
  const key = new Float64Array(40), regionKept = new Float64Array(coverRegionSize);
  const standing = [], lists = [], homes = [], asked = new Array(askedMost), said = new Uint8Array(askedMost);
  let stood = 0, consulted = 0, noted = 0, held = 0, same = false, keep = false, ready = false, keptCover, keptDrawn, keptRegion = false;

  // 아래 셋은 `choose` 밖에 둔다. `choose` 가 커지면 더미의 함수를 안에 풀어 넣지 못해 고르는 값이 20% 는다.
  /** 벽이 화면에 선 조각을 `standing` 에 차례로 적고 앞 장과 다르면 `same` 을 내린다. */
  function gather(tiles) {
    let count = 0;
    for (const tile of tiles) {
      const list = tile.coverHouses;
      if (!list || !stands(tile.housesGroup) || !tile.group.visible) continue;
      if (standing[count] !== tile || lists[count] !== list || homes[count] !== tile.houses) { same = false; standing[count] = tile; lists[count] = list; homes[count] = tile.houses; }
      count++;
    }
    // 줄어든 자리는 조각을 붙들지 않게 비운다.
    for (let i = count; i < stood; i++) { same = false; standing[i] = lists[i] = homes[i] = undefined; }
    return stood = count;
  }
  /** 건물이 온전한지 보고, `keep` 인 장에는 답을 적는다. */
  function ask(own) {
    const fine = whole(own);
    if (keep) { if (consulted < askedMost) { asked[consulted] = own; said[consulted] = fine ? 1 : 0; } consulted++; }
    return fine;
  }
  /** 이번에 적지 않은 자리의 건물을 놓고, 다음 장에 다시 쓸 수 있는지 적는다. 적지 않고 고른 장(`edge` 없음, 움직인 장)은 `faces` 를 덮어썼으므로 앞의 것을 쓰지 않는다. */
  function seal() {
    for (let i = consulted; i < noted; i++) asked[i] = undefined;
    noted = Math.min(consulted, askedMost);
    ready = keep && consulted <= askedMost;
    held = end;
  }
  /** 적어 둔 것과 이번 장이 같은지 보고 이번 장의 것을 모두 적는다. 소수를 인자로 넘기지 않는다. */
  function unchanged(e, p, edge, cover, drawn, region) {
    let same = keptCover === cover && keptDrawn === drawn && keptRegion === Boolean(region);
    keptCover = cover; keptDrawn = drawn; keptRegion = Boolean(region);
    for (let i = 0; i < 16; i++) {
      if (key[i] !== e[i]) { same = false; key[i] = e[i]; }
      if (key[i + 16] !== p[i]) { same = false; key[i + 16] = p[i]; }
    }
    if (key[32] !== most) { same = false; key[32] = most; }
    if (key[33] !== thin[0]) { same = false; key[33] = thin[0]; }
    for (let i = 0; i < 6; i++) if (key[34 + i] !== edge[i]) { same = false; key[34 + i] = edge[i]; }
    if (region && !region.matches(regionKept)) same = false;
    return same;
  }
  /** 앞에서 상태를 본 건물이 모두 같은 답을 하는지. */
  function sameHouses() {
    for (let i = 0; i < consulted; i++) if (Number(whole(asked[i])) !== said[i]) return false;
    return true;
  }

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
  /** `fresh` 의 점수로 덩어리 하나를 더미에 넣는다. 소수를 인자로 넘기면 객체가 생긴다. */
  function take(list, i) {
    if (size < most) { let k = size++; score[k] = fresh[0]; who[k] = i; home[k] = list; for (; k && score[k] < score[k - 1 >> 1]; k = k - 1 >> 1) swap(k, k - 1 >> 1); }
    else { score[0] = fresh[0]; who[0] = i; home[0] = list; sink(0); }
  }
  /** 덩어리 하나의 벽과 지붕을 `faces` 에 이어 적는다(shared/building-cover.js 의 `put` 이 읽는 차례). */
  function build(list, i) {
    const { points, place, slits } = list, k = i * stride, from = list.from[i] * 2, n = list.count[i], stop = from + n * 2, low = place[k + 3], top = place[k + 4];
    if (end + (mostSlits + 1) * 7 + 2 + n * 2 > faces.length) return;
    // 눈에서 볼 때 왼쪽 끝과 오른쪽 끝.
    let l = from, r = from;
    for (let j = from + 2; j < stop; j += 2) {
      const x = points[j] - ex, z = points[j + 1] - ez;
      if ((points[l] - ex) * z - (points[l + 1] - ez) * x < 0) l = j;
      if ((points[r] - ex) * z - (points[r + 1] - ez) * x > 0) r = j;
    }
    // 휴대폰은 멀어서 좁아진 벽을 보내지 않는다(part-spans.js `narrowest`). 그 자리는 한 화소쯤 뚫려 건물 너머가 비치므로 그 사이를 비우고 벽을 나눈다.
    const lx = points[l] - ex, lz = points[l + 1] - ez, rx = points[r] - ex, rz = points[r + 1] - ez, high = Math.max(ey - low, top - ey);
    let gaps = 0;
    for (let j = list.slitFrom[i] * slitSize, last = j + list.slitCount[i] * slitSize; j < last && thin[0]; j += slitSize) {
      const ax = slits[j] - ex, az = slits[j + 1] - ez, bx = slits[j + 2] - ex, bz = slits[j + 3] - ez, wide = slits[j + 4];
      if (ax * bz - az * bx >= 0 || wide * wide > thin[0] * (Math.max(ax * ax + az * az, bx * bx + bz * bz) + high * high)) continue;
      const la = lx * az - lz * ax, ra = ax * rz - az * rx, lb = lx * bz - lz * bx, rb = bx * rz - bz * rx;
      const a = la <= 0 ? 0 : ra <= 0 ? 1 : la / (la + ra), b = lb <= 0 ? 0 : rb <= 0 ? 1 : lb / (lb + rb), start = Math.min(a, b), close = Math.max(a, b);
      if (start === close) continue;
      if (gaps === mostSlits) { gaps = -1; break; }
      let at = gaps++;
      for (; at && gap[at * 2 - 2] > start; at--) { gap[at * 2] = gap[at * 2 - 2]; gap[at * 2 + 1] = gap[at * 2 - 1]; }
      gap[at * 2] = start; gap[at * 2 + 1] = close;
    }
    const dx = rx - lx, dz = rz - lz, long = Math.sqrt(dx * dx + dz * dz);
    for (let g = 0, start = 0; g <= gaps; g++) {
      const close = g < gaps ? gap[g * 2] : 1;
      if ((close - start) * long >= least) {
        faces[end] = 0; faces[end + 1] = points[l] + dx * start; faces[end + 2] = points[l + 1] + dz * start; faces[end + 3] = points[l] + dx * close; faces[end + 4] = points[l + 1] + dz * close; faces[end + 5] = low; faces[end + 6] = top;
        end += 7;
      }
      if (g < gaps && gap[g * 2 + 1] > start) start = gap[g * 2 + 1];
    }
    if (ey <= top) return;
    faces[end] = n; faces[end + 1] = top; end += 2;
    for (let j = from; j < stop; j++) faces[end++] = points[j];
  }

  return {
    faces,
    /** 적어 둔 조각과 건물을 놓는다. 지도를 떠날 때 부른다. */
    forget() {
      standing.length = lists.length = homes.length = 0;
      asked.fill(undefined);
      stood = consulted = noted = 0; ready = false; keptCover = keptDrawn = undefined;
    },
    /** 고른 가리개를 `faces` 에 적고 그 값의 수를 돌려준다. `tiles` 는 지은 조각들이고 조각마다 `coverHouses`(위의 목록)와 전투의 건물 기록 `houses` 를 갖는다. 벽이 아직 화면에 서지 않은 조각(`housesGroup` 이 벽의 묶음)은 넘어간다.
     * `drawn(list, at)` 은 `list` 의 `at` 부터 가운데 x, z 와 반지름이 적힌 덩어리를 통째로 그리는지(draw-reach.js 의 holds), `region` 은 옅어지는 자리(cover-split.js), `target` 은 카메라가 보는 곳이다.
     * `narrow` 는 화면에서 이보다 좁은 벽을 보내지 않는 화소(0이면 모두 보낸다)이고 `height` 는 그 화면의 높이(화소)다.
     * `edge` 는 `drawn` 이 읽는 값 전부다(stand-ring.js 의 drawEdge). 주면 앞 장과 모두 같을 때 `faces` 를 그대로 두고 다시 고르지 않는다. */
    choose(camera, tiles, drawn, region, target, narrow = 0, height = 1, edge) {
      size = end = 0;
      if (!camera.isPerspectiveCamera) return 0;
      const cover = stageEye().rules.reach.cover, { houses: near, farHouses: far, farFrom, reach, steep } = cover;
      camera.updateMatrixWorld();
      const e = camera.matrixWorld.elements, p = camera.projectionMatrix.elements, wide = 1 / p[0], tall = 1 / p[5], pad = Math.sqrt(1 + wide * wide), lift = Math.sqrt(1 + tall * tall);
      // 깊이 내려다보면 건물이 뒤의 땅을 거의 가리지 않는다. 고르고 그리기 전에 카메라의 방향만 보고 끝낸다.
      if (e[9] > Math.sin(steep * Math.PI / 180)) return 0;
      ex = e[12]; ey = e[13]; ez = e[14];
      // 1m 앞에서 좁은 화소만큼의 폭. 세로로 짧은 벽은 폭이 조금 더 좁게 셈되므로 15% 넓게 본다.
      thin[0] = (narrow * 2 / (height * p[5]) * 1.15) ** 2;
      most = target && (target.x - ex) ** 2 + (target.y - ey) ** 2 + (target.z - ez) ** 2 >= farFrom * farFrom ? far : near;
      same = Boolean(edge) && unchanged(e, p, edge, cover, drawn, region);
      const count = gather(tiles);
      if (same && ready && sameHouses()) return held;
      // 건물의 상태는 카메라가 앞 장과 같을 때만 적는다. 움직이는 장에는 적는 비용이 없고, 멈춘 둘째 장부터 다시 쓴다.
      keep = same; consulted = 0;
      for (let t = 0; t < count; t++) {
        const list = lists[t], { place, n } = list, houses = homes[t];
        for (let i = 0, k = 0; i < n; i++, k += stride) {
          const x = place[k] - ex, z = place[k + 1] - ez, r = place[k + 2], ground = x * x + z * z;
          if (ground > reach * reach || ground < (r + 2) * (r + 2)) continue;
          const base = place[k + 3], top = place[k + 4], y = (base + top) / 2 - ey, ball = r + (top - base) / 2, ahead = -(x * e[8] + y * e[9] + z * e[10]), front = ahead > 0 ? ahead : 0;
          if (ahead < -ball || Math.abs(x * e[0] + y * e[1] + z * e[2]) > front * wide + ball * pad || Math.abs(x * e[4] + y * e[5] + z * e[6]) > front * tall + ball * lift) continue;
          // 화면에서 차지하는 넓이: 벽은 폭과 높이, 지붕은 내려다보는 만큼이다.
          const away = ground + y * y, points = r * ((top - base) * Math.sqrt(ground) + (ey > top ? r * (ey - top) : 0)) / (away * Math.sqrt(away));
          if (size === most && points <= score[0]) continue;
          if (!drawn(place, k)) continue;
          if (houses) { const own = houses[list.at[i]]; if (own?.id === list.ids[i] && !ask(own)) continue; }
          // 한 덩어리만 옅어져도 그 건물의 덩어리를 모두 뺀다.
          const cx = place[k + 5], cz = place[k + 6], all = place[k + 7];
          if (region?.touches(cx - all, base, cz - all, cx + all, top + shrink, cz + all)) continue;
          fresh[0] = points;
          take(list, i);
        }
      }
      for (let i = 0; i < size; i++) build(home[i], who[i]);
      for (let i = 0; i < size; i++) home[i] = undefined;
      seal();
      return end;
    },
  };
}
