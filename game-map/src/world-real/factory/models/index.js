// 정본: [서울 건물 자동 제작기 · 부품 모형](../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 부품 모형 JSON의 op `module`이 부르는 전용 모형 목록. 부품 하나하나를 JSON에 적기에는 많은 명소가 여기에 있다.
import { cheongnyangniStation } from './cheongnyangni-station.js';
import { skyL65Mall } from './sky-l65-mall.js';
import { skyL65Tower } from './sky-l65-tower.js';
import { jungnangLibrary } from './jungnang-library.js';
import { seongbukLibrary } from './seongbuk-library.js';
import { kyungheeMedical } from './kyunghee-medical.js';
import { peaceHall } from './peace-hall.js';
import { hamiltonHotel } from './hamilton-hotel.js';
import { hotels } from './sights/index-hotel.js';
import { landmark } from './landmark.js';
import { faithSights } from './sights/index-faith.js';
import { modernSights } from './sights/index-modern.js';
import { hotel4 } from './sights/index-hotel4.js';
import { palaces } from './sights/index-palace.js';
import { large } from './sights/index-large.js';

export const models = { landmark, 'peace-hall': peaceHall, 'kyunghee-medical': kyungheeMedical, 'cheongnyangni-station': cheongnyangniStation, 'sky-l65-mall': skyL65Mall, 'sky-l65-tower': skyL65Tower, 'seongbuk-library': seongbukLibrary, 'jungnang-library': jungnangLibrary, 'hamilton-hotel': hamiltonHotel, ...faithSights, ...modernSights, ...hotels, ...hotel4, ...palaces, ...large };
