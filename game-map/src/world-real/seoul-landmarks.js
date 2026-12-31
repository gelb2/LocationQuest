import { namsanExhibit } from './namsan-exhibits.js';
// 정본: [촬영 지점의 모습](../../../design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습)
export { onSummitPlaza } from './namsan-summit.js';
import { drain } from './steps.js';
import * as THREE from 'three';
import { shotsIn } from '../mapped/shots.js';
import { boxOf } from '../mapped/area-index.js';
import { epsg5186 } from '../mapped/tile-index.js';
import { partsHash } from '../mapped/building-settings.js';
import { frameOf } from '../mapped/frame.js';
import { scenePoint } from '../mapped/live-places.js';
import { Parts } from './parts.js';
import { compactPartSteps } from './small-attributes.js';
import { assembleBongeunsa, bongeunsaKind, bongeunsaPlan, bongeunsaShells, jinyeomun, jinyeomunPlaque, mireuk } from './bongeunsa.js';
import { hanokFrame, hanokRoof } from './hanok.js';
import { assembleDongdaemunPlaza, ddpPaved } from './dongdaemun-plaza.js';
import { ddpPlan, ddpSteps } from './ddp.js';
import { gangnamBuildingSteps, civicKind, civicPlan, dosanGrave, dosanStatue } from './gangnam-landmarks.js';
import { dosanPlaza } from './gangnam/dosan.js';
import { drawHongdaeFixture, hongdaeFixtureKind, hongdaeFixturePlan, hongdaeFraming, hongdaeGateKind } from './hongdae-landmarks.js';
import { drawSamseongFixture, samseongKind, samseongPlan } from './samseong-landmarks.js';
import { assembleJamsil, jamsilKind, jamsilPlan } from './jamsil-landmarks.js';
import { assembleStadium, stadiumKind, stadiumPlan } from './stadiums.js';
import { lotteKind, lottePlan, lotteSteps } from './lotte-tower.js';
import { namsanBuildings } from './namsan-buildings.js';
import { summitPlan, summitSubject, drawSummit } from './namsan-summit.js';
import { crowd } from './scenery.js';
import { write } from './print-sheet.js';
import { marketBoards, marketPlan } from './dongdaemun-landmarks.js';
import { librarySubject } from './jongno/buildings/city-hall.js';
import { jongnoBuildingSteps, drawJongnoFixture, jongnoBuildingKind, jongnoFigure, jongnoFixtureKind, jongnoFraming, jongnoKinds, jongnoPlans } from './jongno/landmarks.js';

// Landmarks of Seoul's regions that have a model of their own: where they stand comes from geodata/cities/seoul/landmarks.json
// (OpenStreetMap and published coordinates). See TERRAIN-DATA-CANON for sources and display sizes.
const summitKinds = ['팔각정', '봉수대', '케이블카'];
export const kinds = [...summitKinds, '동상', '성당', '조형물', '구역사', '비석', '시장문', '거리입구', civicKind, '묘소', '디디피', hongdaeGateKind, hongdaeFixtureKind, bongeunsaKind, samseongKind, lotteKind, jamsilKind, stadiumKind];
const granite = ['#b9b4a8', '#aea99d', '#c3beb2'], bronze = '#5c4a32', dull = { rough: .9 };
// 남산 케이블카, OpenStreetMap way 61855801 (aerialway=cable_car): its lower and upper stations.
const cable = [[126.9840462, 37.5565905], [126.9872924, 37.5523732]];
// OSM w78503333 and w26658460: points along the street, ordered toward the entrance.
const entranceRoads = {
  '남대문시장 1번 출입구': [[126.9765574, 37.560026], [126.975967, 37.5599335]],
  남인사마당: [[126.9871718, 37.5714413], [126.9874249, 37.571179]],
  북인사마당: [[126.9834422, 37.575289], [126.9830871, 37.5754855]],
};
const entranceKind = kind => kind === '시장문' || kind === '거리입구';
const gateFace = '#343939', stoneFace = '#aea69a';
const dosanFigure = '도산 안창호 선생상';
// The final stretches of the OSM paths w608019617 and w608019615, toward the plaza and park entrance.
const dosanFronts = {
  [dosanFigure]: [[127.0354304, 37.5244566], [127.0356112, 37.5240802]],
  '안창호와 이혜련 묘소': [[127.0347423, 37.5247441], [127.0348601, 37.5244944]],
};
const localPoint = ({ anchor: [ox, oz] }) => (lon, lat) => {
  const [e, n] = epsg5186(lon, lat);
  return [e - 210240 - ox, 551040 - n - oz];
};

/** 설정이 이름한 전용 모형을 받아 둔 건물인가. */
const hasOwnModel = item => !!partsHash(item.settings) && !item.modelMissing;

