// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 지도가 벽 대신 자기 모형을 세운 건물. 층을 나눌 높이와 부술 부품을 모형에서 읽는다. 읽은 것은 건물 기록의 `model` 에 적는다.
import { field } from '../../../game-mode/src/field/hook.js';
import { modelled, modelParts } from './models.js';

/** 명소 모형이 들어오면 그 건물의 높이를 모형에 맞춘다. 자료의 높이는 롯데월드타워가 5m 다. 이미 읽은 건물은 모형을 다시 읽는다. */
export function raise(tile, group) {
  // 조각 하나가 수십 부분으로 나뉘어 들어온다. 건물 수천 채는 처음 한 번만 훑는다.
  const { houses = [], replaced } = tile;
  if (tile.special?.houses !== houses || tile.special.count !== houses.length || tile.special.size !== replaced.size) {
    tile.special = { houses, count: houses.length, size: replaced.size, list: houses.filter(modelled) };
  }
  const special = tile.special.list.filter(b => b.state === 'intact' && !b.group);
  if (!special.length) return;
  for (const b of special) if (b.model === null) { b.model = undefined; free(b); }
  const lift = (x, z, top) => {
    // 상자에서 6m 넘게 떨어진 건물은 윤곽까지 재지 않는다.
    let b, nearest = 6;
    for (const each of special) {
      const [w, n, e, s] = each.box;
      if (w - x >= nearest || x - e >= nearest || n - z >= nearest || z - s >= nearest) continue;
      const away = field.gap(each, x, z);
      if (away < nearest) { nearest = away; b = each; }
    }
    if (b && top - b.baseY > b.h) { b.h = top - b.baseY; b.isTall = b.h > 16; }
  };
  group.traverse(({ geometry, position, isInstancedMesh, userData }) => {
    const box = geometry?.boundingBox;
    const { spans } = geometry?.userData ?? {};
    // 묶은 부품 모형은 건물마다, 주인을 적지 않은 명소는 구간마다 상자가 있다.
    const boxes = spans && geometry.userData.whole && (userData.houses ? spans.ownerBoxes : geometry.userData.owners ? undefined : spans.boxes);
    if (boxes) {
      for (let i = 0; i < boxes.length; i += 6) lift((boxes[i] + boxes[i + 3]) / 2 + tile.offset[0], (boxes[i + 2] + boxes[i + 5]) / 2 + tile.offset[1], boxes[i + 4]);
      return;
    }
    if (!box || !geometry.userData.whole || geometry.userData.owners || isInstancedMesh) return;
    const x = (box.min.x + box.max.x) / 2 + position.x + tile.offset[0], z = (box.min.z + box.max.z) / 2 + position.z + tile.offset[1], top = box.max.y + position.y;
    lift(x, z, top);
  });
}

/** 지도가 따로 만든 모형이 선 건물이면 그 모형의 부품. 보통 건물이면 아무것도 주지 않는다. */
export function modelOf(b) {
  if (b.model !== undefined) return b.model;
  if (!modelled(b)) return b.model = null;
  b.special = true;
  const parts = modelParts(b, field.gap);
  if (!parts) return null;
  // 자료의 높이보다 높은 모형(롯데월드타워, 명동대성당 등)은 모형의 높이로 층을 나눈다.
  for (const { from, top } of parts) {
    if (!from) { b.h = Math.max(b.h, top - b.baseY); continue; }
    for (let i = 1; i < from.position.length; i += 3) if (from.position[i] > b.h) b.h = from.position[i];
  }
  if (b.h > 16) b.isTall = true;
  if (parts.length) return b.model = parts;
  // 모형이 아직 다 서지 않았으면 다음에 다시 읽는다. 다 선 조각에서도 부품이 없으면 부수지 않는다.
  if (b.tile.state !== 'built') return null;
  keep(b);
  return b.model = null;
}
/** 부술 조각이 없는 자리(땅속 시설 위의 동상, 인스턴스로 선 명소). 포탄과 전차는 막고, 체력은 깎이지 않는다. */
export function keep(b) {
  if (b.lasting) return;
  b.full = b.maxHp;
  Object.assign(b, { lasting: true, hp: Infinity, maxHp: Infinity, hold: Infinity, damageStage: 0, leanAngle: 0, targetLean: 0 });
}
/** 조각에 새 모형이 들어오면 다시 읽어 정한다. */
function free(b) {
  if (!b.lasting) return;
  Object.assign(b, { lasting: false, hp: b.full, maxHp: b.full, hold: undefined });
}
