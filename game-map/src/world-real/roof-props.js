import { BoxGeometry, Color, CylinderGeometry, Float32BufferAttribute } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makePropBatch } from './facade-props.js';
import { planRoof, ringArea, roofTints, wallTint } from './roof-plan.js';

function piece(shape, x, y, z, color) {
  const rgb = new Color(color), count = shape.attributes.position.count;
  const values = new Float32BufferAttribute(new Float32Array(count * 3), 3);
  for (let i = 0; i < count; i++) values.setXYZ(i, rgb.r, rgb.g, rgb.b);
  shape.translate(x, y, z).computeBoundingBox();
  const { min, max } = shape.boundingBox, spread = ends => new Float32BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => ends[i % 3]), 3);
  return shape.setAttribute('color', values)
    .setAttribute('thinCore', spread(min.clone().add(max).multiplyScalar(.5).toArray())).setAttribute('thinReach', spread(max.clone().sub(min).multiplyScalar(.5).toArray()));
}

/** 상자. 지붕에 닿는 밑면과 `hidden` 에 적은 면(BoxGeometry의 차례: 0 +x, 1 -x, 2 위, 3 아래, 4 +z, 5 -z)은 보이지 않아 뺀다. */
function block(w, h, d, x, y, z, color, hidden = [3]) {
  const shape = new BoxGeometry(w, h, d), index = [...shape.index.array];
  shape.setIndex(index.filter((_, at) => !hidden.includes(Math.floor(at / 6))));
  shape.clearGroups();
  return piece(shape, x, y, z, color);
}
/** 둥근 통. 옆면과 윗면만 있다. */
function drum(r, h, y, color, sides = 10, top = true) {
  const shape = new CylinderGeometry(r, r, h, sides), index = [...shape.index.array];
  shape.setIndex(index.slice(0, sides * (top ? 9 : 6)));
  shape.clearGroups();
  return piece(shape, 0, y, 0, color);
}

/** 옥상 물건의 치수와 색. 상자는 `[폭, 높이, 깊이, x, 가운데 y, z, 색]`, 둥근 통은 `[반지름, 높이, 가운데 y, 색, 면 수, 윗면이 보이는지]`.
 * 상자의 여덟째 값은 다른 상자에 덮여 보이지 않는 면이다.
 * 계단실·승강기탑·난간·물탱크 통은 흰색에 가깝게 두고 건물의 벽 색이나 통의 색([옥상 자리](roof-plan.js))을 곱한다.
 * 인스턴스 모형과, 떼어 낸 건물·광주의 합친 도형(building-details.js)이 같이 쓴다. */
export const roofShapes = {
  // 실외기의 송풍구는 합친 도형에서 납작한 상자다.
  condenser: { boxes: [[1, .83, .52, 0, .415, 0, '#dedbd1'], [.62, .62, .04, -.1, .42, .27, '#535a60']] },
  cistern: { boxes: [[1.8, .25, 1.8, 0, .125, 0, '#d8d8d8']], drums: [[.84, 1.45, .975, '#ffffff', 10, false], [.88, .1, 1.69, '#bcbcbc', 10], [.35, .12, 1.8, '#ececec', 6]] },
  // 문은 폭이 늘지 않는 끝 벽에 있다. 길이는 x로만 는다.
  stair: { boxes: [[3, 2.25, 2.4, 0, 1.125, 0, '#ffffff', [2, 3]], [3.12, .18, 2.7, 0, 2.34, 0, '#e4e4e4', []], [.06, 1.95, .94, 1.5, .975, .4, '#8c8c8c', [1, 3]]] },
  // 저층 주택이 아닌 평지붕의 실외기. 난간 뒤 받침 위에 선다.
  unit: { boxes: [[.92, .86, .38, 0, .55, 0, '#c4c7c4']] },
  // 무동력 흡출기. 목 지름 0.3m, 전체 폭 0.435m, 전체 높이 0.433m(SGEco Whirlwind 300mm, https://www.eco.ph/ventilators/whirlwind-roof-ventilator).
  fan: { boxes: [], drums: [[.15, .2, .1, '#8f969a', 6, false], [.2175, .233, .3165, '#b8bec1', 6]] },
  // 아파트 탑과 40m를 넘는 건물의 승강기탑.
  tower: { boxes: [[6.4, 4.5, 4.6, 0, 2.15, 0, '#ffffff', [2, 3]], [6.7, .35, 4.9, 0, 4.575, 0, '#e4e4e4', []]] },
};
const shaped = ({ boxes, drums = [] }) => () => mergeGeometries([...boxes.map(values => block(...values)), ...drums.map(values => drum(...values))]);
export const propModels = {
  condenser: () => mergeGeometries([
    block(1, .83, .52, 0, .415, 0, '#dedbd1'),
    piece(new CylinderGeometry(.31, .31, .04, 10).rotateX(Math.PI / 2), -.10, .42, .27, '#535a60'),
    block(.10, .64, .04, .36, .41, .27, '#949693'),
  ]),
  cistern: shaped(roofShapes.cistern),
  parapet: () => mergeGeometries([
    block(1, .69, .16, 0, .34, 0, '#ffffff'), block(1, .09, .22, 0, .735, 0, '#e4e4e4'),
  ]),
  stair: shaped(roofShapes.stair),
  unit: shaped(roofShapes.unit),
  fan: shaped(roofShapes.fan),
  tower: shaped(roofShapes.tower),
};

