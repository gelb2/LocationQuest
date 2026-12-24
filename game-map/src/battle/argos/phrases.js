// 정본: [지도 전투](../../../../design/BATTLE-CANON.md#지도-전투)
// 기록 한 벌을 만드는 문구 함수.
import { argosCopy, argosLine } from '../copy/argos.js';
import { fill } from '../../shared/copy/index.js';

// 글자를 다시 적을 때마다 겹친 층을 새로 칠한다. 두 장면에 한 번만 적는다.
export const pen = 30;
export const twoDigits = number => String(number).padStart(2, '0');
export const unlockLine = number => argosLine('unlocked', { NO: number === 11 ? argosCopy().lines.epilogue : twoDigits(number) });
// 전투와 주행에서 일어난 일이 아닌 기록은 왼쪽 로그 대신 말풍선 한 장에 담는다.
export const aside = (lines, more) => ({ lines, aloft: true, whole: true, ...more });
const chatted = lines => lines.some(line => typeof line !== 'string');
export function reentryLines(count) {
  const lines = argosCopy().visits[Math.min(3, count) - 1];
  return count < 3 ? lines : lines.map(line => fill(line, { ROUND: twoDigits(count + 1) }));
}
/** 장소에서 여는 기록. `cue` 가 있으면 말풍선이 열릴 때 그 방송이 함께 나간다. */
export const placeItem = (lines, node, done, cue) => ({ lines, duration: node?.scanDurationMs ?? 0, place: true, aloft: true, recall: Boolean(node?.id) || chatted(lines), done, cue });
