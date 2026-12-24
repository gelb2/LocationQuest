// 정본: [3D 에셋 생성·적층·조립](../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 경희대학교 평화의전당(1999). 치수는 정면 사진 94aa6732(정면 폭 45.0m를 1,000화소로 읽음), 근접 사진 c0fd2c82·5872567a, 왼쪽 앞 사진 76fecdae,
// 항공 사진(한 화소 0.24m)에서 쟀다. 뒤쪽(무대 북벽)은 사진이 없어 항공 사진의 윤곽과 앞쪽 벽의 마감으로 만들었다.
// 높이 0은 정면 문턱이고 광장은 그보다 1.9m 낮다.
import { Mason } from './mason.js';
import { center } from './peace-hall/center.js';
import { gable } from './peace-hall/gable.js';
import { hallRoof } from './peace-hall/hall-roof.js';
import { hallKit } from './peace-hall/kit.js';
import { podium } from './peace-hall/sizes.js';
import { stage } from './peace-hall/stage.js';
import { terrace } from './peace-hall/terrace.js';
import { tower } from './peace-hall/tower.js';
import { wing } from './peace-hall/wing.js';

export function peaceHall(lib, place = {}) {
  const m = new Mason(lib, { ...place, at: [place.at?.[0] ?? 0, (place.at?.[1] ?? 0) + podium, place.at?.[2] ?? 0] });
  const kit = hallKit(m);
  for (const s of [-1, 1]) tower(kit, s);
  center(kit);
  gable(kit);
  for (const s of [-1, 1]) wing(kit, s);
  hallRoof(kit);
  for (const s of [-1, 1]) stage(kit, s);
  terrace(kit);
  return m.build('Peace Hall');
}
