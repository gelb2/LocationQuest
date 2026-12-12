import courseRows from './shots.json' with { type: 'json' };
import seoulRows from '../../geodata/cities/seoul/landmarks.json' with { type: 'json' };
import namsanRows from '../../geodata/cities/seoul/landmarks/namsan.json' with { type: 'json' };
import jongnoRows from '../../geodata/cities/seoul/landmarks/jongno.json' with { type: 'json' };
import gangnamRows from '../../geodata/cities/seoul/landmarks/gangnam.json' with { type: 'json' };
import dongdaemunRows from '../../geodata/cities/seoul/landmarks/dongdaemun.json' with { type: 'json' };
import hongdaeRows from '../../geodata/cities/seoul/landmarks/hongdae.json' with { type: 'json' };
import samseongRows from '../../geodata/cities/seoul/landmarks/samseong.json' with { type: 'json' };
import jamsilRows from '../../geodata/cities/seoul/landmarks/jamsil.json' with { type: 'json' };

// The places Gwangju's courses photograph, and the landmarks and park fixtures of Seoul's regions (tools/geography/seoul_landmarks.py),
// in the same rows. Each map keeps those inside it.
// Each region's own landmark rows (geodata/cities/seoul/landmarks/<region>.json) are kept by that region's maker, so no two edit one file.
export const regionLandmarks = [namsanRows, jongnoRows, gangnamRows, dongdaemunRows, hongdaeRows, samseongRows, jamsilRows].flat();
const rows = [...courseRows, ...seoulRows, ...regionLandmarks];
import { scenePoint } from './live-places.js';

/** Photographed places and landmarks inside a map: where, what kind, the name, and the number on the sign of a bus stop or the thing to photograph. */
export function shotsIn(manifest) {
  const [west, north, east, south] = manifest.focus ?? manifest.bounds;
  return rows.map(([latitude, longitude, kind, name, number]) => ({ point: scenePoint(manifest, longitude, latitude), kind, name, ...(kind === '버스정류장' ? { number } : { thing: number }) }))
    .filter(({ point: [x, z] }) => x > west && x < east && z > north && z < south);
}
