// 정본: [수동 전술 지정 타격](../../../design/BATTLE-CANON.md#수동-전술-지정-타격)
// 피아식별 반전. 전투기가 고르는 목표만 전차에서 적 지상군으로 바꾼다. 폭탄과 예광탄, 피해는 원본 그대로다.
import { argosCopy } from './copy/argos.js';
import { lands } from './copy/ticker.js';

export const spoof = { lasts: 45, group: 2, calls: 3, every: 15, lines: 3, gap: [12, 15] };
// 폭탄 하나가 닿는 거리 안에 모인 수를 센다. 사거리 밖의 적은 고르지 않는다.
const blast = 14.5, reach = 200;
const ground = e => e.alive && (e.kind === 'heavy' || e.kind === 'light');

/** 가장 많이 모인 지상군. 전투기와 나라가 다른 쪽을 먼저 고르고, 없으면 null 이다. */
export function densest(enemies, tank, country) {
  let best = null, top = -Infinity;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!ground(e)) continue;
    const p = e.root.position, away = Math.hypot(p.x - tank.x, p.z - tank.z);
    if (away > reach) continue;
    let score = (e.country === country ? 0 : 100) - away / reach;
    for (let j = 0; j < enemies.length; j++) {
      const q = enemies[j].root.position;
      if (ground(enemies[j]) && Math.hypot(q.x - p.x, q.z - p.z) <= blast) score++;
    }
    if (score > top) { top = score; best = e; }
  }
  return best;
}

export function iffSpoof({ field, enemies, tank, fleet, random, radio }) {
  let until = -Infinity, calls = 0, callAt = 0, lines = 0, lineAt = 0;
  // 운영 화면에서 지운 무전의 번호는 뺀다.
  const order = argosCopy().breach.turned.flatMap((line, i) => line ? [i] : []), most = Math.min(spoof.lines, order.length);
  const on = () => field.clock < until;
  /** 전투기의 목표. 반전하지 않은 때는 undefined, 반전했지만 지상군이 없으면 null 이다(enemy-target.js). */
  const target = (kind, country) => kind === 'jet' && on() ? densest(enemies, tank, country) : undefined;
  field.spoofing = on;
  const flying = e => e.alive && e.isJet;
  /** 곧 지상군에 닿을 전투기. */
  function coming() {
    let n = 0;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (flying(e) && (e.jetPhase === 'cooldown' ? e.jetTimer < 3 : e.prey && e.jetProgress < -72)) n++;
    }
    return n;
  }
  /** 지상군과 나라가 다르고 바로 꺼낼 수 있는 기종을 고른다. */
  function call() {
    const from = Math.floor(random() * fleet.length);
    for (let i = 0; i < fleet.length; i++) {
      const spec = fleet[(from + i) % fleet.length], prey = target('jet', spec.country);
      if (!prey) return false;
      if (prey.country !== spec.country && !field.unitAvailability?.(spec)) return field.callJets(spec, spoof.group, random) > 0;
    }
    return false;
  }
  /** 폭격하러 가는 전투기와 그 목표의 나라. 나라가 같거나 아직 없으면 서로 다른 두 나라를 뽑는다. */
  function speak() {
    let jet, army;
    for (let i = enemies.length - 1; i >= 0 && !jet; i--) {
      const e = enemies[i];
      if (flying(e) && e.prey && e.prey.country !== e.country) { jet = e.country; army = e.prey.country; }
    }
    if (!jet) {
      const a = Math.floor(random() * lands.length);
      jet = lands[a];
      army = lands[(a + 1 + Math.floor(random() * (lands.length - 1))) % lands.length];
    }
    const at = lines + Math.floor(random() * (order.length - lines)), line = order[at];
    order[at] = order[lines]; order[lines] = line;
    radio(line, jet, army, lines === 0);
    lines++;
    lineAt = field.clock + spoof.gap[0] + random() * (spoof.gap[1] - spoof.gap[0]);
  }
  return {
    target,
    run() { until = field.clock + spoof.lasts; calls = lines = 0; callAt = lineAt = field.clock; },
    left: () => Math.max(0, until - field.clock),
    step() {
      if (!on()) { field.recallJets?.(); return; }
      const { clock } = field;
      if (calls < spoof.calls && clock >= callAt) {
        callAt = clock + 1;
        if (coming() < spoof.group && call()) { calls++; callAt = clock + spoof.every; }
      }
      if (lines < most && clock >= lineAt) speak();
    },
    stop() { until = -Infinity; },
  };
}
