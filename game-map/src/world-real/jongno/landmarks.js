// 정본: [종로·광화문 랜드마크](../../../../design/JONGNO-LANDMARKS-CANON.md)
import outlines from './outlines.json' with { type: 'json' };
import { assembleJongnoBuildings, buildingPlans, jongnoBuildingKind } from './buildings.js';
import { fountainFloor, haechi, palaceWall, squareLife, instruments, sejong, spring, turtleShip, woldae, yiSunsin } from './plaza.js';

// 종로·광화문's own models: the named buildings and the fixtures of 광화문광장. They stand where OpenStreetMap puts them
// (outlines.json, extract 2026-12-11) and need no rows in the city's landmark list. Display sizes: JONGNO-LANDMARKS-CANON.
export const jongnoFixtureKind = '종로시설';
export { jongnoBuildingKind };
export const jongnoKinds = [jongnoBuildingKind, jongnoFixtureKind];

const point = id => outlines[id].point;
const unit = ([x, z]) => { const length = Math.hypot(x, z); return [x / length, z / length]; };
// The two 해치 stand at the front corners of the terrace; the terrace runs north from the line between them to the gate.
const haechiPair = ['n9916485320', 'n9916485321'];
const fixtures = [
  { thing: '해치', name: '광화문 해치상(서)', at: () => point(haechiPair[0]), draw: haechi },
  { thing: '해치', name: '광화문 해치상(동)', at: () => point(haechiPair[1]), draw: haechi },
  { thing: '월대', name: '광화문 월대', at: () => point('n11265948889'), draw: woldae },
  { thing: '분수', name: '광화문광장 12·23분수', ring: 'r5672804', draw: fountainFloor },
  // 세종대왕상 OSM n3841809527 and 이순신장군상 n2653074012: the instruments stand 13 m south of the king, the ship 9 m south of the admiral (표현값).
  { thing: '과학기구', name: '세종대왕상 앞 혼천의·측우기·앙부일구', at: () => point('n3841809527'), south: 13, draw: instruments },
  { thing: '거북선', name: '이순신장군상 앞 거북선', at: () => point('n2653074012'), south: 9.5, draw: turtleShip },
];

/** Whether a tile holds anything of 종로·광화문's own. */
export function jongnoHere(manifest, local) {
  const [west, north, east, south] = manifest.focus ?? manifest.bounds;
  const holds = (x, z) => x > west && x < east && z > north && z < south;
  return { holds, any: Object.values(outlines).some(item => holds(...local(...(item.point ?? item.ring[0])))) };
}