export function seoulPlans(data, ground) {
  const local = localPoint(data.manifest);
  const station = data.manifest.namsanTower && data.structures.buildings.find(b => b.sourceId === 'gis_buildings/11140000070710');
  const church = data.manifest.namsanTower && namsanBuildings.후암교회.sources.map(id =>
    data.structures.buildings.find(b => b.sourceId === id));
  const huam = church && church.every(Boolean) && civicPlan({ kind: civicKind, name: '후암교회', point: church[0].point }, church);
  if (huam) {
    const [hall, wing, entrance] = huam.shells;
    hall.heightM = wing.heightM;
    wing.heightM = hall.baseY + 14 - wing.baseY;
    entrance.heightM = hall.baseY + 5.9 - entrance.baseY;
  }
  const centre = data.manifest.namsanTower && data.structures.buildings.find(b => b.sourceId === 'gis_buildings/11140000212740');
  const sports = centre && civicPlan({ kind: civicKind, name: '회현체육센터', point: centre.point }, [centre]);
  if (sports) {
    // AL_D010_11 shape 21274. The tile simplified a corner and rounded two vertices differently.
    const [ox, oz] = data.manifest.anchor;
    const ring = sports.shells[0].ring.slice();
    const local = (e, n) => [e - 210240 - ox, 551040 - n - oz];
    if (ring.length === 39 && Math.abs(ring[0][0] + ox + 11880.07) < .005) {
      ring[0] = ring[38] = local(198359.94, 550731.2);
      ring[18] = local(198388.84, 550735.78);
      ring.splice(14, 0, local(198387.05, 550745.27));
      sports.shells[0].ring = ring;
    }
  }
  const lower = station && civicPlan({ kind: civicKind, name: '남산케이블카 하부 승차동', point: station.point }, [station]);
  // VWorld AL_D010_11, shape 7071. Restore the west bend omitted by tile simplification.
  if (lower && station.ring.length === 21) {
    const [ox, oz] = data.manifest.anchor;
    const ring = lower.shells[0].ring.slice();
    const i = ring.findIndex(([a, b]) => Math.abs(a + ox + 11663.44) < .005 && Math.abs(b + oz - 259.44) < .005);
    if (i >= 0) ring.splice(i + 1, 0, [198576.21 - 210240 - ox, 551040 - 550781.84 - oz]);
    lower.shells[0].ring = ring;
  }
  const shots = shotsIn(data.manifest);
  const exhibits = data.manifest.namsanTower ? shots.filter(namsanExhibit).map(shot =>
    civicPlan({ ...shot, kind: civicKind, origin: shot.point, exhibit: true }, data.structures.buildings)) : [];
  return [lower, huam, sports, ...exhibits, ...jongnoPlans(data, ground, local), ...shots.filter(({ kind }) => kinds.includes(kind)).map(({ kind, name, thing, point: [x, z] }) => {
    const plan = { kind, name, thing, point: [x, z], floor: ground(x, z) };
    if (kind === lotteKind) return lottePlan(plan, data.structures.buildings, data.manifest);
    if (kind === jamsilKind) return jamsilPlan(plan, data.structures.buildings, local, ground, data.mobility.bridges.find(item => item.name === thing)?.deckY);
    if (kind === stadiumKind) return stadiumPlan(plan, data.structures.buildings);
    if (kind === bongeunsaKind) {
      const temple = bongeunsaPlan(plan, (lon, lat) => scenePoint(data.manifest, lon, lat), ground);
      if (!temple) return temple;
      const shells = bongeunsaShells(temple, data.structures.buildings);
      // 설정이 전용 모형을 이름한 전각은 그 모형만 선다. 겹친 다른 기록은 계속 가린다.
      return { ...temple, shells, modelled: shells.some(hasOwnModel) };
    }
    if (kind === civicKind && ['평화시장', '동대문종합시장', '광장시장'].includes(name)) return marketPlan(civicPlan(plan, data.structures.buildings), local, ground);
    if (kind === civicKind || kind === hongdaeGateKind) return civicPlan(plan, data.structures.buildings);
    if (kind === hongdaeFixtureKind) return hongdaeFixturePlan(plan, local, ground);
    if (kind === samseongKind) return samseongPlan(plan, local, ground, data.structures.buildings);
    if (kind === '디디피') return ddpPlan(plan, data.structures.buildings);
    if (Object.hasOwn(dosanFronts, name)) {
      const [[ax, az], [bx, bz]] = dosanFronts[name].map(([lon, lat]) => local(lon, lat));
      const ex = bx - ax, ez = bz - az, run = Math.hypot(ex, ez);
      plan.axis = [ex / run, ez / run];
    }
    if (entranceKind(kind)) {
      const [[ax, az], [bx, bz]] = entranceRoads[name].map(([lon, lat]) => local(lon, lat));
      const length = Math.hypot(bx - ax, bz - az), axis = [(bx - ax) / length, (bz - az) / length];
      // The south marker stands beside the street and faces across it.
      plan.axis = name === '남인사마당' ? [-axis[1], axis[0]] : axis;
    }
    if (kind === '성당' || kind === '구역사') {
      // The cathedral stands on its recorded outline: its nave along the outline's long side, the tower at its lower end.
      const own = data.structures.buildings.filter(item => item.ring).map(item => [Math.hypot(item.point[0] - x, item.point[1] - z), item]).sort((a, b) => a[0] - b[0])[0]?.[1];
      if (own) {
        const frame = frameOf(own.ring), [ux, uz] = frame.u, end = side => ground(frame.x + ux * frame.long * side, frame.z + uz * frame.long * side);
        // 설정이 전용 모형을 이름한 건물은 그 모형이 선다. 여기서는 촬영 지점의 자리만 준다. 그 모형을 못 받았으면 여기 모형이 선다.
        Object.assign(plan, { modelled: hasOwnModel(own), point: [frame.x, frame.z], long: frame.long, wide: frame.wide, axis: end(1) < end(-1) ? [-ux, -uz] : [ux, uz], floor: Math.min(end(1), end(-1)) });
      }
    }
    if (summitKinds.includes(kind)) return summitPlan(plan, data, ground, cable.map(([lon, lat]) => local(lon, lat)));
    return plan;
  })].filter(Boolean);
}

