// 정본: [대표 건물 외관](../../../../design/ASSET-BUILD-CANON.md#실제-건물-외관-제작-투두)
import * as THREE from 'three';
import { Parts, partsMaterial } from '../parts.js';

// N서울타워(남산서울타워). Where it stands: the middle of OpenStreetMap relation 16474080 (the tower's base building), EPSG:5186.
// Total height 236.7 m above the ground (the operator's figure). The split between the concrete shaft, the observation drum and the
// steel mast, and every radius, are display values read from photographs, not survey (TERRAIN-DATA-CANON 자료값과 표현값).
const site = [198958.1, 550191.7];
const height = 236.7, plazaRoof = 9.4;
const concrete = '#d8d6cf', paleRing = '#eeede8', glass = '#36505c', steel = '#e9e9e6', red = '#c8402f';

/** The tower's place in a tile, or undefined if the tile does not hold it. `grid` is the tiles' grid, `anchor` the tile's middle from its corner. */
export function namsanTowerPlan(data, grid) {
  const [ax, az] = data.manifest.anchor, x = site[0] - grid.west - ax, z = grid.north - site[1] - az, half = grid.size / 2;
  if (x < -half || x >= half || z < -half || z >= half) return undefined;
  // It rises through the roof of the building it stands in.
  const inside = ring => { let hit = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, zi] = ring[i], [xj, zj] = ring[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) hit = !hit; } return hit; };
  const item = data.structures.buildings.filter(found => inside(found.ring)).sort((a, b) => a.baseY - b.baseY)[0];
  return { x, z, base: item?.baseY, item };
}

/** Show the mast and the plaza together from above the surrounding hillside. */
export function namsanTowerSubject({ x, z, base }, ground) {
  return {
    name: 'N서울타워', point: [x, z], floor: base ?? ground(x, z),
    toRoad: [0, 1], reach: 55, least: 0, ideal: 30, wide: 120,
    target: [0, 0, height / 2],
    shown: [[0, 0, height], [-18, 10, plazaRoof], [18, 10, plazaRoof]],
    away: [350, 385, 420], up: [132, 150, 175], narrow: 1.15,
  };
}

/** A round part turned about the tower's axis: [radius, height] from the bottom up. */
function turned(parts, x, y, z, profile, hex, finish, sides = 40) {
  const points = profile.map(([radius, height]) => new THREE.Vector2(Math.max(.01, radius), height));
  parts.add(new THREE.LatheGeometry(points, sides), [x, y, z], hex, finish);
}

/** The base building (타워플라자) on its recorded outline: a glazed ground floor under a pale concrete storey and a white cornice. */
function plaza(parts, ring, y) {
  const shape = new THREE.Shape(ring.map(([px, pz]) => new THREE.Vector2(px, -pz)));
  const layer = (bottom, top, hex, finish, grow = 0) => {
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: top - bottom, bevelEnabled: grow > 0, bevelThickness: .01, bevelSize: grow, bevelSegments: 1 }).rotateX(-Math.PI / 2);
    parts.add(geometry.toNonIndexed(), [0, bottom, 0], hex, finish);
  };
  layer(y - 3, y + .2, '#9a958b', { rough: .9 });
  layer(y + .2, y + 4.2, glass, { rough: .1, metal: .6, glow: 3 });
  layer(y + 4.2, y + 4.6, paleRing, { rough: .5, glow: .6 }, .35);
  layer(y + 4.6, y + 8.8, concrete, { rough: .7 });
  layer(y + 8.8, y + plazaRoof, paleRing, { rough: .5, glow: .6 }, .3);
}

export function namsanTowerMeshes(group, plan, ground, detail) {
  const { x, z } = plan, y = plan.base ?? ground(x, z), parts = new Parts();
  if (plan.item) plaza(parts, plan.item.ring, y);
  // The concrete shaft narrows a little up to the drum.
  turned(parts, x, y, z, [[8.4, -2], [8.4, 0], [7.4, 30], [6.6, 70], [5.9, 117]], concrete, { rough: .7, glow: .35 });
  for (let ring = 12; ring < 117; ring += 21) turned(parts, x, y, z, [[7.6 - ring * .0145, ring], [7.75 - ring * .0145, ring + .5], [7.6 - ring * .0145, ring + 1]], paleRing, { rough: .6, glow: .9 });
  // The observation drum: a flared skirt, three glazed floors between white bands, a roof and the narrower deck above it.
  turned(parts, x, y, z, [[5.9, 117], [9, 119], [12.6, 121.5], [13.2, 122.5]], paleRing, { rough: .55 });
  for (let floor = 0; floor < 3; floor++) {
    const bottom = 122.5 + floor * 5.8;
    turned(parts, x, y, z, [[13.2, bottom], [13.6, bottom + .4], [13.6, bottom + 1.3], [13.2, bottom + 1.6]], paleRing, { rough: .5, glow: 1.2 });
    turned(parts, x, y, z, [[12.9, bottom + 1.6], [13.25, bottom + 3.7], [12.9, bottom + 5.8]], glass, { rough: .12, metal: .6, glow: 6 });
  }
  turned(parts, x, y, z, [[13.2, 139.9], [13.6, 140.4], [11.5, 143.5], [8.6, 145.5], [8.6, 146]], paleRing, { rough: .5 });
  turned(parts, x, y, z, [[7.4, 146], [7.6, 147], [7.6, 150.5], [6.2, 152]], glass, { rough: .15, metal: .5, glow: 1 });
  // The steel mast in white sections with red bands, narrowing to the tip.
  const mast = [[3.4, 152], [3.1, 172], [2.4, 190], [1.7, 206], [1.1, 220], [.55, 232], [.12, height]];
  for (let part = 1; part < mast.length; part++) {
    const [[r0, y0], [r1, y1]] = [mast[part - 1], mast[part]];
    // The mast is floodlit at night; its tip carries the red warning lamp.
    turned(parts, x, y, z, [[r0, y0], [r1, y1]], part % 2 ? steel : red, { rough: .45, metal: .3, glow: part === mast.length - 1 ? 4 : .8 }, 16);
  }
  for (let band = 156; band < 230; band += 9) turned(parts, x, y, z, [[3.6 - (band - 152) * .043, band], [3.7 - (band - 152) * .043, band + .6]], steel, { rough: .4, metal: .4 }, 16);
  const mesh = new THREE.Mesh(parts.build(), partsMaterial('N Seoul Tower', detail, [1, -500, 0]));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = 'N Seoul Tower';
  group.add(mesh);
  return { top: y + height, material: mesh.material };
}
