// 정본: [소리와 진동](../../../../design/UI-CANON.md#소리와-진동)
// 보는 곳 가까이의 물을 0.5초마다 찾아 `#scene[data-water]` 에 적는다. 배경음(sound/ambience.js)이 읽는다.
import { hanRiver } from '../../mapped/water-level.js';

/** 찾는 고리의 반지름(m). 들리던 물은 바깥 고리까지 남는다. */
const rings = [30, 70, 120], leaving = 160;
const ways = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);

/** (x, z) 둘레의 물: 한강이면 `river`, 다른 물이면 `stream`, 없으면 ''. `heard` 가 있으면 더 먼 고리까지 본다. */
export function waterNear(wet, x, z, heard) {
  let found = '';
  const look = (px, pz) => {
    const water = wet(px, pz);
    if (water) found = water.sourceId === hanRiver ? 'river' : found || 'stream';
    return found === 'river';
  };
  if (look(x, z)) return found;
  for (const radius of rings) for (const [dx, dz] of ways) if (look(x + dx * radius, z + dz * radius)) return found;
  if (heard) for (const [dx, dz] of ways) if (look(x + dx * leaving, z + dz * leaving)) return found;
  return found;
}

/** `wet` 이 없는 지도(2D)나 다른 지도를 보는 동안에는 속성을 지운다. 같은 값이 두 번 읽혀야 바꾼다. */
export function watchWater({ wet, looking, showing, host, signal }) {
  // 이 지켜보기가 적은 것만 지운다. 숨은 지도의 지켜보기가 보이는 지도의 값을 지우지 않는다.
  let last = '', wrote = false;
  const write = value => {
    wrote = Boolean(value);
    if ((host.dataset.water ?? '') === value) return;
    if (value) host.dataset.water = value;
    else delete host.dataset.water;
  };
  const look = () => {
    if (signal.aborted || !showing() || !wet) { last = ''; if (wrote) write(''); return; }
    const [x, z] = looking(), found = waterNear(wet, x, z, host.dataset.water);
    if (found === last) write(found);
    last = found;
  };
  const timer = setInterval(look, 500);
  signal.addEventListener('abort', () => { clearInterval(timer); if (wrote) write(''); }, { once: true });
}
