// 정본: [수동 전술 지정 타격](../../../design/BATTLE-CANON.md#수동-전술-지정-타격)
// Breach 글자의 한 바퀴: 숫자를 찍고 점 셋을 붙인 뒤 지우고, `recharging` 을 두 번 찍고 다시 숫자를 찍는다. 100%는 가만히 둔다.
export const typeMs = 70, holdMs = 700, dotMs = 350, gapMs = 250;
export const word = 'recharging';

/** 바퀴 안의 시각(ms)에 보일 글자를 수 하나로 낸다. 100 미만은 `length` 글자의 숫자 글(그 뒤는 점), 100 이상은 `recharging` 이다. 0은 빈 칸이다. */
export function breachStep(time, length) {
  const typed = length * typeMs, again = word.length * typeMs, spent = holdMs - gapMs;
  let t = time % (typed + holdMs + 3 * dotMs + gapMs + 2 * (again + spent + gapMs));
  if (t < typed) return Math.floor(t / typeMs) + 1;
  t -= typed;
  if (t < holdMs) return length;
  t -= holdMs;
  if (t < 3 * dotMs) return length + 1 + Math.floor(t / dotMs);
  t -= 3 * dotMs;
  if (t < gapMs) return 0;
  t -= gapMs;
  t %= again + spent + gapMs;
  if (t < again) return 101 + Math.floor(t / typeMs);
  return t < again + spent ? 100 + word.length : 0;
}

export function breachText(step, label) {
  if (step >= 100) return word.slice(0, step - 100);
  return step <= label.length ? label.slice(0, step) : label + '...'.slice(0, step - label.length);
}
