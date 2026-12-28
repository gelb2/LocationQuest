// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 철근, 탄피, 탄처럼 삼각형이 열둘을 넘는 파편의 임포스터. 16화소 아래로 작아진 줄은 같은 재질의 상자 하나로 그린다.
// 상자는 길이와 놓인 자리, 색이 같고, 겉넓이를 맞춰 어느 쪽에서 보아도 덮는 화소의 평균이 같다.
import * as T from 'three';
import { unitLayer } from '../shared/unit-layers.js';
import { stages, view } from './effect-view.js';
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
/** 도형과 겉넓이가 같은 상자. 둥근 단면의 두 변만 줄이고 길이는 그대로 둔다. */
export function boxLike(geometry) {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const size = geometry.boundingBox.getSize(new T.Vector3()), middle = geometry.boundingBox.getCenter(new T.Vector3()), sides = size.toArray();
  // 단면은 두 변이 가장 비슷한 쪽이다. 나머지 한 변이 길이다.
  const odd = [0, 1, 2].map(k => Math.abs(sides[(k + 1) % 3] - sides[(k + 2) % 3])).reduce((best, gap, k, all) => gap < all[best] - 1e-6 ? k : best, 0);
  const long = sides[odd], u = sides[(odd + 1) % 3], v = sides[(odd + 2) % 3], half = long * (u + v), part = Math.min(1, (Math.sqrt(half * half + 2 * u * v * surfaceOf(geometry)) - half) / (2 * u * v));
  sides[(odd + 1) % 3] *= part; sides[(odd + 2) % 3] *= part;
  const box = new T.BoxGeometry(...sides).translate(...middle.toArray());
  box.deleteAttribute('uv');
  return box;
}

/** 이 묶음에 임포스터가 필요한가. 꼭짓점마다 색이 다른 모형(미사일)은 유닛의 임포스터가 맡는다. */
const standsApart = ({ geometry, material, tones, tint, stand }) => !stand && isPiece(material) && !tones && !tint && !material.vertexColors && trianglesOf(geometry) > 12;

/** 파편 묶음마다 임포스터를 하나씩 세운다. 모형의 묶음과 여분 묶음을 모두 만든 뒤 부른다. */
export function standPieces(sets, draw) {
  for (const set of sets) if (standsApart(set)) { set.stand = pieceStand(set); set.stand.join(set.mesh); draw(set.stand.mesh); }
}

/** 묶음 하나의 임포스터. `split` 이 고른 줄을 그대로 옮겨 그린다. */
function pieceStand({ geometry, mesh: { material, renderOrder, receiveShadow }, limit }) {
  const room = Math.min(roomMost, limit), mesh = new T.InstancedMesh(boxLike(geometry), material, room), places = mesh.instanceMatrix, range = { start: 0, count: 0 }, pages = [];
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
    for (const page of pages) if (fresh(page)) {
      const { array } = page.instanceMatrix;
      for (let i = page.smallFrom * 16, end = (page.smallFrom + page.small) * 16; i < end; i++) places.array[to++] = array[i];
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