/** The buildings recorded where a landmark stands (팔각정's shelter outline): the model takes their place. */
export function standsIn(plans, buildings) {
  const inside = (ring, x, z) => { let hit = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, zi] = ring[i], [xj, zj] = ring[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) hit = !hit; } return hit; };
  // A ring's nearest edge: an outline drawn over an underground hall (세종이야기 under 세종대왕상) ends a step from the statue.
  const edge = (ring, x, z) => Math.min(...ring.slice(1).map(([bx, bz], at) => { const [ax, az] = ring[at], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); }));
  // 윤곽의 상자에서 3m 넘게 떨어진 건물은 변을 하나하나 재지 않는다. 광화문은 건물 천 채에 명소 열여섯이다.
  const beside = (ring, x, z) => { const box = boxOf({ ring }, 3); return x >= box[0] && x <= box[2] && z >= box[1] && z <= box[3]; };
  const under = ({ kind, name, point: [x, z], shells, removed, modelled }) => {
    if (modelled) return (shells ?? []).filter(item => !hasOwnModel(item)).map(item => item.id);
    if (kind === samseongKind || kind === '케이블카' || jongnoKinds.includes(kind)) return removed ?? [];
    if (shells) return shells.map(item => item.id);
    if (kind === hongdaeFixtureKind || entranceKind(kind) || Object.hasOwn(dosanFronts, name)) return [];
    return buildings.filter(item => item.ring && beside(item.ring, x, z) && (inside(item.ring, x, z) || edge(item.ring, x, z) < 3)).map(item => item.id);
  };
  return plans.flatMap(plan => {
    const ids = under(plan);
    // 건물 모형으로 선 명소는 선 자리의 기록을 적어 둔다. 전투가 그 모형을 잘라 무너뜨린다(battle/models.js).
    if (ids.length && buildingModels.has(plan.kind)) plan.stands = ids;
    return ids;
  });
}
/** 동상·기념비는 건물이 아니고, 삼성거리의 공사장 자리 기록은 지금 선 건물이 없다. */
const buildingModels = new Set(['성당', '구역사', '팔각정', '봉수대', '케이블카', bongeunsaKind, jamsilKind, stadiumKind]);
/** 모형에 마당·케이블이 함께 있어 건물 윤곽 안의 것만 무너뜨리는 명소. */
const widerModels = new Set(['팔각정', '케이블카']);