/** Plans of the fixtures and named buildings inside a tile. `local` turns longitude and latitude into the tile's x and z. */
export function jongnoPlans(data, ground, local) {
  const { holds } = jongnoHere(data.manifest, local);
  const [a, b] = haechiPair.map(id => local(...point(id))), across = unit([b[0] - a[0], b[1] - a[1]]), front = [across[1], -across[0]];
  const south = front[1] > 0 ? front : front.map(v => -v);
  const own = fixtures.flatMap(fixture => {
    let at, ring;
    if (fixture.ring) {
      ring = outlines[fixture.ring].ring.map(([lon, lat]) => local(lon, lat));
      at = ring.slice(0, -1).reduce(([sx, sz], [x, z], _, all) => [sx + x / (all.length), sz + z / (all.length)], [0, 0]);
      ring = ring.map(([x, z]) => [x - at[0], z - at[1]]);
    } else {
      at = local(...fixture.at());
      if (fixture.south) at = [at[0], at[1] + fixture.south];
    }
    if (!holds(...at)) return [];
    // The terrace's middle lies half its length north of the 해치 line.
    if (fixture.thing === '월대') at = [(a[0] + b[0]) / 2 - south[0] * 24.35, (a[1] + b[1]) / 2 - south[1] * 24.35];
    return [{ kind: jongnoFixtureKind, name: fixture.name, thing: fixture.thing, point: at, floor: ground(...at), axis: ring ? undefined : south, ring, draw: fixture.draw }];
  });
  // Life on 광화문광장 (OSM r5672803) and 청계광장 (a 40 m by 26 m square east of the spring, 표현값): people, planters, benches, bands.
  const square = outlines.r5672803.ring.map(([lon, lat]) => local(lon, lat)), middleOf = ring => ring.slice(0, -1).reduce(([sx, sz], [x, z], _, all) => [sx + x / all.length, sz + z / all.length], [0, 0]);
  const squareAt = middleOf(square);
  if (holds(...squareAt)) {
    const rel = ([x, z]) => [x - squareAt[0], z - squareAt[1]], keep = [[...rel(local(...point('n3841809527'))), 9], [...rel(local(...point('n3841809527'))).map((v, i) => i ? v + 13 : v), 7], [...rel(local(...point('n2653074012'))), 8], [...rel(local(...point('n2653074012'))).map((v, i) => i ? v + 9.5 : v), 5], [...rel(middleOf(outlines.r5672804.ring.map(([lon, lat]) => local(lon, lat)))), 12]];
    own.push({ kind: jongnoFixtureKind, name: '광화문광장', thing: '광장', point: squareAt, floor: ground(...squareAt), ring: square.map(rel), keep, people: 45, seed: 11, draw: squareLife });
  }
  const springAt = local(...point('n3806620356')), cheonggye = [[-8, -13], [32, -13], [32, 13], [-8, 13], [-8, -13]];
  if (holds(...springAt)) own.push({ kind: jongnoFixtureKind, name: '청계광장', thing: '광장', point: springAt, floor: ground(...springAt), ring: cheonggye, keep: [[0, 0, 6]], people: 18, seed: 5, draw: squareLife });
  // 경복궁's walls either side of 광화문 (OSM city_wall ways within 300 m of the gate) are white plaster on a stone foot under tiles.
  const gate = local(...outlines.w170199440.ring[0]), walls = data.street.fences.filter(({ role, path }) => role === 'city_wall' && path.some(([x, z]) => Math.hypot(x - gate[0], z - gate[1]) < 300));
  if (walls.length && holds(...gate)) {
    const floor = ground(...gate), paths = walls.map(({ path }) => path);
    // OSM's wall west of the gate stops 30 m past the gate's outline; the photograph from 세종대로 (Huntsmanleader CC0) shows it running on
    // to the edge of the picture. It is drawn on along its own line to 76 m, short of the road that crosses that line at 78 m (표현값).
    const west = paths.map(path => [path, path.reduce((low, point) => point[0] < low[0] ? point : low)]).sort((a, b) => a[1][0] - b[1][0])[0];
    if (west && west[1][0] < gate[0]) {
      const [path, end] = west, other = path[path.indexOf(end) === 0 ? 1 : path.length - 2], way = unit([end[0] - other[0], end[1] - other[1]]), more = 76 - (gate[0] - end[0]);
      if (more > 1) paths.push([end, [end[0] + way[0] * more, end[1] + way[1] * more]]);
    }
    own.push({ kind: jongnoFixtureKind, name: '경복궁 궁장', thing: '궁장', point: gate, floor, paths: paths.map(path => path.map(([x, z]) => [x - gate[0], ground(x, z) - floor, z - gate[1]])), draw: palaceWall });
  }
  return [...own, ...buildingPlans(local, ground, data.structures.buildings, holds)];
}

export function drawJongnoFixture(parts, plan) {
  if (plan.thing === '광장') plan.draw(parts, plan.ring, plan.keep, { people: plan.people, seed: plan.seed });
  else if (plan.paths) plan.draw(parts, plan.paths);
  else if (plan.ring) plan.draw(parts, plan.ring);
  else plan.draw(parts);
}

/** The statues and the spring of the city's landmark list that 종로·광화문 draws itself. */
const figures = { 세종대왕상: sejong, 이순신장군상: yiSunsin, 스프링: spring };
export const jongnoFigure = name => figures[name];

