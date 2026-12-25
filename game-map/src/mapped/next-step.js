import { groundSampler } from './spatial.js';
import { scenePoint } from './live-places.js';
import { say, written } from '../shared/copy/index.js';

/** What the participant does next, in the course the map was opened from. Without a game server the page keeps its link to the first screen.
 * The course's name shows on its own line above the link; the panel's title keeps naming the region the map shows. */
export async function nextStep(link, course, fetcher = fetch) {
  let next = {};
  try {
    const run = new URLSearchParams(globalThis.location?.search).get('run');
    const response = await fetcher('/api/me/next' + (run ? '?run=' + encodeURIComponent(run) : ''), { signal: AbortSignal.timeout(2500) });
    if (response.ok) next = await response.json();
  } catch { /* Opened without the game server, or offline. */ }
  if (next.href) {
    link.href = next.href;
    written(link, at => { at.textContent = say(next.label); });
    course.textContent = next.title;
    course.hidden = !next.title;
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