/** A statue on its pedestal: 세종대왕상 seated, 이순신장군상 standing in armour with his sword. Bronze on granite. */
function statue(parts, thing, name = '') {
  const seated = thing === '좌상', metal = { rough: .42, metal: .8 }, cast = (size, at, turn) => parts.box(size, at, bronze, { soft: .08, turn, ...metal });
  const round = (top, bottom, height, at, sides = 14) => parts.add(new THREE.CylinderGeometry(top, bottom, height, sides), at, bronze, metal);
  if (seated) {
    // 세종대왕상 (2009): the king seated 6.2 m tall on a stone base 4.2 m high, facing south (+z), a book in his left hand, the right
    // hand held out open, in a dragon robe and the winged cap (익선관).
    parts.box([9, 4.2, 7], [0, 2.1, 0], granite[2], { soft: .06, ...dull });
    parts.box([9.4, .35, 7.4], [0, 4.2 - .18, 0], granite[0], { soft: .04, ...dull });
    const b = 4.2;
    cast([4.4, 1.3, 3.0], [0, b + .65, -.4]);
    cast([4.0, 3.4, .5], [0, b + 2.4, -1.85]);
    for (const side of [-1, 1]) cast([.45, 1.6, 2.6], [side * 2.15, b + 1.8, -.5]);
    // The robe over the knees falls to the base.
    round(1.25, 1.75, 1.9, [0, b + .95, .55]);
    for (const side of [-1, 1]) cast([.95, .75, 2.1], [side * .62, b + 1.75, .55], [-.08, 0, 0]);
    // Body, shoulders and arms.
    round(1.0, 1.25, 2.2, [0, b + 3.0, -.45]);
    cast([2.6, .65, 1.3], [0, b + 3.95, -.45]);
    parts.bar([-1.15, b + 3.85, -.45], [-1.05, b + 2.55, .15], .36, bronze, { sides: 10, ...metal }).bar([-1.05, b + 2.55, .15], [-.45, b + 2.4, 1.0], .32, bronze, { sides: 10, ...metal });
    cast([.95, .18, 1.25], [-.45, b + 2.5, 1.15]);
    parts.bar([1.15, b + 3.85, -.45], [1.1, b + 2.6, .2], .36, bronze, { sides: 10, ...metal }).bar([1.1, b + 2.6, .2], [1.15, b + 2.75, 1.25], .32, bronze, { sides: 10, ...metal });
    cast([.36, .55, .22], [1.15, b + 2.95, 1.42]);
    // Head and the winged cap.
    parts.ball([.95, 1.15, 1.0], [0, b + 4.75, -.35], bronze, metal);
    round(.48, .52, .55, [0, b + 5.35, -.42]);
    parts.ball([.95, .5, .9], [0, b + 5.62, -.52], bronze, metal);
    for (const side of [-1, 1]) cast([.5, .55, .06], [side * .35, b + 5.85, -.95], [0, 0, side * .25]);
  } else {
    // 이순신장군상 (1968, 6.5 m on a base of 10.5 m) and 백범 김구 상: a standing figure in a long coat or armour, facing +z.
    parts.box([5.2, 3, 5.2], [0, 1.5, 0], granite[2], { soft: .06, ...dull });
    parts.box([3, 7.5, 3], [0, 3 + 3.75, 0], granite[0], { soft: .05, ...dull });
    const b = 10.5;
    cast([1.6, .4, 1.4], [0, b + .2, 0]);
    round(.55, .95, 2.6, [0, b + 1.7, 0]);
    round(.7, .6, 1.6, [0, b + 3.75, 0]);
    cast([1.75, .5, .9], [0, b + 4.45, 0]);
    for (const side of [-1, 1]) parts.bar([side * .82, b + 4.4, 0], [side * .9, b + 2.9, .25], .24, bronze, { sides: 10, ...metal });
    parts.ball([.62, .78, .66], [0, b + 5.15, 0], bronze, metal);
    // 이순신 holds his long sword upright before him; 김구 stands in a coat with empty hands.
    if (name.includes('이순신')) parts.bar([.95, b + 2.75, .4], [.95, b + .4, .55], .07, '#3a3226', { sides: 6, rough: .4, metal: .8 });
  }
}

/** 명동대성당: a red-brick Gothic nave with a steep slate roof and buttresses, and at its front the bell tower with its spire (45 m). */
function cathedral(parts, { long = 34, wide = 14 }) {
  const brick = '#8a4a36', dark = '#6f3a2a', slate = '#3f4447', stone = '#c9c1ad', l = long, w = Math.min(wide, 15), wall = 14;
  parts.box([w * 2 - 1, wall, l * 2 - 10], [0, wall / 2, 3], brick, { soft: .1, rough: .9 });
  for (let at = -l + 7; at < l; at += 4.2) for (const side of [-1, 1]) {
    parts.box([1.2, wall - 1, 1.4], [side * (w - .2), (wall - 1) / 2, at], dark, { soft: .08, rough: .9 });
    parts.box([.12, 5.5, 1.6], [side * (w - .45), 7.5, at + 2.1], '#2f3d4d', { soft: .02, rough: .2, metal: .4, glow: .8 });
  }
  // The roof: two steep planes meeting along the ridge.
  for (const side of [-1, 1]) parts.box([w * 1.25, .35, l * 2 - 9], [side * w * .43, wall + w * .52, 3.5], slate, { turn: [0, 0, side * -.95], soft: .05, rough: .8 });
  // The tower: square to 27 m in brick and stone bands, then the spire.
  const front = -l + 3;
  parts.box([8.6, 27, 8.6], [0, 13.5, front], brick, { soft: .1, rough: .9 });
  for (const y of [6, 12, 18, 24]) parts.box([8.9, .5, 8.9], [0, y, front], stone, { soft: .05, rough: .8 });
  parts.box([2.6, 5.4, .3], [0, 2.7, front - 4.4], '#3b2c22', { soft: .05, rough: .7 });
  parts.ball([2.4, 2.4, .2], [0, 15.5, front - 4.36], '#2f3d4d', { rough: .2, metal: .4, glow: 1.2 });
  parts.add(new THREE.ConeGeometry(4.6, 18, 8).rotateY(Math.PI / 8), [0, 27 + 9, front], slate, { rough: .7 });
  parts.bar([0, 45, front], [0, 48.5, front], .12, '#c9b06a', { sides: 6, rough: .4, metal: .8 });
  parts.box([1.6, .14, .14], [0, 47.6, front], '#c9b06a', { rough: .4, metal: .8 });
  for (const side of [-1, 1]) parts.add(new THREE.ConeGeometry(.9, 6, 6), [side * 4.6, 30, front - 4.4], slate, { rough: .7 });
}

