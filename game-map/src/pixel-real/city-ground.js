// 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
import { loadTileIndex } from '../mapped/load-tiles.js';
import { groundSampler, within } from '../mapped/spatial.js';
import { tileFrame } from '../mapped/tile-index.js';
import { touch } from '../world-real/picture-size.js';
import { cityBounds } from './city-world.js';

/** 페이지가 핀, 걷는 길과 카메라에 쓰는 땅 높이(해발). 작업 스레드가 든 조각의 땅을 읽고, 아직 받지 않은 자리는 구역의 땅, 그 밖은 조각의 수면 높이로 어림한다. */
export function cityGround(index, frame, { elevation, manifest }) {
  const held = new Map(), region = groundSampler(elevation), datum = elevation.datumM ?? 0;
  const known = (x, z) => held.get(frame.at(x, z))?.(x, z);
  return {
    datum, known,
    opened(id, grid) { held.set(id, groundSampler(grid)); },
    closed(id) { held.delete(id); },
    has: id => held.has(id),
    ground: (x, z) => known(x, z) ?? (within(manifest.bounds, [x, z]) ? region(x, z) + datum : index.tiles[frame.at(x, z)]?.waterY ?? 0),
  };
}

/** 도시 전체를 여는 데 드는 것. 목록을 받지 못하면 undefined 이고 지도는 구역 하나로 연다. */
export async function openCity(city, data, { base = new URL(import.meta.env.BASE_URL + city.path, document.baseURI).href, load = loadTileIndex, small = touch } = {}) {
  const region = data.manifest.id;
  try {
    const index = await load(base);
    if (!index.regions[region]) throw new Error('지도 조각 목록에 구역이 없습니다. ' + region);
    const frame = tileFrame(index, region);
    return { base, index, frame, region, id: city.id, keep: small ? 10 : 20, bounds: cityBounds(index, frame), ...cityGround(index, frame, data) };
  } catch (error) {
    console.error(error);
    return undefined;
  }
}
