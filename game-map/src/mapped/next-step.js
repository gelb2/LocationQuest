import { groundSampler } from './spatial.js';
import { scenePoint } from './live-places.js';

/** What the participant does next, in the course the map was opened from. Without a game server the page keeps its link to the first screen. */
export async function nextStep(link, title, fetcher = fetch) {
  let next = {};
  try {
    const run = new URLSearchParams(globalThis.location?.search).get('run');
    const response = await fetcher('/api/me/next' + (run ? '?run=' + encodeURIComponent(run) : ''), { signal: AbortSignal.timeout(2500) });
    if (response.ok) next = await response.json();
  } catch { /* Opened without the game server, or offline. */ }
  if (next.href) {
    link.href = next.href;
    link.textContent = next.label;
    title.textContent = next.title;
  }
  return next;
}

/** Photo points left in the course. Their names appear once the mission is accepted. On the map of tiles `tiles` places them as live-places.js does. */
export function addSpots(data, { spots = [] }, tiles) {
  const ground = groundSampler(data.elevation), [west, north, east, south] = data.manifest.focus ?? data.manifest.bounds;
  const project = tiles?.point ?? ((longitude, latitude) => scenePoint(data.manifest, longitude, latitude));
  const holds = tiles?.holds ?? ((x, z) => x > west && x < east && z > north && z < south);
  for (const [index, { latitude, longitude }] of spots.entries()) {
    const point = project(longitude, latitude), [x, z] = point;
    if (!holds(x, z)) continue;
    data.places.landmarks.push({ id: 'spot-' + index, title: '찾을 장소', point, baseY: ground(x, z), unnamed: true });
  }
}