/** 문화역서울284 (옛 서울역사, 1925): two storeys of red brick with stone bands and corners, a green copper dome over the middle
 * hall with four small turrets, on the recorded outline. */
function oldStation(parts, { long = 40, wide = 22 }) {
  const brick = '#9a4f37', stone = '#d7cdb5', copper = '#4f8a78', l = Math.min(long, 46), w = Math.min(wide, 24), h = 12;
  parts.box([w * 2, h, l * 2], [0, h / 2, 0], brick, { soft: .1, rough: .9 });
  for (const y of [.6, 5.6, h - .4]) parts.box([w * 2 + .3, .7, l * 2 + .3], [0, y, 0], stone, { soft: .05, rough: .8 });
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.box([2.2, h + .6, 2.2], [x * (w - .9), (h + .6) / 2, z * (l - .9)], stone, { soft: .05, rough: .8 });
  for (let at = -l + 3; at < l - 2; at += 3.2) for (const side of [-1, 1]) for (const y of [3, 8.6]) parts.box([.12, 2.6, 1.4], [side * (w + .02), y, at], '#2f3b44', { soft: .02, rough: .2, metal: .4, glow: .8 });
  parts.box([10, 6, 10], [0, h + 3, 0], brick, { soft: .1, rough: .9 });
  parts.add(new THREE.SphereGeometry(6.4, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), [0, h + 6, 0], copper, { rough: .5, metal: .4 });
  parts.bar([0, h + 12.2, 0], [0, h + 15, 0], .25, copper, { sides: 8, rough: .5, metal: .4 });
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.add(new THREE.SphereGeometry(1.6, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), [x * 5.2, h + 6, z * 5.2], copper, { rough: .5, metal: .4 });
}

/** 청계광장의 스프링(Claes Oldenburg, 20 m): a coiled cone of blue and red bands. */
function spring(parts) {
  parts.box([6, .6, 6], [0, .3, 0], '#9aa1a4', { soft: .05, rough: .6 });
  const turns = 9, points = 180;
  for (let at = 0; at < points; at++) {
    const a = at / points, b = (at + 1) / points, ring = t => [Math.cos(t * turns * Math.PI * 2) * (3.6 - t * 2.6), .6 + t * 19.4, Math.sin(t * turns * Math.PI * 2) * (3.6 - t * 2.6)];
    parts.bar(ring(a), ring(b), .32, at % 2 ? '#2a4f9c' : '#c23a2e', { sides: 8, rough: .35, metal: .3 });
  }
}

/** 안중근의사기념관 앞 유묵비: a dark granite slab 2.4 m tall on a low plinth, the calligraphy cut in a pale panel on its face. */
function stele(parts) {
  parts.box([1.9, .45, 1.1], [0, .225, 0], '#a9a49a', { soft: .04, rough: .85 });
  parts.box([1.3, 2.4, .38], [0, .45 + 1.2, 0], '#3b3d3f', { soft: .03, rough: .35 });
  parts.box([.9, 1.7, .02], [0, .45 + 1.25, .2], '#8c8f8e', { rough: .6 });
  for (let row = 0; row < 4; row++) parts.box([.1, 1.4, .025], [-.3 + row * .2, .45 + 1.25, .205], '#26282a', { rough: .5 });
}

function marketGate(parts) {
  const frame = '#383d3d', trim = '#9c7950', metal = { rough: .56, metal: .48 };
  for (const x of [-3.65, 3.65]) {
    parts.box([.7, .22, .78], [x, .11, 0], '#77746f', { soft: .05 });
    parts.box([.49, 4.6, .55], [x, 2.43, 0], frame, metal);
    parts.box([.055, 4.2, .022], [x, 2.43, .279], trim, metal);
  }
  parts.box([8, .98, .66], [0, 4.71, 0], frame, { ...metal, soft: .06 });
  parts.box([7.6, .66, .04], [0, 4.71, .34], gateFace);
  for (const y of [4.29, 5.13]) parts.box([7.9, .055, .035], [0, y, .35], trim, metal);
}

function southMarker(parts) {
  parts.box([.55, .51, .4], [0, .255, 0], '#878076', { ...dull, soft: .04 });
  parts.box([.53, .13, .4], [0, .51, 0], stoneFace, { ...dull, soft: .022, turn: [.16, 0, 0] });
}

