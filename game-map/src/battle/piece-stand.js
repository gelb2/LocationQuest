// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 콘크리트 조각, 철근, 탄피, 탄의 임포스터. 16화소 아래로 작아진 줄은 같은 재질의 상자 하나로 그린다.
// 상자는 길이와 놓인 자리, 색이 같고, 겉넓이를 맞춰 어느 쪽에서 보아도 덮는 화소의 평균이 같다. 상자는 어디서 보아도 세 면까지만 보이므로 카메라를 보는 세 면(삼각형 여섯)만 보낸다.
import * as T from 'three';
import { shadowMap } from '../shared/draw-rules.js';
import { unitLayer } from '../shared/unit-layers.js';
import { stages, view } from '../render/effect-view.js';
import { isPiece, longestOf } from './piece-paint.js';

/** 한 묶음이 세울 수 있는 상자의 수. 넘친 줄은 모형으로 그린다. */
const roomMost = 2048;
const trianglesOf = ({ index, attributes: { position } }) => (index?.count ?? position.count) / 3;

function surfaceOf({ index, attributes: { position } }) {
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), at = i => index ? index.getX(i) : i;
  let sum = 0;
  for (let i = 0, count = trianglesOf({ index, attributes: { position } }) * 3; i < count; i += 3) {
    a.fromBufferAttribute(position, at(i)); b.fromBufferAttribute(position, at(i + 1)).sub(a); c.fromBufferAttribute(position, at(i + 2)).sub(a);
    sum += b.cross(c).length() / 2;
  }
  return sum;
}
/** 도형과 겉넓이가 같은 상자의 세 변 `sides` 와 가운데 `middle`. 둥근 단면의 두 변만 줄이고 길이는 그대로 둔다. 원래 상자인 도형은 그대로다.
 * `shape` 는 한 변이 `long` 인 정육면체의 +x, +y, +z 면이다. 줄마다 `face` 가 세 변과 바라보는 쪽을 행렬에 적는다. */
export function boxLike(geometry) {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const size = geometry.boundingBox.getSize(new T.Vector3()), middle = geometry.boundingBox.getCenter(new T.Vector3()), sides = size.toArray();
  // 단면은 두 변이 가장 비슷한 쪽이다. 나머지 한 변이 길이다.
  const odd = [0, 1, 2].map(k => Math.abs(sides[(k + 1) % 3] - sides[(k + 2) % 3])).reduce((best, gap, k, all) => gap < all[best] - 1e-6 ? k : best, 0);
  const long = sides[odd], u = sides[(odd + 1) % 3], v = sides[(odd + 2) % 3], half = long * (u + v), part = Math.min(1, (Math.sqrt(half * half + 2 * u * v * surfaceOf(geometry)) - half) / (2 * u * v));
  sides[(odd + 1) % 3] *= part; sides[(odd + 2) % 3] *= part;
  const all = longestOf(geometry), shape = new T.BoxGeometry(all, all, all), { array } = shape.index;
  // 상자의 면은 +x, -x, +y, -y, +z, -z 의 차례이고 하나에 색인 여섯이다.
  shape.setIndex([...array.subarray(0, 6), ...array.subarray(12, 18), ...array.subarray(24, 30)]);
  shape.clearGroups(); shape.deleteAttribute('uv');
  return { shape, sides, middle, long: all };
}

/** 가장 촘촘한 그림자 지도(한 변 2,048칸)의 한 칸(m). */
const cell = 2 * shadowMap.steps[0] / 2048, shaded = new WeakMap();
/** 여덟 꼭짓점이 모두 감싼 상자의 모서리에 있는 상자인가. */
function isBox({ index, boundingBox: { min, max }, attributes: { position } }) {
  if ((index?.count ?? position.count) !== 36) return false;
  for (let i = 0; i < position.count; i++) for (const [value, low, high] of [[position.getX(i), min.x, max.x], [position.getY(i), min.y, max.y], [position.getZ(i), min.z, max.z]]) if (Math.min(value - low, high - value) > 1e-5) return false;
  return true;
}
/** 파편의 그림자를 드리울 상자. 해를 보는 세 면만 보내도 그림자 지도에 남는 깊이는 상자를 다 그린 것과 같다. 상자가 아닌 도형은 굵기가 그림자 지도의 한 칸을 넘지 않을 때(철근)만 상자로 드리우고, 나머지는 `undefined` 다. */
export function shadeBox(geometry) {
  if (!shaded.has(geometry)) {
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const [, middle] = geometry.boundingBox.getSize(new T.Vector3()).toArray().sort((a, b) => a - b);
    shaded.set(geometry, isBox(geometry) || middle <= cell && trianglesOf(geometry) > 6 ? boxLike(geometry) : undefined);
  }
  return shaded.get(geometry);
}
/** 도형을 놓을 때 부른다. */
export function dropShade(geometry) { shaded.get(geometry)?.shape.dispose(); shaded.delete(geometry); }

