// 정본: [종로·광화문 랜드마크](../../../../design/JONGNO-LANDMARKS-CANON.md#이름-있는-건물)
import * as THREE from 'three';
import outlines from './outlines.json' with { type: 'json' };
import { Parts, PartsDraft } from '../parts.js';
import { boxOf } from '../../mapped/area-index.js';
import { faces, flat, footing, frontOf, glass, grid, metal, offset, pane, panel, stone, tower } from './facade-kit.js';
import { drawKyobo } from './buildings/kyobo.js';
import { drawKTwin } from './buildings/k-twin.js';
import { drawSejongCenter } from './buildings/sejong-center.js';
import { drawKt } from './buildings/kt.js';
import { drawDonga } from './buildings/donga.js';
import { drawCityHall } from './buildings/city-hall.js';
import { drawSfc } from './buildings/sfc.js';
import { drawDTower } from './buildings/d-tower.js';
import { drawEmbassy } from './buildings/us-embassy.js';
import { drawGovComplex } from './buildings/gov-complex.js';
import { drawJongnoTower } from './buildings/jongno-tower.js';
import { drawArkoGallery, drawArkoTheatre, drawDaehakroTheatre } from './buildings/arko.js';

export const jongnoBuildingKind = '종로건물';

/** A tall office on its outline: a stone or glass shaft with its grid, a parapet, and a recessed glazed ground floor. */
function office(parts, { rings: [ring], floor, top, spec }) {
  const { wall = '#a7a39a', glazing = '#3e5562', frame = '#c8c6be', storey = 3.9, band, crown } = spec;
  const bay = Math.max(spec.bay ?? 1.6, 3.0);
  const lobby = floor + Math.min(6, storey * 1.4);
  tower(parts, offset(ring, .6), floor, lobby, { glassColor: '#2f3e45', frame: '#4b5257', bay: 3.2, storey: 0, parapet: 0 });
  tower(parts, ring, lobby, top - (crown ? 3 : 0), { glassColor: spec.stone ? wall : glazing, wall: spec.stone ? wall : undefined, frame, bay, storey, parapet: 1 });
  if (spec.stone) for (const edge of faces(ring).filter(({ length }) => length > 4)) {
    const count = Math.max(1, Math.round(edge.length / bay));
    for (let at = 0; at < count; at++) for (let y = lobby + storey * .55; y < top - 2; y += storey) pane(parts, edge, (at + .5) * edge.length / count, y, edge.length / count * .58, storey * .5, glazing, glass, .02);
  }
  if (band) for (const edge of faces(ring)) panel(parts, edge, edge.length / 2, lobby + .3, edge.length, .6, band, metal, { depth: .25 });
  if (crown) tower(parts, offset(ring, 1.4), top - 3, top, { glassColor: crown, frame, bay: 2.4, storey: 0, parapet: .6 });
}

