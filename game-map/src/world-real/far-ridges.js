// 정본: [먼 땅](../../../design/TERRAIN-DATA-CANON.md#먼-땅) · [안개와 그리는 끝](../../../design/RENDERING-STRATEGY-CANON.md#안개와-그리는-끝)
// 그리는 끝 너머로 보이는 능선. 4km까지는 높이를 읽는 고리, 그 너머는 작업 스레드가 구한 윤곽을 세운 임포스터다. 값은 조건표(shared/draw-rules.js)의 ridge 줄에서 읽는다.
import { stopWorker, trackWorker } from '../worker-count.js';
import * as THREE from 'three';
import { drawRules, pictures } from '../shared/draw-rules.js';
import { squeezeFrom } from './far-shaders.js';
import { looks, picturePaint, ringPaint } from './far-ridge-shader.js';
import { ridgeGround, ridgeProfile } from './far-ridge-profile.js';
import { steps } from './span-ranks.js';

const { rows, columns, sectors, width, height: layers, redo, blend } = pictures.ridge;
/** 고리의 끝, 임포스터가 이어받는 자리, 산줄기의 끝(m). 전투와 일반모드가 같다. */
const { lod: { m: [ends] }, impostor: { m: open }, end: { m: far } } = drawRules().ridge;
/** 임포스터의 앞 겹은 고리의 끝보다 이만큼 안에서 시작한다(m). 자료를 다시 구하기 전에 눈이 옮겨 가도 고리와 사이가 뜨지 않는다. */
const overlap = 300;
/** 거리의 겹 둘이 만나는 자리(m)와 두 끝. 눈이 옮겨 갈 때 많이 어긋나는 가까운 봉우리의 겹을 좁게 둔다. 9.5km에서 가르면 100m를 옮긴 윤곽이 최대 5화소, 여기서 가르면 3화소 어긋난다. */
export const bounds = [open - overlap, 6500, far];
/** 카메라에서 가장 먼 산줄기까지, 시선 위에서 당겨 그린 뒤의 거리(m). */
export const ridgeReach = squeezeFrom + 3000 * (1 - Math.exp(-(far - squeezeFrom) / 6000));
/** 방위 칸 하나를 화면과 견줄 때 나누는 수. */
const parts = 8;
/** 능선은 불투명한 것 뒤, 하늘(.5) 앞에 그린다. */
const order = .4;

/** 방위 칸마다 색인을 이어 놓은 구간 목록(part-spans.js). */
const sectorSpans = size => ({ count: sectors, start: Uint32Array.from({ length: sectors }, (_, i) => i * size), sizes: Uint32Array.from({ length: sectors * steps }, (_, i) => i % steps ? 0 : size), boxes: new Float32Array(sectors * 6), whole: true, beyond: true, kind: 'ridge' });
/** 방위 칸 `i` 의 상자를 놓는다. 부채꼴을 눈에서 본 방향 그대로 `from` m 앞으로 당긴 호를 감싸는 네모다. 화면과 가리개는 눈에서 본 방향으로 견주므로 답이 같고, 부채꼴을 통째로 감쌀 때처럼 옆 칸의 방향까지 넓어지지 않는다.
 * 칸이 22.5°라 축과 나란한 쪽은 언제나 칸의 끝에 온다. `shifts` 는 호가 메시의 가운데에서 옮겨 갈 수 있는 자리(x, z)의 이음이다. */
