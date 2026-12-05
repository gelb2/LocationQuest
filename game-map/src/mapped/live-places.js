import { groundSampler } from './spatial.js';

/** WGS84 to the scene's EPSG:5186 metres. Within this map the error is about one centimetre. */
export function scenePoint({ originWgs84: [lon0, lat0] }, longitude, latitude) {
  const middle = (latitude + lat0) / 2 * Math.PI / 180;
  const north = (latitude - lat0) * (111132.954 - 559.822 * Math.cos(2 * middle) + 1.175 * Math.cos(4 * middle));
  const east = (longitude - lon0) * (111412.84 * Math.cos(middle) - 93.5 * Math.cos(3 * middle));
  const turn = (lon0 - 127) * Math.sin(middle) * Math.PI / 180;
  return [east * Math.cos(turn) - north * Math.sin(turn), -(east * Math.sin(turn) + north * Math.cos(turn))];
}

export function livePlaces(data, configuration) {
  const ground = groundSampler(data.elevation), [west, north, east, south] = data.manifest.focus ?? data.manifest.bounds;
  function put(place, longitude, latitude) {
    const [x, z] = scenePoint(data.manifest, longitude, latitude);
    if (!(x > west && x < east && z > north && z < south)) return false;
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

/** Marks the places the participant has finished. The page works the same without a session or a server. */
export async function addFinishedPlaces(data, fetcher = fetch) {
  let places = [];
  try {
    const response = await fetcher('/api/me/places', { signal: AbortSignal.timeout(2500) });
    if (response.ok) places = (await response.json()).places;
  } catch { /* Opened without the game server, or offline. */ }
  const ground = groundSampler(data.elevation), [west, north, east, south] = data.manifest.focus ?? data.manifest.bounds;
  for (const [index, { name, latitude, longitude }] of places.entries()) {
    const [x, z] = scenePoint(data.manifest, longitude, latitude);
    if (!(x > west && x < east && z > north && z < south)) continue;
    data.places.landmarks.push({ id: 'done-' + index, title: name, point: [x, z], baseY: ground(x, z), done: true });
  }
}
