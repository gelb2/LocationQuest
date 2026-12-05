import { groundSampler } from './spatial.js';

/** WGS84 to the scene's EPSG:5186 metres. Within this map the error is about one centimetre. */
export function scenePoint({ originWgs84: [lon0, lat0] }, longitude, latitude) {
  const middle = (latitude + lat0) / 2 * Math.PI / 180;
  const north = (latitude - lat0) * (111132.954 - 559.822 * Math.cos(2 * middle) + 1.175 * Math.cos(4 * middle));
  const east = (longitude - lon0) * (111412.84 * Math.cos(middle) - 93.5 * Math.cos(3 * middle));
  const turn = (lon0 - 127) * Math.sin(middle) * Math.PI / 180;
  return [east * Math.cos(turn) - north * Math.sin(turn), -(east * Math.sin(turn) + north * Math.cos(turn))];
}

/** Where a WGS84 position lies in the scene and whether it is on the map: inside the region's frame, or on the map of tiles
 * (`tiles` gives its `point` and `holds`) wherever a tile lies. */
function onMap(data, tiles) {
  if (tiles) return tiles;
  const [west, north, east, south] = data.manifest.focus ?? data.manifest.bounds;
  return { point: (longitude, latitude) => scenePoint(data.manifest, longitude, latitude), holds: (x, z) => x > west && x < east && z > north && z < south };
}

export function livePlaces(data, configuration, tiles) {
  const ground = groundSampler(data.elevation), { point, holds } = onMap(data, tiles);
  function put(place, longitude, latitude) {
    const [x, z] = point(longitude, latitude);
    if (!holds(x, z)) return false;
    place.point = [x, z];
    place.baseY = ground(x, z);
    return true;
  }
  const self = { id: 'self', title: '내 위치', live: true };
  const added = [self];
  const [latitude, longitude] = (configuration.get('spot') ?? '').split(',').map(Number);
  const mission = { id: 'mission', title: (configuration.get('name') ?? '').slice(0, 60) || '미션 장소' };
  const hasMission = Boolean(latitude && longitude) && put(mission, longitude, latitude);
  if (hasMission) added.unshift(mission);
  data.places.landmarks.unshift(...added);
  return { self, mission: hasMission ? mission : undefined, locate: coords => put(self, coords.longitude, coords.latitude) };
}

/** Marks the places the participant has finished. The page works the same without a session or a server.
 * The server answers one row for each finished mission, so a place with two missions, or a course opened again after the place
 * changed, comes more than once, each at the entrance its mission used. A name already marked within 60 m is the same place. */
export async function addFinishedPlaces(data, fetcher = fetch, tiles) {
  let places = [];
  try {
    const response = await fetcher('/api/me/places', { signal: AbortSignal.timeout(2500) });
    if (response.ok) places = (await response.json()).places;
  } catch { /* Opened without the game server, or offline. */ }
  const ground = groundSampler(data.elevation), { point, holds } = onMap(data, tiles);
  for (const [index, { name, latitude, longitude }] of places.entries()) {
    const [x, z] = point(longitude, latitude);
    if (!holds(x, z)) continue;
    if (data.places.landmarks.some(place => place.done && place.title === name && Math.hypot(place.point[0] - x, place.point[1] - z) < 60)) continue;
    data.places.landmarks.push({ id: 'done-' + index, title: name, point: [x, z], baseY: ground(x, z), done: true });
  }
}
