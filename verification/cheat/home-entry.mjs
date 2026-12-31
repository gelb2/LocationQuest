// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
// 앱과 휴대폰의 검사가 함께 쓰는 입장. 아이폰·아이패드, 맥, 안드로이드의 대본이 같은 글(home-entry.js)을 페이지에 넣는다.
import { readFileSync } from 'node:fs';
import starts from '../../game-map/src/battle/starts.json' with { type: 'json' };
import regions from '../../game-map/geodata/cities/seoul/regions.json' with { type: 'json' };
import { clockText, sunAt } from '../../game-map/src/sun-path.js';
import { skipOpening } from '../skip-opening.mjs';

/** 견주는 회차가 늘 쓰는 구역, 자리, 시각, 씨앗. */
export const usual = { region: 'yongsan', at: '37.566344,126.990997', clock: '14:00', seed: '2' };
/** 첫 화면에서 들어온 지도의 시계가 가리키는 날(mapped/flight-clock.js). */
export const openingDay = 225;

/** 첫 화면의 주소. 전투까지 남는 `debug` 와 씨앗만 적는다. */
export const homeAddress = ({ seed } = {}) => `game-map/home.html?debug&seed=${seed ?? usual.seed}`;
/** 첫 화면의 문이 없던 옛 판의 전투 주소. 새 판에서는 첫 화면이 뜬다. */
export function oldAddress(given = {}) {
  const { region, at, clock, seed } = { ...usual, ...given };
  return `game-map/index.html?city=seoul&view=3d&battle=1&light=day&debug&region=${region}&at=${at}&clock=${clock}&seed=${seed}`;
}

/** 게임보다 먼저 페이지에 넣는 글. 넣기만 해서는 아무것도 누르지 않는다. */
export function entryScript() {
  const facts = { usual, openingDay, starts: Object.fromEntries(regions.map(({ id }) => [id, { at: starts[id].at, yaw: starts[id].yaw }])), rises: Array.from({ length: 365 }, (_, i) => clockText(sunAt(i + 1, 720).rise)) };
  return `${readFileSync(new URL('./home-entry.js', import.meta.url), 'utf8')}\nObject.assign(window.lqEntry, ${JSON.stringify(facts)}, { skipOpening: ${skipOpening} });\n`;
}