function arc(boxes, i, from, shifts) {
  const box = i * 6;
  boxes[box] = boxes[box + 2] = Infinity; boxes[box + 3] = boxes[box + 5] = -Infinity;
  for (let k = 0; k < 2; k++) for (let n = 0; n < shifts.length; n += 2) {
    const angle = (i + k) / sectors * Math.PI * 2, x = Math.cos(angle) * from + shifts[n], z = Math.sin(angle) * from + shifts[n + 1];
    boxes[box] = Math.min(boxes[box], x); boxes[box + 3] = Math.max(boxes[box + 3], x);
    boxes[box + 2] = Math.min(boxes[box + 2], z); boxes[box + 5] = Math.max(boxes[box + 5], z);
  }
}
/** 이 카메라의 화면에 걸치지 않는 방위 칸을 재운다(part-spans.js 가 그리기 앞에 부른다). 상자의 모서리는 호보다 가깝거나 멀어 위아래로 기운 화면에서 옆 칸까지 걸친다. 여기서는 칸을 `parts` 로 나눈 호마다 감싸는 세 점(두 끝과, 두 끝의 접선이 만나는 곳)을 낮은 곳과 높은 곳에 놓고 견준다. 나눈 호가 저마다 화면의 어느 한쪽 밖이면 칸 전체가 밖이다. `layers` 는 따로 견주는 줄의 무리다. `shifts` 는 그 줄의 호가 옮겨 갈 수 있는 자리의 이음, `heights` 는 나눈 호마다 적은 두 높이이고, 높이가 없으면 상자의 것을 쓴다. */
function rest(mesh, reachOf, layers, clear) {
  const { spans } = mesh.geometry.userData, asleep = spans.asleep = new Uint8Array(sectors), sides = new Float64Array(20), seen = new THREE.Matrix4(), turn = Math.PI * 2 / (sectors * parts), bulge = 1 / Math.cos(turn / 2);
  spans.pick = camera => {
    if (!camera) return;
    const { elements: m } = seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), { elements: place } = mesh.matrixWorld, from = reachOf();
    // 왼쪽, 오른쪽, 아래, 위, 눈의 뒤.
    for (let p = 0; p < 5; p++) for (let k = 0; k < 4; k++) sides[p * 4 + k] = m[k * 4 + 3] + (p < 4 ? (p % 2 ? -1 : 1) * m[k * 4 + (p >> 1)] : 0);
    for (let i = 0; i < sectors; i++) {
      let out = true;
      for (const { shifts, heights } of layers) for (let part = i * parts; part < (i + 1) * parts && out; part++) {
        const low = (heights ? heights[part * 2] : spans.boxes[i * 6 + 1]) + place[13], high = (heights ? heights[part * 2 + 1] : spans.boxes[i * 6 + 4]) + place[13];
        out = false;
        for (let p = 0; p < 20 && !out; p += 4) {
          const a = sides[p], b = sides[p + 2], lift = Math.max(sides[p + 1] * low, sides[p + 1] * high) + sides[p + 3];
          out = true;
          for (let k = 0; k < 3 && out; k++) {
            const angle = (part + k / 2) * turn, away = k === 1 ? from * bulge : from, x = Math.cos(angle) * away + place[12], z = Math.sin(angle) * away + place[14];
            for (let n = 0; n < shifts.length && out; n += 2) out = a * (x + shifts[n]) + b * (z + shifts[n + 1]) + lift < 0;
          }
        }
      }
      asleep[i] = out || clear?.(i, sides) ? 1 : 0;
    }
  };
}
function geometryOf(position, index, radius, spans) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 440, 0), radius);
  geometry.userData.spans = spans;
  return geometry;
}

/** 고리의 도형. 꼭짓점은 방위(x, z)와 줄의 번호(y, 0~1)만 갖고 자리는 셰이더가 정한다. */
export function ringGeometry() {
  const position = new Float32Array((rows + 1) * columns * 3), index = new Uint16Array(rows * columns * 6), across = columns / sectors;
  let at = 0, used = 0;
  for (let row = 0; row <= rows; row++) for (let column = 0; column < columns; column++) {
    const angle = column / columns * Math.PI * 2;
    position[at++] = Math.cos(angle); position[at++] = row / rows; position[at++] = Math.sin(angle);
  }
  for (let sector = 0; sector < sectors; sector++) for (let row = 0; row < rows; row++) for (let column = sector * across; column < (sector + 1) * across; column++) {
    const a = row * columns + column, b = row * columns + (column + 1) % columns, c = a + columns, d = b + columns;
    for (const corner of [a, b, c, b, d, c]) index[used++] = corner;
  }
  return geometryOf(position, index, ends + 100, sectorSpans(rows * across * 6));
}

/** 임포스터의 도형. 방위마다 겹 둘의 위아래 두 점이다. 메시가 눈을 따라다니고, 당겨 그린 자리가 모두 드는 공을 둔다. */
export function pictureGeometry() {
  const position = new Float32Array(width * layers * 6), index = new Uint16Array(width * layers * 6), across = width / sectors;
  let at = 0, used = 0;
  for (let layer = 0; layer < layers; layer++) for (let column = 0; column < width; column++) for (let top = 0; top < 2; top++) { position[at++] = column; position[at++] = layer; position[at++] = top; }
  for (let sector = 0; sector < sectors; sector++) for (let layer = 0; layer < layers; layer++) for (let column = sector * across; column < (sector + 1) * across; column++) {
    const a = (layer * width + column) * 2, b = (layer * width + (column + 1) % width) * 2;
    for (const corner of [a, b, a + 1, b, b + 1, a + 1]) index[used++] = corner;
  }
  const spans = Object.assign(sectorSpans(across * layers * 6), { squeezed: true });
  for (let i = 0; i < sectors; i++) arc(spans.boxes, i, bounds[0], [0, 0]);
  return geometryOf(position, index, ridgeReach + 700, spans);
}

