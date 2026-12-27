// 정본: [아르고스 기록](../../../../design/BATTLE-CANON.md#아르고스-기록)
import { argosLine } from '../copy/argos.js';

// 지도에서 판정이 끝난 뒤 표시만 한다. 시간은 전투가 실제로 진행된 초다.
export function impactFeedback(write, interfere, reduced) {
  let started = -Infinity, lastLine = -Infinity, pulse = -Infinity;
  let rockets = 0, guided = 0, direction = 1;
  // 전차 포탄은 실제 맞은 포의 구경(mm)마다 센다.
  const shells = new Map();

  function finish(now) {
    if (now - started < 4 || started === -Infinity) return;
    let total = rockets + guided;
    for (const count of shells.values()) total += count;
    if (total >= 2 && now - lastLine >= 12) {
      const hits = [...shells], shots = rockets, disrupts = guided;
      // 문장은 사용자가 확정한 꼴이다. 탱크에는 내구 값이 없어 외장 손실은 늘 0.0%다.
      write(() => {
        const items = hits.map(([MM, N]) => argosLine('shells', { MM, N }));
        if (shots) items.push(argosLine('rockets', { N: shots }));
        if (disrupts) items.push(argosLine('guided', { N: disrupts }));
        return argosLine('impact', { HITS: items.join(' · ') });
      }, true, 'radio');
      lastLine = now;
    }
    started = -Infinity;
    shells.clear();
    rockets = guided = 0;
  }
  function hit(now, kind, source, calibre) {
    if (kind !== 'enemyShell' && kind !== 'enemyRocket') return;
    finish(now);
    if (started === -Infinity) started = now;
    // 게임에서 지상과 공중의 두 연출이 같은 enemyRocket 식별자를 쓴다.
    const disrupt = kind === 'enemyRocket' && source === 'light';
    if (disrupt) guided++;
    else if (kind === 'enemyRocket') rockets++;
    else {
      const mm = Math.round(calibre * 1000);
      shells.set(mm, (shells.get(mm) ?? 0) + 1);
    }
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
    shells.clear();
    rockets = guided = 0;
    direction = 1;
  }
  return { hit, offset, finish, reset };
}
