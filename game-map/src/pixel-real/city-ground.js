// 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
import { joinCities } from '../mapped/city-join.js';
import { loadTileIndex } from '../mapped/load-tiles.js';
import { groundSampler, within } from '../mapped/spatial.js';
import { tileFrame } from '../mapped/tile-index.js';
import { touch } from '../world-real/picture-size.js';
import { roofHeight } from '../mapped/roof-grid.js';
import { cityBounds } from './city-world.js';

/** 이웃 도시의 목록을 기다리며 첫 그림을 미루는 가장 긴 시간과, 받지 못했을 때 다시 묻기까지 쉬는 시간(ms). */
const patience = 1500, rests = [5000, 20000, 60000];

/** 페이지가 핀, 걷는 길과 카메라에 쓰는 땅 높이(해발). 작업 스레드가 든 조각의 땅을 읽고, 아직 받지 않은 자리는 구역의 땅, 그 밖은 조각의 수면 높이로 어림한다.
 * `shift` 는 구역의 원점이 지도의 원점에서 떨어진 거리다. */
export function cityGround({ elevation, manifest }, [dx, dz] = [0, 0]) {
  const held = new Map(), region = groundSampler(elevation), datum = elevation.datumM ?? 0;
  const land = {
    datum,
    known: (x, z) => held.get(land.frame.at(x, z))?.height(x, z),
    surfaceAt(x, z) {
      const piece = held.get(land.frame.at(x, z));
      return piece ? Math.max(piece.height(x, z), roofHeight(piece.roofs, x, z, 'levels')) : land.ground(x, z);
    },
    topAt: (x, z) => roofHeight(held.get(land.frame.at(x, z))?.roofs, x, z),
    opened(id, grid) { held.set(id, { height: groundSampler(grid), roofs: grid.roofs }); },
    closed(id) { held.delete(id); },
    forget() { held.clear(); },
    has: id => held.has(id),
    ground: (x, z) => land.known(x, z) ?? (within(manifest.bounds, [x - dx, z - dz]) ? region(x - dx, z - dz) + datum : land.index.tiles[land.frame.at(x, z)]?.waterY ?? 0),
  };
  return land;
}

/** 도시 전체를 여는 데 드는 것. `opened` 는 원점으로 놓는 구역, `index` 는 이미 받은 조각 목록, `others` 는 이어 붙일 도시의 `{ id, base }` 다.
 * 이웃 도시는 잠깐만 기다리고, 늦게 오면 `joined()` 로 알린다. 앱에 없는 도시(404)는 다시 묻지 않는다.
 * 연 도시의 목록을 받지 못하면 undefined 이고 지도는 구역 하나로 연다. */
export async function openCity(city, data, { opened = data.manifest.id, index, others = [], base = new URL(import.meta.env.BASE_URL + city.path, document.baseURI).href, load = loadTileIndex, small = touch, wait = patience, again = rests } = {}) {
  let home, stopped = false, timer, wake;
  try {
    home = { id: city.id, base, index: index ?? await load(base) };
    if (!home.index.regions[opened]) throw new Error('지도 조각 목록에 구역이 없습니다. ' + opened);
  } catch (error) {
    console.error(error);
    return undefined;
  }
  const { manifest } = data, shift = manifest.id === opened ? [0, 0] : tileFrame(home.index, opened).shift(manifest.id), [west, north, east, south] = manifest.focus ?? manifest.bounds;
  const land = Object.assign(cityGround(data, shift), {
    region: opened, id: city.id, keep: small ? 10 : 20, shown: [west + shift[0], north + shift[1], east + shift[0], south + shift[1]],
    joined() {},
    /** 그 자리의 조각을 가진 도시. 연 도시에도 있는 자리는 연 도시다. */
    cityAt([x, z]) { const id = land.frame.at(x, z); return Object.hasOwn(home.index.tiles, id) ? home.id : land.ownerOf(id); },
    stop() { stopped = true; clearTimeout(timer); wake?.(); },
  });
  function join(cities) {
    const made = joinCities(cities), frame = tileFrame(made.index, opened);
    Object.assign(land, { cities, index: made.index, ownerOf: made.ownerOf, frame, bounds: cityBounds(made.index, frame) });
  }
  const pause = ms => new Promise(done => { wake = done; timer = setTimeout(done, ms); });
  async function neighbour(other) {
    for (const rest of [0, ...again]) {
      if (rest) await pause(rest);
      if (stopped) return undefined;
      try { return { id: other.id, base: other.base, index: await load(other.base) }; } catch (error) {
        console.warn('이웃 도시의 조각 목록을 받지 못했습니다. ' + other.id, error);
        if (error?.status === 404) return undefined;
      }
    }
    return undefined;
  }
  join([home]);
  let waiting = true;
  const coming = Promise.all(others.map(async other => {
    const found = await neighbour(other);
    if (!found || stopped) return;
    join([...land.cities, found]);
    if (!waiting) land.joined();
  }));
  if (others.length) {
    let late;
    await Promise.race([coming, new Promise(done => { late = setTimeout(done, wait); })]);
    clearTimeout(late);
  }
  waiting = false;
  return land;
}
