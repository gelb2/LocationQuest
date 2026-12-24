import { modelKinds, subjectName } from './subject-name.js';
import { scenePoint } from './live-places.js';
import courseRows from './shots.json' with { type: 'json' };
import seoulRows from '../../geodata/cities/seoul/landmarks.json' with { type: 'json' };
import namsanRows from '../../geodata/cities/seoul/landmarks/namsan.json' with { type: 'json' };
import jongnoRows from '../../geodata/cities/seoul/landmarks/jongno.json' with { type: 'json' };
import gangnamRows from '../../geodata/cities/seoul/landmarks/gangnam.json' with { type: 'json' };
import dongdaemunRows from '../../geodata/cities/seoul/landmarks/dongdaemun.json' with { type: 'json' };
import hongdaeRows from '../../geodata/cities/seoul/landmarks/hongdae.json' with { type: 'json' };
import samseongRows from '../../geodata/cities/seoul/landmarks/samseong.json' with { type: 'json' };
import jamsilRows from '../../geodata/cities/seoul/landmarks/jamsil.json' with { type: 'json' };
import stadiumRows from '../../geodata/cities/seoul/landmarks/stadiums.json' with { type: 'json' };

// The places Gwangju's courses photograph, and the landmarks and park fixtures of Seoul's regions (tools/geography/seoul_landmarks.py),
// in the same rows. Each map keeps those inside it.
// Each region's own landmark rows (geodata/cities/seoul/landmarks/<region>.json) are kept by that region's maker, so no two edit one file.
export const regionLandmarks = [namsanRows, jongnoRows, gangnamRows, dongdaemunRows, hongdaeRows, samseongRows, jamsilRows, stadiumRows].flat();
const models = [...seoulRows, ...regionLandmarks];
const rows = [...courseRows, ...models];

// A mission may lie outside the opening region or across a tile boundary.
// Use the same city projection as the pin when finding the model's tile.
export function modelPoint(frame, place) {
  if (!place?.point || place.kind === '버스정류장' || place.kind === '공원') return;
  for (const [lat, lon, kind, name] of models) {
    if (!modelKinds.has(kind) || subjectName(name) !== subjectName(place.title)) continue;
    const point = frame.point(lon, lat);
    if (Math.hypot(point[0] - place.point[0], point[1] - place.point[1]) < 80) return point;
  }
}

/** Photographed places and landmarks inside a map: where, what kind, the name, and the number on the sign of a bus stop or the thing to photograph. */
export function shotsIn(manifest) {
  const [west, north, east, south] = manifest.focus ?? manifest.bounds;
  return rows.map(([latitude, longitude, kind, name, number]) => ({ point: scenePoint(manifest, longitude, latitude), kind, name, ...(kind === '버스정류장' ? { number } : { thing: number }) }))
    .filter(({ point: [x, z] }) => x > west && x < east && z > north && z < south);
}
