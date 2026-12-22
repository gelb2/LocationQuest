// 정본: [아르고스 기록](../../../../game-mode/README.md#아르고스-기록)
import { argosLine } from '../copy/argos.js';

// 지도에서 판정이 끝난 뒤 표시만 한다. 시간은 전투가 실제로 진행된 초다.
export function impactFeedback(write, interfere, reduced) {
  let started = -Infinity, lastLine = -Infinity, pulse = -Infinity;
  let shells = 0, rockets = 0, guided = 0, direction = 1;

  function finish(now) {
    if (now - started < 4 || started === -Infinity) return;
    if (shells + rockets + guided >= 2 && now - lastLine >= 12) {
      const items = [];
      if (shells) items.push(argosLine('shells', { N: shells }));
      if (rockets) items.push(argosLine('rockets', { N: rockets }));
      if (guided) items.push(argosLine('guided', { N: guided }));
      // 문장은 사용자가 확정한 꼴이다. 탱크에는 내구 값이 없어 외장 손실은 늘 0.0%다.
      write(argosLine('impact', { HITS: items.join(' · ') }), true);
      lastLine = now;
    }
    started = -Infinity;
    shells = rockets = guided = 0;
  }
  function hit(now, kind, source) {
    if (kind !== 'enemyShell' && kind !== 'enemyRocket') return;
    finish(now);
    if (started === -Infinity) started = now;
    // 게임에서 지상과 공중의 두 연출이 같은 enemyRocket 식별자를 쓴다.
    const disrupt = kind === 'enemyRocket' && source === 'light';
    if (disrupt) guided++;
    else if (kind === 'enemyRocket') rockets++;
    else shells++;
    if (reduced.matches) return;
    if (disrupt) interfere();
    if (now - pulse < .18) return;
    pulse = now;
    direction *= -1;
  }
  function offset(now, out) {
    const age = now - pulse;
    if (age < 0 || age >= .24 || reduced.matches) return;
    const fade = (1 - age / .24) ** 2;
    out.side += direction * .17 * fade * Math.cos(age * 47);
    out.up += .095 * fade * Math.sin(age * 53 + .9);
  }
  function reset() {
    started = lastLine = pulse = -Infinity;
    shells = rockets = guided = 0;
    direction = 1;
  }
  return { hit, offset, finish, reset };
}
