// 정본: [만든 코스와 새 장소](../../../design/BATTLE-CANON.md#만든-코스와-새-장소)
// 운영 화면에서 더한 장소를 게임의 표에 올린다. 로딩에서 코스를 받은 자리에서 한 번이고, 문구를 합치고 이어하기를 읽기 전이다. 전투 중에는 만들지 않는다.
import { placeSituation } from '../../../src/shared/argos-course/own.mjs';
import { giveNames } from '../shared/copy/given-names.js';
import { broadcasts, places, returning } from './argos/tables.js';

/** 새 장소에 들를 때 나오는 티커의 상황. 순위는 저장소의 다른 지나가는 장소와 같다. */
export const placeRadios = [];

const listeners = [];

/** 받은 사용자 장소를 등록 순서대로 알리고, 뒤에 들어오는 장소도 전한다. */
export function onOwnPlace(register) {
  if (listeners.includes(register)) return;
  listeners.push(register);
  for (const { id, own } of places.values()) if (own) register(id);
}

/** 말풍선과 티커의 기본 글은 없다. 운영 화면에서 넣은 글만 나온다. */
export function knowPlaces({ places: more, courses }) {
  for (const { id, name, tier, coords, scanSec } of more) {
    if (places.has(id)) continue;
    const radio = placeSituation(id);
    places.set(id, { id, name, tier, coords, scanDurationMs: tier === 'CORE' ? scanSec * 1000 : 0, radio, own: true });
    placeRadios.push({ id: radio, priority: 3 });
    broadcasts.add(radio);
    returning.push(radio);
    for (const register of listeners) register(id);
  }
  giveNames([...more, ...courses]);
}