// Heights are the register's or OpenStreetMap's (자료값); colours, bays and storey heights come from photographs (표현값).
// `osm` names the outlines this model stands on; `gis` names more records of the building that the tiles hold.
export const buildings = {
  교보생명빌딩: { osm: ['w141957172'], height: 97.2, storeys: 22, facing: 250, draw: drawKyobo },
  더케이트윈타워: { osm: ['w223158453', 'w554305325'], height: 63.35, storeys: 16, facing: 180, draw: drawKTwin },
  세종문화회관: { osm: ['w223158436', 'w223158439', 'w543729862'], height: 45, storeys: 6, facing: 90, draw: drawSejongCenter },
  KT광화문빌딩: { osm: ['w141957176', 'w525629947'], height: 110, west: 69.3, storeys: 25, facing: 270, draw: drawKt },
  동아일보사: { osm: ['w223166193'], height: 102.98, storeys: 21, facing: 225, draw: drawDonga },
  // The library's own GIS record (19.8 m) and a kiosk in its court have their middle points outside the H-shaped outline.
  서울시청: { osm: ['w198561926', 'r10757525'], also: ['gis_buildings/11140000160580', 'gis_buildings/11140000052780'], height: 58.5, library: 30, storeys: 13, facing: 180, draw: drawCityHall },
  서울파이낸스센터: { osm: ['w332565592'], height: 124.43, storeys: 30, facing: 270, draw: drawSfc },
  광화문D타워: { osm: ['w506252766'], height: 105, storeys: 24, facing: 250, draw: drawDTower },
  주한미국대사관: { osm: ['w196079106'], height: 27.43, storeys: 8, facing: 270, draw: drawEmbassy },
  정부서울청사: { osm: ['w196076051', 'w196076050'], height: 91.6, annex: 74, storeys: 19, facing: 90, draw: drawGovComplex },
  종로타워: { osm: ['w1206228046'], height: 133.5, storeys: 24, facing: 0, draw: drawJongnoTower },
  // 대학로 마로니에공원: GIS outlines (moved from the Seoul civic table so one model stands on each).
  아르코예술극장: { gis: ['gis_buildings/11110000103110'], height: 28.5, facing: 215, draw: drawArkoTheatre },
  아르코미술관: { gis: ['gis_buildings/11110000028520'], height: 12, facing: 295, draw: drawArkoGallery },
  대학로예술극장: { gis: ['gis_buildings/11110000099600'], height: 31.93, facing: 55, draw: drawDaehakroTheatre },
  광화문빌딩: { osm: ['w142096705'], height: 85.31, facing: 90, stone: true, wall: '#8e8a84', draw: office },
  광화문우체국: { osm: ['w141957147'], height: 51.45, facing: 270, stone: true, wall: '#a69a8a', band: '#d33b30', draw: office },
  시그나타워: { osm: ['w554305273'], height: 104, facing: 180, glazing: '#4a6271', frame: '#b9bec0', bay: 1.5, crown: '#5d7584', draw: office },
  트윈트리타워: { osm: ['w446597148', 'w446597149'], height: 64.18, facing: 180, glazing: '#55707c', frame: '#e1e2df', bay: 1.2, draw: office },
  타워8: { osm: ['w233593626'], height: 105, facing: 180, glazing: '#3c5866', frame: '#9aa3a6', bay: 1.5, draw: office },
  청계11빌딩: { osm: ['w332565589'], height: 71.6, facing: 180, glazing: '#4e6875', frame: '#c4c6c2', draw: office },
  '서울특별시청 청계청사': { osm: ['w332565595'], height: 65.45, facing: 270, stone: true, wall: '#9b968c', draw: office },
  호텔코리아나: { osm: ['w377289798'], height: 77.4, facing: 90, stone: true, wall: '#b9b2a6', draw: office },
  한국프레스센터: { osm: ['w233593617'], height: 64.6, facing: 90, stone: true, wall: '#8f8b85', draw: office },
  '신라스테이 광화문': { osm: ['w512604958'], height: 67, facing: 270, stone: true, wall: '#c9c3b7', draw: office },
};

const inside = (ring, x, z) => { let hit = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, zi] = ring[i], [xj, zj] = ring[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) hit = !hit; } return hit; };
const centre = ring => { const open = ring.slice(0, -1); return [open.reduce((s, [x]) => s + x, 0) / open.length, open.reduce((s, [, y]) => s + y, 0) / open.length]; };

/** Where each named building stands in this tile, the records it replaces, and how its front faces. */
export function buildingPlans(local, ground, records, holds) {
  const boxes = new Map(), within = (ring, [x, z]) => {
    let box = boxes.get(ring);
    if (!box) boxes.set(ring, box = boxOf({ ring }));
    return x >= box[0] && x <= box[2] && z >= box[1] && z <= box[3] && inside(ring, x, z);
  };
  return Object.entries(buildings).flatMap(([name, spec]) => {
    let rings, point, removed;
    if (spec.gis) {
      removed = records.filter(item => item.ring && spec.gis.includes(item.sourceId));
      if (!removed.length) return [];
      rings = removed.map(item => item.ring);
      point = removed[0].point;
    } else {
      const [lon, lat] = centre(outlines[spec.osm[0]].ring);
      point = local(lon, lat);
      if (!holds(...point)) return [];
      rings = spec.osm.map(id => outlines[id].ring.map(([x, y]) => local(x, y)));
      const ids = new Set(spec.osm.map(id => `osm/${id[0] === 'w' ? 'way' : 'relation'}/${id.slice(1)}`));
      removed = records.filter(item => item.ring && (ids.has(item.sourceId) || spec.also?.includes(item.sourceId) || rings.some(ring => within(ring, item.point))));
    }
    const floor = Math.min(...rings.map(ring => footing(ring, ground))), front = frontOf(faces(rings[0]), spec.facing);
    const shells = (removed.length ? removed : [{ id: `jongno/${name}`, point }]).map(item => ({ ...item, baseY: floor, heightM: spec.height }));
    return [{ kind: jongnoBuildingKind, name, point, floor, axis: [front.nx, front.nz], rings, shells, removed: removed.map(({ id }) => id) }];
  });
}

/** Each named building in its own geometry, with the shared parts material: one out of sight is not drawn. */
export function* jongnoBuildingSteps(group, plans, ground, material) {
  for (const plan of plans) {
    const spec = buildings[plan.name], parts = Parts.streamed();
    yield;
    const draft = new PartsDraft(parts);
    const steps = spec.draw(draft, { rings: plan.rings, floor: plan.floor, top: plan.floor + spec.height, ground, spec });
    if (steps?.next) yield* steps;
    yield;
    yield* draft.steps();
    yield;
    const mesh = new THREE.Mesh(yield* parts.buildSteps(), material);
    mesh.name = 'Jongno named buildings';
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
}

export { flat, glass, grid, metal, stone };