const thread = () => typeof Worker === 'undefined' ? undefined : trackWorker(new Worker(new URL('./far-ridge-worker.js', import.meta.url), { type: 'module', name: 'far-ridges' }));

/** 능선의 메시 둘과 그것을 움직이는 일. `land` 는 높이 자료(far-ridge-profile.js), `lots` 는 자료를 칸으로 묶어 가장 낮은 곳과 높은 곳을 적은 것(far-ground-grid.js heightLots)이다. */
export function farRidges(map, uniforms, land, lots, start = thread) {
  const shape = { width, bounds }, eye = new THREE.Vector3(), look = new THREE.Vector3(), given = [0, 0, 0];
  // 윤곽 자료 두 벌을 여기서 만들어 두고 번갈아 쓴다. 한 벌을 그리는 동안 다른 벌의 배열이 작업 스레드에 다녀온다.
  const sets = [0, 1].map(() => {
    const texture = new THREE.DataTexture(new Float32Array(width * layers * 4), width, layers, THREE.RGBAFormat, THREE.FloatType);
    texture.needsUpdate = true;
    return { texture, eye: new THREE.Vector3(), tops: new Float32Array(sectors) };
  });
  const near = { value: new THREE.Vector3(drawRules().ridge.from, ends, 0) }, fade = { value: 1 };
  const shown = { ridgeNow: { value: sets[0].texture }, ridgeLast: { value: sets[1].texture }, ridgeEyeNow: { value: sets[0].eye }, ridgeEyeLast: { value: sets[1].eye }, ridgeFade: fade };
  const ring = new THREE.Mesh(ringGeometry(), ringPaint(map, { ...uniforms, ridgeNear: near }, rows)), picture = new THREE.Mesh(pictureGeometry(), picturePaint(map, { ...uniforms, ...shown }, shape));
  ring.name = 'Far ridges'; picture.name = 'Impostor ridge';
  ring.renderOrder = picture.renderOrder = order;
  ring.visible = picture.visible = false;
  let [now, last] = sets, ready = false, waiting = false, worker;
  const stood = { x: NaN, z: NaN, from: 0, high: 0, level: 0 }, shifts = new Float64Array(6), arcs = new Float32Array(sectors * parts * 2), first = new Float32Array(sectors * parts * 2), aim = { x: NaN, z: NaN };
  // 가운데 줄의 꼭짓점. 고리의 가운데와 눈높이가 바뀔 때만 버리고, 견줄 열만 구한다.
  const { array: way } = ring.geometry.attributes.position, stands = new Float32Array((rows - 1) * columns * 3), known = new Uint8Array(columns), left = new Uint8Array(parts), each = columns / (sectors * parts);
  /** 열 하나의 가운데 줄 꼭짓점. far-ridge-shader.js ringPaint 와 같은 식이다. */
  function stand(column) {
    const { x, z, from, high } = stood, dx = way[column * 3], dz = way[column * 3 + 2], ratio = ends / from, apart = ratio ** (1 / rows);
    for (let row = 1; row < rows; row++) {
      const reach = from * ratio ** (row / rows), at = ((row - 1) * columns + column) * 3;
      let best = -Infinity, kept = reach;
      for (let n = 0; n < looks; n++) {
        const r = reach * apart ** ((n + .5) / looks - .5), slope = (ridgeGround(land, x + dx * r, z + dz * r) - high) / r;
        if (slope > best) { best = slope; kept = r; }
      }
      stands[at] = x + dx * kept; stands[at + 2] = z + dz * kept; stands[at + 1] = ridgeGround(land, x + dx * kept, z + dz * kept);
    }
    known[column] = 1;
  }
  /** `mask` 의 면 가운데 이 점도 밖에 두는 면만 남긴다. */
  function beside(sides, mask, x, y, z) {
    for (let p = 0; p < 5; p++) if (mask >> p & 1 && sides[p * 4] * x + sides[p * 4 + 1] * y + sides[p * 4 + 2] * z + sides[p * 4 + 3] >= 0) mask &= ~(1 << p);
    return mask;
  }
  /** 나눈 호마다 모든 꼭짓점이 함께 벗어난 면이 있는가. 첫 줄과 끝 줄을 먼저 보아, 화면에 든 칸은 대개 가운데 줄을 구하지 않는다. */
  function clear(sector, sides) {
    for (let part = 0; part < parts; part++) {
      let mask = 31;
      for (let k = 0; k <= each && mask; k++) {
        const column = ((sector * parts + part) * each + k) % columns, dx = way[column * 3], dz = way[column * 3 + 2];
        let x = aim.x + dx * stood.from, z = aim.z + dz * stood.from;
        mask = beside(sides, mask, x, ridgeGround(land, x, z), z);
        x = stood.x + dx * ends; z = stood.z + dz * ends;
        mask = beside(sides, mask, x, ridgeGround(land, x, z), z);
      }
      if (!mask) return false;
      left[part] = mask;
    }
    for (let part = 0; part < parts; part++) for (let k = 0, mask = left[part]; k <= each; k++) {
      const column = ((sector * parts + part) * each + k) % columns;
      if (!known[column]) stand(column);
      for (let at = column * 3; at < stands.length; at += columns * 3) { mask = beside(sides, mask, stands[at], stands[at + 1], stands[at + 2]); if (!mask) return false; }
    }
    return true;
  }
  // 첫 줄은 보는 지점을 가운데로 돌고 옮겨 찾는 마루가 없다. 땅의 높이를 그대로 읽어 따로 견준다.
  rest(ring, () => stood.from, [{ shifts: shifts.subarray(0, 2), heights: first }, { shifts: shifts.subarray(2), heights: arcs }], clear);
  rest(picture, () => bounds[0], [{ shifts: [0, 0] }]);

  /** 새로 구한 윤곽을 올리고 앞의 것에서 옮겨 간다. */
  function arrive(made) {
    const { texture, tops } = last;
    waiting = false;
    texture.image.data = made; texture.needsUpdate = true;
    tops.fill(-Infinity);
    for (let i = 0; i < width * layers; i++) { const sector = Math.floor(i % width / width * sectors); tops[sector] = Math.max(tops[sector], made[i * 4]); }
    [now, last] = [last, now];
    shown.ridgeNow.value = now.texture; shown.ridgeEyeNow.value = now.eye; shown.ridgeLast.value = last.texture; shown.ridgeEyeLast.value = last.eye;
    // 다른 동네로 옮긴 첫 자료는 섞지 않는다.
    fade.value = ready && now.eye.distanceTo(last.eye) < redo * 5 ? 0 : 1;
    ready = true;
  }
  /** 눈이 `apart` m 넘게 옮겨 갔으면 윤곽을 다시 구한다. 처음 한 번은 여기서 바로 구해 로딩 화면이 걷히기 전에 갖춘다. */
  function follow(apart) {
    if (waiting || fade.value < 1 || ready && now.eye.distanceTo(eye) < apart) return;
    const { image } = last.texture;
    last.eye.copy(eye); eye.toArray(given);
    if (ready && worker) { waiting = true; worker.postMessage({ rows: image.data, eye: given, shape }, [image.data.buffer]); return; }
    arrive(ridgeProfile(image.data, land, given, shape));
    if (worker !== undefined) return;
    worker = start() ?? null;
    if (!worker) return;
    worker.onmessage = ({ data }) => arrive(data);
    // 스레드가 멈추면 보낸 배열이 돌아오지 않는다. 배열을 새로 두고 그 뒤로는 여기서 구한다.
    worker.onerror = ({ message }) => {
      console.warn('먼 산줄기의 작업 스레드가 멈춰 화면의 스레드에서 구합니다.', message);
      stopWorker(worker); worker = null; waiting = false;
      last.texture.image.data = new Float32Array(width * layers * 4);
    };
    worker.postMessage({ land });
  }
  /** 임포스터의 상자의 높이. `tops` 는 칸마다 가장 가파르게 올려다보는 기울기다. 자료를 구한 자리에서 500m까지 옮겨 온 만큼 넉넉히 잡고, 이웃한 칸에서 넘어올 봉우리와 섞고 있는 앞의 자료도 본다. */
  function raise() {
    const { boxes } = picture.geometry.userData.spans, slack = Math.abs(eye.y - now.eye.y) + 10;
    for (let i = 0; i < sectors; i++) {
      const top = Math.max(now.tops[i], now.tops[(i + 1) % sectors], now.tops[(i + sectors - 1) % sectors], fade.value < 1 ? last.tops[i] : -Infinity);
      boxes[i * 6 + 1] = -20; boxes[i * 6 + 4] = eye.y + Math.max(top, top * bounds[0] / (bounds[0] - redo * 5)) * bounds[0] + slack;
    }
  }
  /** 첫 줄이 도는 땅의 낮은 곳과 높은 곳을 호마다 적는다. 두 호가 만나는 방위는 양쪽에 적는다. */
  function skirt(x, z, from) {
    for (let i = 0; i < first.length; i += 2) {
      first[i] = Infinity; first[i + 1] = -Infinity;
      for (let k = 0; k <= each; k++) {
        const angle = (i / 2 * each + k) / columns * Math.PI * 2, y = ridgeGround(land, x + Math.cos(angle) * from, z + Math.sin(angle) * from);
        first[i] = Math.min(first[i], y - .1); first[i + 1] = Math.max(first[i + 1], y + .1);
      }
    }
  }
  /** 둘째 줄부터의 높이를 그 호에 드는 높이 자료에서 구한다. 눈높이 `high` 에서 본 기울기 그대로 `from` 앞으로 당긴 높이다. 줄은 `second` 부터 `ends` 까지 놓인다. */
  function box(x, z, from, high, second) {
    const wide = land.pitch * lots.side, turns = sectors * parts / (Math.PI * 2);
    // 눈이 고리의 가운데에서 비켜 선 것은 `shifts` 가 호를 옮겨 맞추므로, 거리 r 의 땅은 언제나 `from / r` 로 줄어든 높이에 선다. 눈높이는 `high` 에서 `sway` 까지 어긋난다.
    const sway = 5.5, west = x - land.west, north = z - land.north, lot = at => Math.max(0, Math.min(lots.count - 1, Math.floor(at / wide)));
    const drawn = (y, r) => high + (y - high) * from / r + sway;
    // 눈보다 낮은 땅은 멀수록 지평선으로 올라와 보인다. 가장 가까운 자리 `r` 에서 본 기울기로 당긴 높이까지만 상자를 내린다.
    const sunk = (y, r) => { const near = from / r; return high + Math.min(0, y - high) * near - sway * (1 - near); };
    // 자료의 끝에서는 땅이 평지로 내려간다(far-ridge-shader.js). 고리가 거기까지 닿을 때만 그 평지를 상자에 넣는다.
    const rim = Math.min(west, north, (land.size - 1) * land.pitch - west, (land.size - 1) * land.pitch - north) - land.edge * land.pitch, foot = rim < ends ? sunk(-land.sink, Math.max(second, rim)) : Infinity;
    for (let i = 0; i < arcs.length; i += 2) { arcs[i] = foot; arcs[i + 1] = drawn(-land.sink, ends); }
    /** 가운데가 고리의 가운데에서 (dx, dz)이고 한 변이 `span` 인 네모 땅의 가장 낮은 곳과 높은 곳(m)을, 그 땅이 드는 호마다 적는다. */
    const put = (dx, dz, span, lowest, highest) => {
      const half = span * Math.SQRT1_2, away = Math.sqrt(dx * dx + dz * dz);
      if (away + half < second || away - half > ends) return;
      const close = Math.max(second, away - half), top = highest - land.sink, near = drawn(top, top > high ? close : away + half), low = sunk(lowest - land.sink, close);
      const angle = Math.atan2(dz, dx) * turns, turn = Math.asin(Math.min(1, half / away)) * turns;
      for (let i = Math.floor(angle - turn); i <= Math.floor(angle + turn); i++) {
        const at = (i + sectors * parts * 2) % (sectors * parts) * 2;
        arcs[at] = Math.min(arcs[at], low); arcs[at + 1] = Math.max(arcs[at + 1], near);
      }
    };
    const { heights, size, pitch } = land;
    for (let row = lot(north - ends); row <= lot(north + ends); row++) for (let column = lot(west - ends); column <= lot(west + ends); column++) {
      const dx = (column + .5) * wide - west, dz = (row + .5) * wide - north;
      if (Math.sqrt(dx * dx + dz * dz) > from + wide * 2) { put(dx, dz, wide, lots.low[row * lots.count + column], lots.high[row * lots.count + column]); continue; }
      // 고리가 시작하는 자리의 묶음(300m)은 옆 방위까지 넓게 걸친다. 75m 칸으로 나눠 적는다.
      for (let z = row * lots.side; z < Math.min(size - 1, (row + 1) * lots.side); z++) for (let x = column * lots.side; x < Math.min(size - 1, (column + 1) * lots.side); x++) {
        const at = z * size + x, a = heights[at], b = heights[at + 1], c = heights[at + size], d = heights[at + size + 1];
        put((x + .5) * pitch - west, (z + .5) * pitch - north, pitch, Math.min(a, b, c, d) / 10, Math.max(a, b, c, d) / 10);
      }
    }
  }
  /** 칸의 상자에 두 무리의 높이를 함께 담는다. */
  function rise() {
    const { boxes } = ring.geometry.userData.spans;
    for (let i = 0; i < sectors; i++) {
      let low = Infinity, high = -Infinity;
      for (let k = i * parts * 2; k < (i + 1) * parts * 2; k += 2) { low = Math.min(low, first[k], arcs[k]); high = Math.max(high, first[k + 1], arcs[k + 1]); }
      boxes[i * 6 + 1] = low; boxes[i * 6 + 4] = high;
    }
  }
  return {
    meshes: [ring, picture],
    /** `target` 은 보는 지점, `x`, `z` 는 거기서 가장 가까운 높이 자료의 점, `from` 은 조각이 끝나는 거리다. `from` 이 0이면 위에서 보는 때라 그리지 않는다. */
    update(camera, target, x, z, { from, seconds, battle }) {
      const rule = drawRules({ battle }).ridge, down = Math.asin(Math.max(-1, Math.min(1, -camera.getWorldDirection(look).y))) * 180 / Math.PI;
      eye.setFromMatrixPosition(camera.matrixWorld);
      follow(from > 0 ? redo : redo * 3);
      if (fade.value < 1) fade.value = Math.min(1, fade.value + seconds / blend);
      // 이보다 많이 내려다보면 지평선이 화면 위로 벗어난다.
      ring.visible = from > 0 && down <= rule.fall;
      picture.visible = ring.visible && now.eye.distanceTo(eye) < redo * 5;
      if (!ring.visible) return;
      picture.position.set(eye.x, 0, eye.z);
      raise();
      // 마루를 고르는 눈높이는 이만큼 바뀔 때만 고친다. 카메라가 조금씩 오르내리는 동안 꼭짓점이 옮겨 다니지 않는다.
      const begins = Math.max(from, rule.from), high = Math.round(eye.y / 25) * 25, level = Math.round(eye.y / 10) * 10;
      // 둘째 줄은 마루를 찾아 반 줄까지 앞으로 온다.
      const second = begins * (ends / begins) ** (.5 / rows), moved = stood.x !== x || stood.z !== z || stood.from !== begins || stood.high !== high || stood.level !== level, turned = moved || aim.x !== target.x || aim.z !== target.z;
      if (moved) {
        Object.assign(stood, { x, z, from: begins, high, level });
        ring.position.set(x, 0, z);
        near.value.set(begins, ends, high);
        known.fill(0);
        box(x, z, begins, level, second);
      }
      if (turned) { aim.x = target.x; aim.z = target.z; skirt(target.x, target.z, begins); rise(); }
      // 첫 줄은 보는 지점이 가운데다. 먼 줄일수록 눈이 고리의 가운데에서 비켜 선 만큼 방향이 덜 바뀐다.
      shifts[0] = target.x - x; shifts[1] = target.z - z; shifts[2] = (eye.x - x) * (1 - begins / second); shifts[3] = (eye.z - z) * (1 - begins / second); shifts[4] = (eye.x - x) * (1 - begins / ends); shifts[5] = (eye.z - z) * (1 - begins / ends);
      for (let i = 0; i < sectors; i++) arc(ring.geometry.userData.spans.boxes, i, begins, shifts);
    },
    dispose() {
      stopWorker(worker);
      for (const { geometry, material } of [ring, picture]) { geometry.dispose(); material.dispose(); }
      for (const { texture } of sets) texture.dispose();
    },
  };
}
