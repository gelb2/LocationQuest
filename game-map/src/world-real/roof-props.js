import { BoxGeometry, Color, CylinderGeometry, Float32BufferAttribute } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { makePropBatch, tintOf } from './facade-props.js';

function piece(shape, x, y, z, color) {
  const rgb = new Color(color), count = shape.attributes.position.count;
  const values = new Float32BufferAttribute(new Float32Array(count * 3), 3);
  for (let i = 0; i < count; i++) values.setXYZ(i, rgb.r, rgb.g, rgb.b);
  shape.translate(x, y, z).computeBoundingBox();
  const { min, max } = shape.boundingBox, spread = ends => new Float32BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => ends[i % 3]), 3);
  return shape.setAttribute('color', values)
    .setAttribute('thinCore', spread(min.clone().add(max).multiplyScalar(.5).toArray())).setAttribute('thinReach', spread(max.clone().sub(min).multiplyScalar(.5).toArray()));
}

const block = (w, h, d, x, y, z, color) => piece(new BoxGeometry(w, h, d), x, y, z, color);
const drum = (r, h, y, color) => piece(new CylinderGeometry(r, r, h, 10), 0, y, 0, color);

/** 옥상 물건의 치수와 색. 상자는 `[폭, 높이, 깊이, x, 가운데 y, z, 색]`, 둥근 통은 `[반지름, 높이, 가운데 y, 색]`.
 * 인스턴스 모형과, 떼어 낸 건물·광주의 합친 도형(building-details.js)이 같이 쓴다. */
export const roofShapes = {
  // 실외기의 송풍구는 합친 도형에서 납작한 상자다.
  condenser: { boxes: [[1, .83, .52, 0, .415, 0, '#dedbd1'], [.62, .62, .04, -.1, .42, .27, '#535a60']] },
  cistern: { boxes: [[1.8, .25, 1.8, 0, .125, 0, '#aaa79e']], drums: [[.84, 1.45, .975, '#c49b58'], [.88, .1, 1.69, '#887351'], [.35, .12, 1.8, '#b5a17a']] },
  stair: { boxes: [[3, 2.25, 2.4, 0, 1.125, 0, '#c0b3a3'], [3.32, .18, 2.7, 0, 2.34, 0, '#dad7cf'], [.94, 2, .08, .45, 1, 1.2, '#626768']] },
  // 저층 주택이 아닌 평지붕의 실외기. 난간 뒤 받침 위에 선다.
  unit: { boxes: [[.92, .86, .38, 0, .55, 0, '#c4c7c4']] },
  // 무동력 흡출기. 목 지름 0.3m, 전체 폭 0.435m, 전체 높이 0.433m(SGEco Whirlwind 300mm, https://www.eco.ph/ventilators/whirlwind-roof-ventilator).
  fan: { boxes: [], drums: [[.15, .2, .1, '#8f969a'], [.2175, .233, .3165, '#b8bec1']] },
  // 아파트 탑과 40m를 넘는 건물의 승강기탑.
  tower: { boxes: [[6.4, 4.5, 4.6, 0, 2.15, 0, '#b9aa95'], [7.2, .35, 5.4, 0, 4.575, 0, '#aaa69b']] },
};
const shaped = ({ boxes, drums = [] }) => () => mergeGeometries([...boxes.map(values => block(...values)), ...drums.map(values => drum(...values))]);
const models = {
  condenser: () => mergeGeometries([
    block(1, .83, .52, 0, .415, 0, '#dedbd1'),
    piece(new CylinderGeometry(.31, .31, .04, 10).rotateX(Math.PI / 2), -.10, .42, .27, '#535a60'),
    block(.10, .64, .04, .36, .41, .27, '#949693'),
  ]),
  cistern: shaped(roofShapes.cistern),
  parapet: () => mergeGeometries([
    block(1, .69, .16, 0, .34, 0, '#b3ab9e'), block(1, .09, .22, 0, .735, 0, '#dfdace'),
  ]),
  stair: shaped(roofShapes.stair),
  unit: shaped(roofShapes.unit),
  fan: shaped(roofShapes.fan),
  tower: shaped(roofShapes.tower),
};

