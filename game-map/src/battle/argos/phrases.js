// 정본: [지도 전투](../../../../design/BATTLE-CANON.md#아르고스-문구)
// 기록 한 벌을 만드는 문구 함수.
import { argosCopy, argosLine } from '../copy/argos.js';
import { fill, language } from '../../shared/copy/index.js';

// 글자를 다시 적을 때마다 겹친 층을 새로 칠한다. 두 장면에 한 번만 적는다.
export const pen = 30;
export const twoDigits = number => String(number).padStart(2, '0');
export const unlockLine = number => argosLine('unlocked', { NO: number === 11 ? argosCopy().lines.epilogue : twoDigits(number) });
// 전투와 주행에서 일어난 일이 아닌 기록은 왼쪽 로그 대신 말풍선 한 장에 담는다.
// 차례를 기다리는 글은 적는 함수로 둔다. 띄우는 순간의 언어로 적는다.
export const read = text => typeof text === 'function' ? text() : text;
/** 같은 언어에서는 처음 고른 글을 지킨다. 운영 화면에서 문구를 여럿 둔 자리는 부를 때마다 다른 글을 골라, 말풍선과 기록이 어긋난다. */
export function later(write) {
  if (typeof write !== 'function') return write;
  let tongue, text;
  return () => {
    if (tongue !== language()) { tongue = language(); text = write(); }
    return text;
  };
}
export const aside = (lines, more) => ({ lines: later(lines), aloft: true, whole: true, ...more });
const chatted = lines => lines.some(line => typeof line !== 'string');
export function reentryLines(count) {
  const lines = argosCopy().visits[Math.min(3, count) - 1];
  return count < 3 ? lines : lines.map(line => fill(line, { ROUND: twoDigits(count + 1) }));
}
/** 장소에서 여는 기록. `cue` 가 있으면 말풍선이 열릴 때 그 방송이 함께 나간다. */
export function placeItem(write, node, done, cue) {
  const lines = later(write);
  return { lines, duration: node?.scanDurationMs ?? 0, place: true, aloft: true, recall: Boolean(node?.id) || chatted(read(lines)), done, cue };
}