export { assembleJongnoBuildings };

// How the camera arrives at each: what must fill the picture and from how far.
const framing = {
  해치: { small: true, reach: 14, ideal: 7, wide: 16, target: [0, 1.6, 0], shown: [[0, 2.6, .9], [-.8, .4, 0], [.8, .4, 0]], away: [5, 7, 9], up: [1.2, 1.8, 2.6] },
  월대: { reach: 70, ideal: 55, wide: 90, target: [0, 3, 0], shown: [[0, 1, 26], [-15, 1, 0], [15, 1, 0]], away: [45, 55, 70], up: [4, 7, 12] },
  광장: { reach: 60, ideal: 30, wide: 60, target: [0, 1.5, 0], shown: [[0, 2, 0], [-12, 1, 0], [12, 1, 0]], away: [20, 28, 36], up: [3, 6, 10] },
  궁장: { reach: 40, ideal: 30, wide: 60, target: [0, 3, 0], shown: [[0, 5, 0], [-20, 2, 0], [20, 2, 0]], away: [30, 40, 55], up: [1.6, 3, 6] },
  분수: { reach: 50, ideal: 30, wide: 60, target: [0, 6, 0], shown: [[0, 16, 0], [-9, 0, 0], [9, 0, 0]], away: [24, 30, 38], up: [3, 5, 8] },
  과학기구: { small: true, reach: 20, ideal: 11, wide: 22, target: [0, 1.4, 0], shown: [[0, 2.6, 0], [-5.2, .5, 0], [5.2, .5, 0]], away: [8, 11, 14], up: [1.6, 2.4, 3.4] },
  거북선: { small: true, reach: 16, ideal: 9, wide: 18, target: [0, 1.2, 0], shown: [[0, 1.9, 2.8], [-1.3, .4, 0], [1.3, .4, -2.6]], away: [6, 9, 12], up: [1.4, 2.2, 3.2] },
  [jongnoBuildingKind]: { reach: 160, ideal: 130, wide: 240, target: [0, 30, 0], shown: [[0, 80, 0], [-30, 4, 0], [30, 4, 0]], away: [110, 140, 180], up: [10, 18, 30] },
};
const figureFraming = {
  세종대왕상: { reach: 45, ideal: 24, wide: 60, target: [0, 6.2, 0], shown: [[0, 10.4, 0], [-5.5, 1, 0], [5.5, 1, 0]], away: [20, 25, 31], up: [2.5, 4, 6] },
  이순신장군상: { reach: 60, ideal: 28, wide: 60, target: [0, 9.5, 0], shown: [[0, 17, 0], [-3.9, 1, 0], [3.9, 1, 0]], away: [36, 44, 54], up: [3, 6, 10] },
  스프링: { reach: 50, ideal: 28, wide: 60, target: [0, 9, 0], shown: [[0, 20, 0], [-4.8, .3, 0], [4.8, .3, 0]], away: [30, 37, 45], up: [2, 4, 7] },
};
export function jongnoFraming({ kind, thing, name }) {
  if (kind === jongnoBuildingKind && name === '대학로예술극장') {
    return { reach: 70, ideal: 45, wide: 100, target: [0, 0, 14], shown: [[0, 0, 28], [-12, 0, 6], [12, 0, 6]], away: [56, 64, 72], up: [6, 12, 18] };
  }
  // The mission point is 159 m south of the square's centre. Look north along the plaza.
  if (kind === jongnoFixtureKind && name === '광화문광장') {
    return { reach: 180, ideal: 0, wide: 4, target: [14, 0, 4], shown: [[0, 0, 10], [-20, 0, 1], [20, 0, 1]], away: [64, 72, 82], up: [12, 15, 19] };
  }
  return kind === jongnoFixtureKind ? framing[thing] : kind === jongnoBuildingKind ? framing[kind] : figureFraming[name];
}
