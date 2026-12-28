// 정본: [2D 지도와 핀](../../../design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀)
// 2D 지도를 끌어 다른 구역으로 갔을 때 세울 그 구역의 장소. 보이는 구역의 장소 목록만 받는다. DOM을 부르지 않는다.
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import { validateManifest } from './contract.js';
import { fetchChecked, fetchLayer, readJson, sha256 } from './load-scene.js';

/** 이름이 같고 이 거리(m) 안에 있으면 같은 곳이다. live-places.js 와 같다. 원본 번호(`ref`)는 두 도시에서 겹칠 수 있어 `known` 안에서만 같은 곳으로 본다. */
const near = 60, known = 400;
/** 화면 밖 이만큼(m)까지의 구역을 미리 받는다. */
const ahead = 800, lanes = 2, rest = 8000;

export function samePlace(a, b) {
  const away = Math.hypot(a.point[0] - b.point[0], a.point[1] - b.point[1]);
  return Boolean(a.ref && a.ref === b.ref && away < known) || a.title === b.title && away < near;
}

/** 구역의 장소 목록만 해시를 맞춰 받는다. 좌표는 그 구역의 원점에서 잰 것이다. */
export async function loadPlaces(base, id, { fetcher = fetchAgain, signal, hash = sha256 } = {}) {
  const at = base + 'data/' + id + '/', manifest = validateManifest(readJson(await fetchChecked(at + 'manifest.json', fetcher, signal, 80_000)));
  if (manifest.id !== id) throw new Error('다른 구역의 장면입니다.');
  const file = manifest.layers.places, bytes = await fetchLayer(at + file.file, fetcher, signal, file.bytes);
  if (bytes.byteLength !== file.bytes || await hash(bytes) !== file.sha256) throw new Error('장면 레이어의 해시가 인계본과 다릅니다.');
  const layer = readJson(bytes);
  if (layer.schemaVersion !== 1 || layer.layer !== 'places') throw new Error('다른 종류의 장면 레이어입니다.');
  return layer.data.landmarks.filter(({ point }) => point);
}

/** 여러 구역이 함께 싣는 장소를 하나로 줄인다. 앞 구역의 것이 남는다. 이름이 같은 다른 곳은 `twin` 으로 표시한다.
 * `groups` 는 `{ city, region, title, shift, places }` 의 목록이다. */
export function pinsOf(groups) {
  const pins = [], named = new Map();
  for (const { city, region, title, shift: [dx, dz], places } of groups) for (const place of places) {
    const pin = { ...place, id: [city, region, place.id].join('/'), point: [place.point[0] + dx, place.point[1] + dz], from: { city, region, id: place.id, title } };
    if (pins.some(other => samePlace(pin, other))) continue;
    pins.push(pin);
    named.set(pin.title, (named.get(pin.title) ?? 0) + 1);
  }
  for (const pin of pins) pin.twin = named.get(pin.title) > 1;
  return pins;
}

/** 이은 도시들의 구역 장소. `load(도시, 구역)` 이 받아 오고, 새로 오면 `changed()` 를 부른다. */
export function regionPins({ load, changed = () => {}, now = () => performance.now() }) {
  const held = new Map(), asking = new Set(), resting = new Map();
  let regions = [], base, pins = [], stopped = false;
  const key = ({ city, region }) => city + '/' + region;

  /** 도시의 구역마다 지도 위의 상자를 잰다. 틀이 바뀔 때만 다시 잰다. */
  function measure({ frame, index }, cities) {
    base = frame;
    regions = cities.flatMap(({ id: city, regions: list }) => list.filter(({ id }) => Object.hasOwn(index.regions, id)).map(({ id, title, bbox: [west, south, east, north] }) => {
      const corners = [[west, south], [west, north], [east, south], [east, north]].map(([longitude, latitude]) => frame.point(longitude, latitude)), xs = corners.map(([x]) => x), zs = corners.map(([, z]) => z);
      return { city, region: id, title, shift: frame.shift(id), box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] };
    }));
    gather();
  }
  const gather = () => { pins = pinsOf(regions.filter(item => held.has(key(item))).map(item => ({ ...item, places: held.get(key(item)) }))); };
  async function ask(item) {
    const name = key(item);
    asking.add(name);
    try {
      const found = await load(item.city, item.region);
      if (stopped) return;
      held.set(name, found);
      gather();
      changed();
    } catch (error) {
      if (stopped) return;
      console.error(error);
      resting.set(name, now() + rest);
    } finally { asking.delete(name); }
  }
  return {
    get pins() { return pins; },
    /** 화면에 보이는 상자 [서, 북, 동, 남](m)에 닿는 구역의 장소를 받는다. 받지 못한 구역은 쉬었다가 다시 받는다. */
    look(land, cities, [west, north, east, south]) {
      if (base !== land.frame) measure(land, cities);
      for (const item of regions) {
        if (asking.size >= lanes) return;
        const [w, n, e, s] = item.box, name = key(item);
        if (held.has(name) || asking.has(name) || resting.get(name) > now() || w > east + ahead || e < west - ahead || n > south + ahead || s < north - ahead) continue;
        ask(item);
      }
    },
    stop() { stopped = true; },
  };
}