const axes = new Float64Array(9), heart = new Float64Array(3), way = new Float64Array(3);
/** `from` 의 `i` 에서 시작하는 줄의 상자를, 눈에 보이는 세 면만 서도록 `into` 의 `to` 에 옮겨 적는다. 축마다 눈이 있는 쪽을 앞으로 둔다. */
export function face(from, i, into, to, { sides, middle, long }, eye) {
  for (let k = 0; k < 3; k++) {
    for (let a = 0; a < 3; a++) axes[a * 3 + k] = from[i + a * 4 + k] * sides[a] / long;
    heart[k] = from[i + 12 + k] + from[i + k] * middle.x + from[i + 4 + k] * middle.y + from[i + 8 + k] * middle.z;
  }
  const x = eye.x - heart[0], y = eye.y - heart[1], z = eye.z - heart[2];
  let odd = 0;
  for (let a = 0; a < 3; a++) {
    // 면이 바라보는 쪽은 나머지 두 축에 함께 직각인 쪽이다.
    const p = (a + 1) % 3 * 3, q = (a + 2) % 3 * 3;
    way[a] = x * (axes[p + 1] * axes[q + 2] - axes[p + 2] * axes[q + 1]) + y * (axes[p + 2] * axes[q] - axes[p] * axes[q + 2]) + z * (axes[p] * axes[q + 1] - axes[p + 1] * axes[q]) < 0 ? -1 : 1;
    if (way[a] < 0) odd ^= 1;
  }
  // 뒤집은 축이 홀수이면 두 축의 차례를 바꾼다. 그러지 않으면 면의 앞뒤가 바뀌어 카메라를 보는 면이 지워진다.
  for (let a = 0; a < 3; a++) {
    const own = a < 2 ? a ^ odd : a;
    for (let k = 0; k < 3; k++) into[to + a * 4 + k] = axes[own * 3 + k] * way[own];
    into[to + a * 4 + 3] = 0; into[to + 12 + a] = heart[a];
  }
  into[to + 15] = 1;
}

/** 이 묶음에 임포스터가 필요한가. 창 무늬의 자리를 읽는 외벽 조각(`rim`)은 제 도형으로 그린다. 꼭짓점마다 색이 다른 모형(미사일)은 유닛의 임포스터가 맡는다. */
const standsApart = ({ geometry, material, tones, tint, stand }) => !stand && isPiece(material) && !tones && !tint && !material.vertexColors && !geometry.attributes.rim && trianglesOf(geometry) > 6;

/** 파편 묶음마다 임포스터를 하나씩 세운다. 모형의 묶음과 여분 묶음을 모두 만든 뒤 부른다. */
export function standPieces(sets, draw) {
  for (const set of sets) if (standsApart(set)) { set.stand = pieceStand(set); set.stand.join(set.mesh); draw(set.stand.mesh); }
}

/** 묶음 하나의 임포스터. `split` 이 고른 줄을 같은 자리의 상자로 옮겨 그린다. */
function pieceStand({ geometry, mesh: { material, renderOrder, receiveShadow }, limit }) {
  const room = Math.min(roomMost, limit), box = boxLike(geometry), mesh = new T.InstancedMesh(box.shape, material, room), places = mesh.instanceMatrix, range = { start: 0, count: 0 }, pages = [];
  const long = longestOf(geometry), ball = geometry.boundingSphere ?? (geometry.computeBoundingSphere(), geometry.boundingSphere), share = long / 2 / (ball.center.length() + ball.radius);
  mesh.name = 'Impostor blast'; mesh.count = 0; mesh.renderOrder = renderOrder; mesh.receiveShadow = receiveShadow; mesh.boundingSphere = new T.Sphere();
  mesh.layers.set(unitLayer); mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); mesh.updateMatrixWorld = () => {};
  // 준비 그림은 셰이더와 버퍼만 올린다. 크기가 0인 한 줄이다.
  places.array.fill(0);
  let stale = true, gathered = -1;
  const fresh = page => page.visible && page.smallAt === view.sight;
  function gather() {
    stale = false; gathered = view.sight;
    let to = 0;
    const eye = view.camera.position;
    for (const page of pages) if (fresh(page)) {
      const { array } = page.instanceMatrix;
      for (let i = page.smallFrom * 16, end = (page.smallFrom + page.small) * 16; i < end; i += 16, to += 16) face(array, i, places.array, to, box, eye);
    }
    mesh.count = to / 16;
    range.count = to; places.updateRanges.length = 0; places.updateRanges.push(range); places.needsUpdate = to > 0;
  }
  // 모형의 묶음보다 뒤에 놓여, 이 장에 고른 줄이 다 모인 뒤 불린다. 그림자와 다른 카메라는 모형이 모두 그린다.
  mesh.intersectsFrustum = from => {
    if (view.rehearsing) { mesh.count = 1; stale = true; return true; }
    if (!view.holds(from)) return false;
    if (stale || gathered !== view.sight) gather();
    return mesh.count > 0;
  };
  return {
    mesh,
    /** `page` 도 이 묶음의 줄을 그린다(빌려 온 여분). */
    join(page) { page.stand = this; page.small = 0; page.smallAt = -1; if (!pages.includes(page)) pages.push(page); },
    part(page) { page.stand = undefined; page.small = 0; const at = pages.indexOf(page); if (at >= 0) pages.splice(at, 1); stale = true; },
    /** 줄을 다시 적었다. */
    rewritten(page) { page.small = 0; page.smallAt = -1; stale = true; },
    /** 화면에 드는 줄 `seen` 개 가운데 작은 줄을 뒤로 모으고 모형으로 그릴 수를 준다. `swap(a, b)` 는 두 줄의 자리를 바꾼다. */
    split(page, seen, radii, swap) {
      const { array } = page.instanceMatrix;
      let left = room, near = 0;
      for (const other of pages) if (other !== page && fresh(other)) left -= other.small;
      let small = 0;
      for (let i = 0; i < seen; i++) {
        const k = i * 16;
        if (small < left && view.pixels(2 * share * radii[i], array[k + 12], array[k + 13], array[k + 14]) < stages.blast.edges.value.y) { small++; continue; }
        if (i !== near) swap(i, near);
        near++;
      }
      page.small = small; page.smallFrom = near; page.smallAt = view.sight; stale = true;
      return near;
    },
    dispose() { mesh.removeFromParent(); mesh.dispose(); mesh.geometry.dispose(); },
  };
}
