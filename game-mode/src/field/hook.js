// 도시 지도의 전투(game-map/src/battle)와 원본 코드가 만나는 자리. 원본 화면(/game-mode)에서는 field.ready 가 거짓이라 원본 코드가 그대로 돈다.
// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
import { createShotQueue } from './shot-queue.js';

const query = new URLSearchParams(location.search), asked = Math.floor(Number(query.get('seed')));

export const field = {
  id: query.has('battle') || document.body.hasAttribute('data-battle-setup') ? 'map' : null,
  seeded: asked > 0, // 주소에 seed= 가 있으면 같은 전투가 다시 나온다. 없으면 할 때마다 다르다
  seed: asked > 0 ? asked : 1 + Math.floor(Math.random() * 1e9),
  ready: false,      // 지도의 첫 조각이 선 뒤 참이 된다
  clock: 0,          // 게임 시각(초). 늦춘 발사도 이 시각으로 예약한다
  queue: createShotQueue(),
};

/** 원본의 setTimeout 자리. 지도에서는 게임 시각으로 예약해 같은 씨앗이 같은 결과를 낸다. */
export function after(ms, run, weapon, aim, missile, target) {
  field.queue.schedule(field.ready ? field.clock : null, ms, run, weapon, aim, missile, target);
}
