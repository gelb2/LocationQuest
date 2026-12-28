// 정본: [먼 땅](../../../design/TERRAIN-DATA-CANON.md#먼-땅) · [안개와 그리는 끝](../../../design/RENDERING-STRATEGY-CANON.md#안개와-그리는-끝)
// 그리는 끝 너머로 보이는 능선. 4km까지는 높이를 읽는 고리, 그 너머는 작업 스레드가 구한 윤곽을 세운 임포스터다. 값은 조건표(shared/draw-rules.js)의 ridge 줄에서 읽는다.
import * as THREE from 'three';
import { drawRules, pictures } from '../shared/draw-rules.js';
import { squeezeFrom } from './far-shaders.js';
import { picturePaint, ringPaint } from './far-ridge-shader.js';
import { ridgeProfile } from './far-ridge-profile.js';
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
/** 이 카메라의 화면에 걸치지 않는 방위 칸을 재운다(part-spans.js 가 그리기 앞에 부른다). 상자의 모서리는 호보다 가깝거나 멀어 위아래로 기운 화면에서 옆 칸까지 걸친다. 여기서는 호를 감싸는 세 점(두 끝과, 두 끝의 접선이 만나는 곳)을 상자의 높이 둘에 놓고 견준다. */
function rest(mesh, reachOf, shifts) {
  const { spans } = mesh.geometry.userData, asleep = spans.asleep = new Uint8Array(sectors), sides = new Float64Array(20), seen = new THREE.Matrix4(), bulge = 1 / Math.cos(Math.PI / sectors);
  spans.pick = camera => {
    if (!camera) return;
    const { elements: m } = seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), { elements: place } = mesh.matrixWorld, from = reachOf();
    // 왼쪽, 오른쪽, 아래, 위, 눈의 뒤.
    for (let p = 0; p < 5; p++) for (let k = 0; k < 4; k++) sides[p * 4 + k] = m[k * 4 + 3] + (p < 4 ? (p % 2 ? -1 : 1) * m[k * 4 + (p >> 1)] : 0);
    for (let i = 0; i < sectors; i++) {
      const low = spans.boxes[i * 6 + 1] + place[13], high = spans.boxes[i * 6 + 4] + place[13];
      let out = false;
      for (let p = 0; p < 20 && !out; p += 4) {
        const a = sides[p], b = sides[p + 2], lift = Math.max(sides[p + 1] * low, sides[p + 1] * high) + sides[p + 3];
        out = true;
        for (let k = 0; k < 3 && out; k++) {
          const angle = (i + k / 2) / sectors * Math.PI * 2, away = k === 1 ? from * bulge : from, x = Math.cos(angle) * away + place[12], z = Math.sin(angle) * away + place[14];
          for (let n = 0; n < shifts.length && out; n += 2) out = a * (x + shifts[n]) + b * (z + shifts[n + 1]) + lift < 0;
        }
      }
      asleep[i] = out ? 1 : 0;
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

const thread = () => typeof Worker === 'undefined' ? undefined : new Worker(new URL('./far-ridge-worker.js', import.meta.url), { type: 'module', name: 'far-ridges' });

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
  const stood = { x: NaN, z: NaN, from: 0, high: 0 }, shifts = new Float64Array(6);
  rest(ring, () => stood.from, shifts);
  rest(picture, () => bounds[0], [0, 0]);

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
      worker.terminate(); worker = null; waiting = false;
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
  /** 고리의 상자의 높이를 그 칸에 드는 높이 자료에서 구한다. 눈높이 `high` 에서 본 기울기 그대로 `from` 앞으로 당긴 높이다. */
  function box(x, z, from, high) {
    const { boxes } = ring.geometry.userData.spans, wide = land.pitch * lots.side, half = wide * Math.SQRT1_2, turns = sectors / (Math.PI * 2);
    // 눈은 고리의 가운데에서 이만큼까지, 높이는 `high` 에서 `sway` 까지 어긋난다.
    const aside = 100, sway = 13, west = x - land.west, north = z - land.north, lot = at => Math.max(0, Math.min(lots.count - 1, Math.floor(at / wide)));
    const drawn = (y, r) => high + (y - high) * from / r + sway;
    for (let i = 0; i < sectors; i++) { boxes[i * 6 + 1] = Math.min(-land.sink, high - sway); boxes[i * 6 + 4] = drawn(-land.sink, ends + aside); }
    for (let row = lot(north - ends); row <= lot(north + ends); row++) for (let column = lot(west - ends); column <= lot(west + ends); column++) {
      const dx = (column + .5) * wide - west, dz = (row + .5) * wide - north, away = Math.sqrt(dx * dx + dz * dz);
      if (away + half < from || away - half > ends) continue;
      const here = row * lots.count + column, top = lots.high[here] - land.sink, near = drawn(top, top > high ? Math.max(from, away - half - aside) : away + half + aside);
      const angle = Math.atan2(dz, dx) * turns, turn = Math.asin(Math.min(1, half / away)) * turns;
      for (let i = Math.floor(angle - turn); i <= Math.floor(angle + turn); i++) {
        const at = (i + sectors * 2) % sectors * 6;
        boxes[at + 1] = Math.min(boxes[at + 1], lots.low[here] - land.sink); boxes[at + 4] = Math.max(boxes[at + 4], near);
      }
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
      const begins = Math.max(from, rule.from), high = Math.round(eye.y / 25) * 25;
      if (stood.x !== x || stood.z !== z || stood.from !== begins || stood.high !== high) {
        stood.x = x; stood.z = z; stood.from = begins; stood.high = high;
        ring.position.set(x, 0, z);
        near.value.set(begins, ends, high);
        box(x, z, begins, high);
      }
      // 첫 줄은 보는 지점이 가운데다. 먼 줄일수록 눈이 고리의 가운데에서 비켜 선 만큼 방향이 덜 바뀐다.
      shifts[2] = target.x - x; shifts[3] = target.z - z; shifts[4] = (eye.x - x) * (1 - begins / ends); shifts[5] = (eye.z - z) * (1 - begins / ends);
      for (let i = 0; i < sectors; i++) arc(ring.geometry.userData.spans.boxes, i, begins, shifts);
    },
    dispose() {
      worker?.terminate();
      for (const { geometry, material } of [ring, picture]) { geometry.dispose(); material.dispose(); }
      for (const { texture } of sets) texture.dispose();
    },
  };
}
