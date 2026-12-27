import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import districts from '../../geodata/cities/seoul/zone-names.json' with { type: 'json' };
import { visitOrder } from './navigation-stops.js';
import { placeName } from '../shared/copy/index.js';
import { fetchLayer, readJson } from '../mapped/load-scene.js';

// 지점은 지역 명소·답사 목록 또는 지도 조각의 같은 이름을 가진 시설에서 가져왔다.
const seoul = [
  ['남산타워', 'tower', 37.551317, 126.988232], ['63빌딩', 'tower', 37.519404, 126.937606],
  ['롯데월드타워', 'tower', 37.512554, 127.102679], ['광화문', 'gate', 37.575944, 126.976815],
  ['국회의사당', 'gate', -17474, 3395], ['서울역', 'station', 37.555915, 126.971632],
  ['홍대입구', 'station', 37.557325, 126.923668], ['강남역', 'station', 37.496958, 127.027797],
  ['고척돔', 'stadium', -21997, 6728], ['상암월드컵경기장', 'stadium', -19470, -781],
  ['DDP', 'hall', 37.566873, 127.009713], ['잠실종합운동장', 'stadium', -3755, 5347],
  ['숭례문', 'gate', 37.560058, 126.975281], ['명동대성당', 'hall', 37.563177, 126.987392],
  ['올림픽공원', 'park', 37.521247, 127.117022], ['노들섬', 'park', 37.51775, 126.958042],
  ['여의도공원', 'park', 37.523667, 126.9203], ['뚝섬 자벌레', 'hall', 37.530332, 127.065391],
  ['보신각', 'gate', 37.569736, 126.983359],
];
const gwangju = [
  ['광주시청', 'gate', 12521, 14312], ['경기광주역', 'station', 12090, 17732],
  ['곤지암역', 'station', 37.350256, 127.346458], ['경안천습지생태공원', 'park', 37.458988, 127.303860],
  ['금개구리 생태학습공원', 'park', 37.458575, 127.304894], ['경안소공원', 'park', 37.412191, 127.254373],
  ['남한산성면 행정복지센터', 'gate', 37.463327, 127.244649], ['곤지암역세권 역사공원', 'park', 37.352016, 127.342096],
];

export function mapPlaces(city, frame, grid) {
  const labels = [], inSeoul = city.id === 'seoul';
  for (const [name, kind, lat, lon] of inSeoul ? seoul : gwangju) {
    const [x, z] = Math.abs(lat) > 90 ? [lat + grid[0], lon + grid[1]] : frame.point(lon, lat);
    labels.push({ name, kind, x, z });
  }
  for (const { id, bbox } of city.regions) {
    if (!inSeoul || !Object.hasOwn(districts, id)) continue;
    const [w, s, e, n] = bbox, [x, z] = frame.point((w + e) / 2, (s + n) / 2);
    labels.push({ name: districts[id], kind: 'district', x, z, span: Math.sqrt((e - w) * (n - s)) * 96_000 });
  }
  const [x, z] = inSeoul ? frame.point(126.955, 37.5235) : frame.shift('gyeongan');
  labels.unshift({ name: inSeoul ? '한강' : '경안천', kind: 'river', x, z });
  return labels;
}

export async function mapRoads(base, grid, signal) {
  const { roads, bridges } = readJson(await fetchLayer(base + 'navigation/map-roads.json', fetchAgain, signal, 3_000_000));
  const paths = new Path2D();
  const [x, z] = grid;
  for (const line of roads) {
    paths.moveTo(line[0] + x, line[1] + z);
    for (let i = 2; i < line.length; i += 2) paths.lineTo(line[i] + x, line[i + 1] + z);
  }
  const minimum = base.includes('/seoul/') ? 250 : 85;
  return {
    paths,
    bridges: bridges.filter(row => row[3] >= minimum).map(([name, a, b, span]) => ({ name, x: x + a, z: z + b, span, kind: 'bridge' })),
  };
}

/** `room` 은 갈 곳의 양옆, 위, 아래에 남기는 자리(px)다. */
export function fitMap(bounds, grid, width, height, tank, goal, stops = [], [side, over, under] = [50, 50, 50]) {
  const [left, top, right, bottom] = bounds;
  const fit = Math.min(Math.max(1, width - 16) / (right - left), Math.max(1, height - 16) / (bottom - top));
  if (!goal) return [fit, fit, (left + right) / 2 + grid[0], (top + bottom) / 2 + grid[1]];
  let west = Math.min(tank.x, goal[0]), east = Math.max(tank.x, goal[0]);
  let north = Math.min(tank.z, goal[1]), south = Math.max(tank.z, goal[1]);
  for (const { at: [a, b] } of stops) {
    west = Math.min(west, a); east = Math.max(east, a);
    north = Math.min(north, b); south = Math.max(south, b);
  }
  const scale = Math.min(fit * 10, Math.max(1, width - side * 2) / Math.max(1, east - west),
    Math.max(1, height - over - under) / Math.max(1, south - north));
  return [fit, scale, (west + east) / 2, (north + south) / 2 - (over - under) / 2 / scale];
}

/** 지금 있는 곳에서 갈 곳까지 한 줄로 잇는다. 첫 경유지에 서 있으면 그 이름은 한 번만 적는다. */
export function mapItinerary(here, pins, name, total, chronological = false) {
  const places = (chronological ? pins : visitOrder(pins)).map(stop => stop.id ? stop.name : name(...stop.at) || stop.name).filter(Boolean);
  if (here && placeName(here) !== placeName(places[0] ?? '')) places.unshift(here);
  return places.map(placeName).join(' → ') + (Number.isFinite(total) ? ' ' + (total / 1000).toFixed(1) + 'km' : '');
}