function northBrush(parts) {
  const ink = '#242626', handle = '#332e2a', cast = { rough: .45, metal: .46 };
  parts.bar([0, -.09, 0], [0, .13, 0], 3.5, '#a7a49a', { sides: 48, ...dull });
  const stroke = new THREE.RingGeometry(2.74, 3.5, 56, 1, .55, Math.PI * 1.8).rotateX(-Math.PI / 2);
  parts.add(stroke, [0, .134, 0], ink, { rough: .64 });
  const tuft = new THREE.LatheGeometry([
    new THREE.Vector2(.035, 0), new THREE.Vector2(.18, .24), new THREE.Vector2(.33, .65),
    new THREE.Vector2(.38, 1.05), new THREE.Vector2(.29, 1.57), new THREE.Vector2(.18, 1.85),
  ], 26);
  const positions = tuft.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const bend = 1 - positions.getY(i) / 1.85;
    positions.setX(i, positions.getX(i) + .76 * bend * bend);
  }
  tuft.computeVertexNormals();
  parts.add(tuft, [2, .14, -.25], ink, cast);
  parts.bar([2, 1.92, -.25], [1.6, 6.9, -.65], .18, handle, { ...cast, end: .15, sides: 18 });
  parts.ball([.3, .2, .3], [1.6, 6.9, -.65], handle, cast);
}

export function seoulPrints(sheet, plans) {
  const boxes = new Map();
  for (const plan of plans) {
    const plaque = namsanBuildings[plan.name]?.plaque;
    if (plaque) {
      const { text, size, vertical, background, ink } = plaque;
      const box = sheet.add(...size.map(v => Math.round(64 * v / Math.min(...size))), (ctx, w, h) => {
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, w, h);
        if (vertical) [...text].forEach((letter, i) => write(ctx, letter, [0, h * i / text.length, w, h / text.length], ink));
        else write(ctx, text, [2, 0, w - 4, h], ink);
      });
      if (plan.name === '남산케이블카 하부 승차동') {
        const strip = sheet.add(660, 38, (ctx, w, h) => {
          ctx.fillStyle = background;
          ctx.fillRect(0, 0, w, h);
          write(ctx, 'NAM  SAN  CABLE  CAR', [4, 0, w - 8, h], ink);
        });
        boxes.set(plan, { many: [{ ...plaque, box }, { at: [1.4, 5.1, 10.9], run: [1, 0], size: [7.65, .44], box: strip }] });
      } else boxes.set(plan, { ...plaque, box });
    } else if (plan.kind === bongeunsaKind && plan.thing === jinyeomun) {
      const box = sheet.add(285, 78, (ctx, width, height) => {
        ctx.fillStyle = '#181c1a';
        ctx.fillRect(0, 0, width, height);
        write(ctx, '寺 恩 奉', [12, 5, width - 24, height - 10], '#f6eddc', 700);
      });
      boxes.set(plan, { ...jinyeomunPlaque(plan.wide), box });
    } else if (plan.kind === '시장문') {
      const box = sheet.add(608, 52, (ctx, width, height) => {
        ctx.fillStyle = gateFace;
        ctx.fillRect(0, 0, width, height);
        write(ctx, '남대문시장', [75, 2, 458, 45], '#f9efdb');
        write(ctx, `${plan.thing} GATE`, [8, 6, 105, 39], '#fff1d3');
      });
      boxes.set(plan, { at: [0, 4.71, .362], size: [7.6, .65], box });
    } else if (plan.marketWords) {
      boxes.set(plan, marketBoards(sheet, plan, write));
    } else if (plan.thing === '박자혜 산파 터') {
      const box = sheet.add(128, 64, (ctx, width, height) => {
        ctx.fillStyle = stoneFace;
        ctx.fillRect(0, 0, width, height);
        write(ctx, plan.thing, [4, 3, 120, 56], '#282723');
      });
      boxes.set(plan, { at: [0, .577, .01], size: [.48, .24], box, flat: true });
    }
  }
  return boxes;
}

export function civicLandmarks(plans) {
  return plans.filter(({ shells }) => shells);
}

export const assembleSeoulBuildings = (...args) => drain(seoulBuildingSteps(...args));

export function* seoulBuildingSteps(group, plans, manifest, ground, material) {
  const local = localPoint(manifest), start = group.children.length;
  for (const plan of plans) {
    const { kind } = plan, first = group.children.length;
    if (plan.modelled) continue;
    if (kind === civicKind || kind === hongdaeGateKind) yield* gangnamBuildingSteps(group, [plan], ground, local, material);
    else if (kind === '디디피') yield* ddpSteps(group, plan, ground, material);
    else if (kind === bongeunsaKind) assembleBongeunsa(group, plan, material, hanokRoof, hanokFrame);
    else if (kind === lotteKind) yield* lotteSteps(group, plan, ground, material);
    else if (kind === jamsilKind) assembleJamsil(group, plan, material);
    else if (kind === stadiumKind) assembleStadium(group, plan, material);
    else continue;
    // 인스턴스로 선 전각·경기장도 선 자리의 기록과 처음 놓은 자리를 적는다.
    if (plan.stands) for (const mesh of group.children.slice(first)) if (mesh.isInstancedMesh) {
      const placed = new THREE.Matrix4();
      mesh.getMatrixAt(0, placed);
      Object.assign(mesh.userData, { stands: plan.stands, placed, outline: plan.stands.length > 1 });
    }
    yield;
  }
  const compacted = new Set();
  for (const child of group.children.slice(start)) if (child.geometry && !compacted.has(child.geometry)) { compacted.add(child.geometry); yield* compactPartSteps(child.geometry); }
  const jongno = plans.filter(({ kind }) => kind === jongnoBuildingKind);
  if (jongno.length) yield* jongnoBuildingSteps(group, jongno, ground, material);
}

