import { BoxGeometry, Color, CylinderGeometry, Float32BufferAttribute } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { makePropBatch, tintOf } from './facade-props.js';

function piece(shape, x, y, z, color) {
  const rgb = new Color(color), count = shape.attributes.position.count;
  const values = new Float32BufferAttribute(new Float32Array(count * 3), 3);
  for (let i = 0; i < count; i++) values.setXYZ(i, rgb.r, rgb.g, rgb.b);
  return shape.translate(x, y, z).setAttribute('color', values);
}

const block = (w, h, d, x, y, z, color) => piece(new BoxGeometry(w, h, d), x, y, z, color);
const drum = (r, h, y, color) => piece(new CylinderGeometry(r, r, h, 10), 0, y, 0, color);
const models = {
  condenser: () => mergeGeometries([
    block(1, .83, .52, 0, .415, 0, '#dedbd1'),
    piece(new CylinderGeometry(.31, .31, .04, 10).rotateX(Math.PI / 2), -.10, .42, .27, '#535a60'),
    block(.10, .64, .04, .36, .41, .27, '#949693'),
  ]),
  cistern: () => mergeGeometries([
    block(1.8, .25, 1.8, 0, .125, 0, '#aaa79e'),
    drum(.84, 1.45, .975, '#c49b58'), drum(.88, .10, 1.69, '#887351'), drum(.35, .12, 1.8, '#b5a17a'),
  ]),
  parapet: () => mergeGeometries([
    block(1, .69, .16, 0, .34, 0, '#b3ab9e'), block(1, .09, .22, 0, .735, 0, '#dfdace'),
  ]),
  stair: () => mergeGeometries([
    block(3, 2.25, 2.4, 0, 1.125, 0, '#c0b3a3'),
    block(3.32, .18, 2.7, 0, 2.34, 0, '#dad7cf'),
    block(.94, 2, .08, .45, 1, 1.2, '#626768'),
  ]),
};

export function makeRoofProps() {
  // Leave room for the five metres the camera may travel between batch updates.
  const ranges = Object.fromEntries(Object.keys(models).map(kind => [kind, 320 - 5]));
  return makePropBatch(ranges, models, new Set(), 'Roof props');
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
}
