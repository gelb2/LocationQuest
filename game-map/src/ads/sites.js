// 정본: [지상 광고판 자리](../../../SKY-ADS-CANON.md#지상-광고판-자리)
// 자리 파일(public/ads/seoul-ground-sites.json)의 짧은 줄을 자리 도구·지도·시험이 함께 쓰는 자리로 바꾼다. THREE 없는 계산이다.

/** 자리의 근거. 앞 넷은 자료에 있는 것, 뒤 셋은 규칙으로 정한 것이다. */
export const bases = Object.freeze({
  listed: '전광판·광고 시설로 확인된 자리',
  permit: '구청 옥상간판 허가 목록의 자리',
  fund: '기금조성 광고판 목록의 자리',
  map: '지도에 있는 정류장 광고 상자',
  store: '백화점마다 하나 두는 대형 전광판',
  place: '전광판이 있을 이름난 장소의 추론 자리',
  rule: '교차로·큰 길·빈 옥상 규칙으로 정한 자리',
});
export const inferred = basis => basis === 'store' || basis === 'place' || basis === 'rule';

const columns = ['kind', 'basis', 'source', 'x', 'y', 'z', 'facing', 'slope', 'w', 'h', 'building', 'vx', 'vz', 'from', 'to', 'rise', 'bed'];
const cut = (value, digits) => +value.toFixed(digits);

/** `sites`: { tile, kind, basis, source, at: [x, y, z], facing, slope, size: [w, h], building, view: [x, z], share }. `share`는 여러 벽을 감싼 전광판 조각이 그림에서 맡은 가로 몫 [왼쪽, 오른쪽]이다. `rise`와 `bed`는 바닥에 까는 천이 땅을 따라가는 값이다: 판 위쪽으로 1m 갈 때 오르는 높이와, 기운 평면에서 잰 아랫줄·가운뎃줄·윗줄의 높이 셋씩(m). 좌표는 조각 가운데에서 잰 m. 쉘터 면의 보는 자리는 앞 5m라 적지 않는다. */
export function packSites(sites) {
  const words = {}, tables = { kind: [], basis: [], source: [], building: [''] }, tiles = {};
  const word = (name, value) => { const table = tables[name], key = name + ' ' + value; return words[key] ??= value === '' ? 0 : table.push(value) - 1; };
  for (const { tile, kind, basis, source, at, facing, slope = 0, size, building = '', view, share, rise, bed } of sites) (tiles[tile] ??= []).push([
    word('kind', kind), word('basis', basis), word('source', source), cut(at[0], 2), cut(at[1], 2), cut(at[2], 2), cut(facing, 4), cut(slope, 3), cut(size[0], 2), cut(size[1], 2), word('building', building), ...(kind === 'shelter' ? [] : [cut(view[0], 1), cut(view[1], 1), ...(share ? [cut(share[0], 4), cut(share[1], 4)] : bed ? [0, 0, cut(rise, 4), ...bed.map(value => cut(value, 3))] : [])])]);
  return { columns, tables, tiles };
}

export function readSites(file) {
  const sites = [];
  for (const tile of Object.keys(file.tiles)) readTile(file, tile, sites);
  return sites;
}
/** 조각 하나의 자리를 `sites`에 더한다. 달리는 화면 뒤에서 읽을 때 조각마다 나눠 부른다. */
export function readTile({ tables, tiles }, tile, sites) {
  const rows = tiles[tile], count = {};
  for (const [kind, basis, source, x, y, z, facing, slope, w, h, building, vx, vz, from, to, rise, ...bed] of rows) {
    const name = tables.kind[kind], n = count[name] = (count[name] ?? -1) + 1;
    sites.push({ id: `${tile}/${name}/${n}`, tile, kind: name, basis: tables.basis[basis], source: tables.source[source], at: [x, y, z], facing, slope, size: [w, h], building: tables.building[building] || undefined, view: vx === undefined ? [x + Math.sin(facing) * 5, z + Math.cos(facing) * 5] : [vx, vz], ...(to && { share: [from, to] }), ...(bed.length && { rise, bed }) });
  }
}

/** 옥상과 광장 바닥에 까는 판. 판 앞쪽이 하늘을 본다. */
export const flat = kind => kind === 'roof-floor' || kind === 'plaza-cloth';
/** 애드벌룬의 천 아랫변에서 옥상까지(m). */
export const tether = 12;
/** 휘고 일렁이는 천으로 그리는 종류. */
export const isCloth = kind => kind === 'wall-cloth' || kind === 'plaza-cloth' || kind === 'balloon';
/** 앞 줄에 적힌 판의 뒷면이나 옆면. 몸체는 앞 판이 가지고, 부서질 때 함께 떨어진다. */
export const isFace = kind => kind.endsWith('-face');

/**
 * 판의 world 행렬(열 우선 16칸)을 `out`의 `start`부터 쓴다. 판 가운데가 원점, 판 앞쪽이 +z다.
 * 세운 판: 앞쪽 = (sin f, 0, cos f), 가로 축은 `slope`만큼 기운다(비탈의 정류장). 깐 판: 앞쪽 = 하늘, 판 위쪽 = −(sin f, 0, cos f)로 길에서 바로 읽힌다. 땅을 따라 `slope`(가로)와 `rise`(세로)만큼 기운다.
 */
export function poseOf({ at: [x, y, z], facing, slope = 0, rise = 0, kind }, dx = 0, dz = 0, out = new Float32Array(16), start = 0) {
  const s = Math.sin(facing), c = Math.cos(facing), down = flat(kind);
  out[start] = c; out[start + 1] = slope; out[start + 2] = -s; out[start + 3] = 0;
  out[start + 4] = down ? -s : 0; out[start + 5] = down ? rise : 1; out[start + 6] = down ? -c : 0; out[start + 7] = 0;
  const tilt = down ? Math.hypot(1, s * rise - c * slope, c * rise + s * slope) : 1;
  out[start + 8] = down ? (s * rise - c * slope) / tilt : s; out[start + 9] = down ? 1 / tilt : 0; out[start + 10] = down ? (c * rise + s * slope) / tilt : c; out[start + 11] = 0;
  out[start + 12] = x + dx; out[start + 13] = y; out[start + 14] = z + dz; out[start + 15] = 1;
  return out;
}