export function assembleSeoul(group, plans, ground, { solid, sheet, unlit, seoulBoards }) {
  assembleDongdaemunPlaza(group, plans, ground, solid);
  for (const plan of plans) {
    const board = seoulBoards?.get(plan);
    if (plan.modelled || plan.shells && !board) continue;
    const [x, z] = plan.point, range = plan.kind === '케이블카' || plan.kind === samseongKind && plan.thing === 'GBC' ? [0, 3000] : [0, 900];
    // A model with an axis turns its local front (+z) along it.
    const matrix = [plan.axis ? new THREE.Matrix4().makeRotationY(Math.atan2(plan.axis[0], plan.axis[1])).setPosition(x, plan.floor, z) : new THREE.Matrix4().makeTranslation(x, plan.floor, z)];
    // Use elevation in the summit mesh so the bus stop lamp at local y=2.44 stays below ground.
    const summit = summitKinds.includes(plan.kind);
    if (summit) matrix[0].setPosition(x, 0, z);
    if (!plan.shells) crowd(group, () => {
      const parts = new Parts();
      if (summit) drawSummit(parts, plan, ground);
      else if (plan.name === dosanFigure) dosanStatue(parts);
      else if (plan.kind === jongnoFixtureKind) drawJongnoFixture(parts, plan);
      else if (jongnoFigure(plan.name)) jongnoFigure(plan.name)(parts);
      else if (plan.kind === '동상') statue(parts, plan.thing, plan.name);
      else if (plan.kind === '묘소') dosanGrave(parts);
      else if (plan.kind === '성당') cathedral(parts, plan);
      else if (plan.kind === '조형물') spring(parts);
      else if (plan.kind === '비석') stele(parts);
      else if (plan.kind === '구역사') oldStation(parts, plan);
      else if (plan.kind === '시장문') marketGate(parts);
      else if (plan.kind === hongdaeFixtureKind) drawHongdaeFixture(parts, plan);
      else if (plan.kind === samseongKind) drawSamseongFixture(parts, plan);
      else if (plan.thing === '박자혜 산파 터') southMarker(parts);
      else if (plan.kind === '거리입구') northBrush(parts);
      const geometry = parts.build({ compact: true });
      return summit ? geometry.translate(0, plan.floor, 0) : geometry;
    }, solid, matrix, { range });
    // 거리 단계가 instanceMatrix 를 다시 채우므로 처음 놓은 자리를 따로 적는다.
    if (plan.stands) Object.assign(group.children.at(-1).userData, { stands: plan.stands, placed: matrix[0], outline: widerModels.has(plan.kind) });
    if (board) {
      const sign = () => {
        const quad = sheet.quads(board.many ?? [{ run: [1, 0], ...board }]);
        if (board.flat) quad.translate(0, -.577, 0).rotateX(.16).translate(0, .579, 0);
        return quad;
      };
      // A market's shop words run the length of a long building, so they show as far as the building does.
      crowd(group, sign, unlit, matrix, { range: [0, board.many ? 600 : 180], cast: false });
    }
  }
}

