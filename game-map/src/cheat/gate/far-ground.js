// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 게임은 `plainFrom`(world-real/ground-surface.js)보다 먼 땅의 잔 무늬와 잔디 그림, 요철을 평균으로 칠한다. 켜면 나누기 전처럼 거리와 상관없이 모두 읽는다. 전후를 한 바퀴 안에서 재는 스위치다.
(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:far-ground');
const share = /float plain = [^;]+;/;
export const fineGround = { takes: material => /gyeongan-(?:ground|bank)-surface/.test(material.customProgramCacheKey()), edit: text => share.test(text) ? text.replace(share, 'float plain = 0.;') : undefined };