/** 처음에 잡는 자리. 2026-12-25에 서울 762조각의 건물을 놓아 315m 원 안의 가장 많은 수를 5m 간격으로 세었다:
 * 저층 주택 실외기 1,197, 물탱크 832, 난간 4,867, 계단실 1,103, 평지붕 실외기 1,588, 흡출기 1,490, 승강기탑 279. 건물 자료가 바뀔 몫 1할을 더했다. */
export const roofCapacity = { condenser: 1320, cistern: 920, parapet: 5360, stair: 1216, unit: 1752, fan: 1640, tower: 312 };

/** 광주시 556조각에서 같은 방법으로 센 수에 1할을 더했다: 저층 주택 실외기 31, 물탱크 295, 난간 149, 계단실 631, 평지붕 실외기 1,054, 흡출기 721, 승강기탑 93. */
export const gwangjuRoofCapacity = { condenser: 40, cistern: 328, parapet: 168, stair: 696, unit: 1160, fan: 800, tower: 104 };

export function makeRoofProps(capacity = roofCapacity) {
  // Leave room for the five metres the camera may travel between batch updates.
  // 흡출기는 폭이 0.44m라 150m에서 화면 높이의 0.3%다. 그 너머에는 그리지 않는다.
  const ranges = Object.fromEntries(Object.keys(propModels).map(kind => [kind, (kind === 'fan' ? 155 : 320) - 5]));
  return makePropBatch(ranges, propModels, new Set(['stair', 'tower']), 'Roof props', { capacity, covered: roofTints, roughness: .86 });
}

export const roofLists = () => Object.fromEntries(Object.keys(propModels).map(kind => [kind, []]));

export function placeRoof(lists, item, seed) {
  const y = item.baseY + item.heightM, tint = wallTint(item);
  for (let i = 1; i < item.ring.length; i++) {
    const [x, z] = item.ring[i - 1], [u, v] = item.ring[i], span = Math.hypot(u - x, v - z);
    if (span < .1) continue;
    lists.parapet.push((x + u) / 2, y, (z + v) / 2, Math.atan2(x - u, v - z), span, 1, tint);
  }
  homeFixtures(item, seed, (kind, px, pz, angle, sx, sy, lift, color) => { lists[kind].push(px, y + lift, pz, angle, sx, sy, color); });
}

/** 저층 주택의 옥탑·물탱크·실외기·흡출기. 두 카메라와 떼어 낸 건물이 같은 자리를 쓴다. */
export function homeFixtures(item, seed, add) {
  const plan = planRoof(item, seed, add, { home: true });
  if (!plan.row) return;
  const small = Math.abs(ringArea(item.ring)) < 90;
  plan.row(Math.min(item.floors, small ? 1 : 3), 1.25, .75, .5, (x, z, axis) => add('condenser', x, z, Math.atan2(axis[0], -axis[1]), 1, 1, 0, 0));
  plan.row((seed >>> 6) % 3, .9, 2.1, .25, (x, z, axis) => add('fan', x, z, Math.atan2(axis[0], -axis[1]), 1, 1, 0, 0));
}