// How far a camera stands from each: the cathedral's spire stands 45 m, the cable runs 550 m.
const framing = {
  말춤: { target: [0, 2.4, 0], shown: [[0, 5.3, 0], [-4.15, .2, 0], [4.15, .2, 0]], away: [10, 13, 17], up: [2, 3, 4] },
  밀레니엄: { target: [0, .4, 0], shown: [[0, 1.7, 0], [-12, .1, 0], [12, .1, 0]], away: [19, 25, 34], up: [5, 8, 12] },
  GBC: { reach: 180, ideal: 220, wide: 430, target: [0, 2, 0], shown: [[0, 24, 0], [-110, 3, 0], [110, 3, 0]], away: [170, 220, 270], up: [35, 55, 85] },
  [jinyeomun]: { target: [0, 0, 4.8], shown: [[0, 0, 9.3], [-8.5, 4, 4], [8.5, 4, 4]], away: [23, 30, 38], up: [1.8, 3.4, 5] },
  [mireuk]: { reach: 58, ideal: 42, wide: 84, target: [0, 0, 11], shown: [[0, 0, 23], [-4.4, 1, 1.2], [4.4, 1, 1.2]], away: [34, 42, 52], up: [2, 4, 7] },
  [bongeunsaKind]: { target: [0, 0, 4], shown: [[0, 0, 9], [-8, 2, 3], [8, 2, 3]], away: [22, 29, 35], up: [2, 4, 6] },
  [hongdaeGateKind]: { reach: 85, ideal: 100, wide: 160, target: [0, 23, 0], shown: [[0, 56, 0], [-26, 14, 0], [26, 15, 0]], away: [80, 100, 125], up: [8, 14, 22] },
  [hongdaeFixtureKind]: { small: true, reach: 12, ideal: 5, wide: 12, target: [0, .45, 0], shown: [[0, .78, 0], [-.82, .46, 0], [.82, .46, 0]], away: [3.5, 5, 6.5], up: [1.3, 1.7, 2.4] },
  디디피: { reach: 180, ideal: 220, wide: 380, target: [0, 10, 0], shown: [[0, 20, -130], [-90, 8, 100], [90, 8, 80]], away: [160, 210, 260], up: [18, 44, 75] },
  [civicKind]: { target: [0, 7, 0], shown: [[0, 15, 0], [-15, 5, 0], [15, 5, 0]], away: [42, 55, 70], up: [6, 10, 16] },
  묘소: { target: [0, .7, 0], shown: [[0, 1.5, 0], [-2.85, 1.6, .95], [2.5, .1, 0]], away: [8, 11, 14], up: [2, 3, 4] },
  성당: { target: [0, 18, 0], shown: [[0, 45, 0], [-12, 10, 0], [12, 10, 0]], away: [70, 85, 100], up: [8, 14, 22] },
  구역사: { zoom: .82, ideal: 6, wide: 24, target: [0, 0, 12], shown: [[0, 26, 0], [-30, 16, 8], [30, 16, 8]], away: [65, 75, 85], up: [8, 12, 18] },
  시장문: { target: [0, 0, 2.6], shown: [[0, 0, 5.2], [-3.7, 0, 1], [3.7, 0, 1]], away: [11, 15, 19], up: [1.8, 2.6, 4] },
  '박자혜 산파 터': { small: true, target: [0, 0, .38], shown: [[0, 0, .58], [-.25, 0, .3], [.25, 0, .3]], away: [2.3, 3.1, 4], up: [1.1, 1.5, 1.8] },
  '일획을 긋다': { target: [0, 0, 3], shown: [[1.6, -.65, 7], [2.7, -.25, .2], [-3, 0, .14]], away: [11, 14, 17], up: [1.8, 2.6, 4] },
};
export function seoulSubjects(plans) {
  const subjects = plans.map(seoulSubject);
  // The city hall model owns both outlines. The library mission faces the clock tower on the second outline.
  const hall = plans.find(plan => plan.kind === jongnoBuildingKind && plan.name === '서울시청');
  if (hall) subjects.push(librarySubject(hall));
  return subjects;
}

function seoulSubject(plan) {
  const { name, point, kind, thing, axis } = plan;
  if (summitKinds.includes(kind)) return { kind, ...summitSubject(plan) };
  const theatre = namsanBuildings[name]?.camera;
  if (theatre) return { name, kind, point, origin: plan.origin, floor: plan.floor, toRoad: axis, reach: 86, sun: 30, narrow: 1.3, ...theatre };
  // The station's long walls run along local Z. The plaza is to the east.
  if (kind === '구역사') {
    const [dx, dz] = axis ?? [0, 1], side = dz < 0 ? -1 : 1;
    return { name, kind, point, floor: plan.floor, toRoad: [dz * side, -dx * side], reach: 80, sun: 30, narrow: 1.3, ...framing[kind] };
  }
  return {
    name, kind, point, toRoad: kind === samseongKind || jongnoKinds.includes(kind) ? axis ?? [0, 1] : entranceKind(kind) || kind === civicKind || kind === hongdaeGateKind || kind === hongdaeFixtureKind || kind === bongeunsaKind || Object.hasOwn(dosanFronts, name) ? axis : [0, 1], reach: 40, sun: 30, ideal: kind === '동상' ? 26 : 22, wide: 60, target: [0, 4, 0], shown: [[0, 6, 0], [-5, 3, 0], [5, 3, 0]], away: [16, 19, 24], up: [2, 3, 5], narrow: 1.3,
    ...(kind === samseongKind ? framing[thing] : kind === bongeunsaKind ? framing[thing] ?? framing[kind] : hongdaeFraming[thing?.split(':')[0] ?? name] ?? framing[kind === '거리입구' ? thing : kind]),
    ...jongnoFraming({ kind, thing, name }),
  };
}

/** Floors that landmark models pave, for the lawn grass to keep off. */
export function pavedFloors(plans) {
  const floors = [...plans.filter(plan => plan?.name === dosanFigure).map(dosanPlaza), ...ddpPaved(plans)];
  for (const plan of plans) {
    if (plan?.kind !== jongnoFixtureKind) continue;
    const [x, z] = plan.point;
    if (plan.thing === '광장' || plan.thing === '분수') {
      // Fixture polygons are relative to the model. Ground cover is in tile metres.
      floors.push({ ring: plan.ring.map(([u, v]) => [x + u, z + v]), holes: [] });
    } else if (plan.thing === '월대') {
      const [dx, dz] = plan.axis;
      const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([u, v]) =>
        [x + dz * u * 14.85 + dx * v * 24.35, z - dx * u * 14.85 + dz * v * 24.35]);
      floors.push({ ring, holes: [] });
    }
  }
  return floors;
}