/** 처음에 잡는 자리. 2026-12-23에 서울 762조각의 건물을 놓아 315m 원 안의 가장 많은 수를 5m 간격으로 세었다:
 * 난간 5,911, 저층 주택 실외기 1,689, 평지붕 실외기 1,421, 흡출기 1,331, 계단실 989, 물탱크 509, 승강기탑 104. 게시 설정으로 평지붕이 늘 몫 1할을 더했다.
 * 2026-12-25에 1층 건물의 계단실을 빼고 다시 세니 계단실은 864, 평지붕 실외기는 1,547이다. 계단실만 있던 지붕에 실외기 한 대가 놓인다. */
export const roofCapacity = { condenser: 1864, cistern: 560, parapet: 6504, stair: 952, unit: 1704, fan: 1464, tower: 120 };

/** 광주시 556조각에서 같은 방법으로 센 상한(315m 원 안): 난간 134, 저층 주택 실외기 37, 평지붕 실외기 1,121, 흡출기 835, 계단실 664, 물탱크 393, 승강기탑 68.
 * 1층 건물의 계단실을 빼면 평지붕 실외기가 4% 는다(2026-12-25). 계단실 자리는 그대로 두었다. */
export const gwangjuRoofCapacity = { condenser: 64, cistern: 440, parapet: 192, stair: 736, unit: 1288, fan: 920, tower: 80 };

export function makeRoofProps(capacity = roofCapacity) {
  // Leave room for the five metres the camera may travel between batch updates.
  const ranges = Object.fromEntries(Object.keys(models).map(kind => [kind, 320 - 5]));
  return makePropBatch(ranges, models, new Set(['stair', 'tower']), 'Roof props', { capacity, covered: true, roughness: .86 });
}

export const roofLists = () => Object.fromEntries(Object.keys(models).map(kind => [kind, []]));
const white = tintOf(new Color(0xffffff));

export function placeRoof(lists, item, longest, seed) {
  const y = item.baseY + item.heightM;
  for (let i = 1; i < item.ring.length; i++) {
    const [x, z] = item.ring[i - 1], [u, v] = item.ring[i], span = Math.hypot(u - x, v - z);
    if (span < .1) continue;
    lists.parapet.push((x + u) / 2, y, (z + v) / 2, Math.atan2(x - u, v - z), span, 1, white);
  }
  homeFixtures(item, longest, seed, (kind, px, pz, angle) => {
    lists[kind].push(px, y, pz, angle, 1, 1, white);
  });
}

// Both cameras use the same footprint tests, directions and positions.
export function homeFixtures(item, longest, seed, add) {
  const [x, z] = item.point, [a, , b] = longest.at(0, 0), [u, , v] = longest.at(1, 0);
  const c = u - a, s = v - b, angle = Math.atan2(c, -s);
  const at = (dx, dz) => [x + c * dx - s * dz, z + s * dx + c * dz];
  function put(kind, dx, dz, w, d) {
    for (const i of [-w, 0, w]) for (const j of [-d, 0, d]) {
      if (!containsPoint(item, at(dx + i, dz + j))) return false;
    }
    const [px, pz] = at(dx, dz);
    add(kind, px, pz, angle);
    return true;
  }
  const stair = item.floors >= 2 && seed % 5 !== 0 && put('stair', 0, 0, 1.85, 1.55);
  const tank = (seed >>> 4) % 3 === 0 && put('cistern', stair ? 3 : 0, 0, 1.1, 1.1);
  if (!stair && !tank) put('condenser', 0, 0, .7, .5);
  for (let i = 0; i < Math.min(item.floors, 3); i++) put('condenser', -2.6, (i - 1) * .97, .7, .45);
  for (let i = 0; i < (seed >>> 6) % 3; i++) put('fan', i * .9, 2.3, .25, .25);
}
