// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 아직 떼어 내지 않은 채 무너지는 건물은 떼어 내는 프레임과 무너지는 프레임을 가른다. 차례를 기다리는 자리 32개.
import { field } from '../../../game-mode/src/field/hook.js';
import { reclaimable } from './cut.js';
import * as THREE from './three.js';

/** 한 채의 외벽이 들어갈 만큼 칸이 비었는지. 모자라면 떼어 낼 건물은 합친 벽 그대로 서서 기다린다. */
export const roomy = () => reclaimable('wall', 300) >= 6;
/** 이 시간(초)을 기다린 건물은 칸이 없어도 떼어 낸다. 그렇게 떼어 내는 것은 `forcedGap` 초에 한 채다. */
const patience = 1.5, forcedGap = .5;

/** `cuts` 는 떼어 내는 쪽(ruin-cut.js), `topple` 은 떼어 낸 건물을 무너뜨리는 일이다. */
export function ruinQueue(cuts, topple) {
  const felled = [], spare = Array.from({ length: 32 }, () => ({ b: null, hit: new THREE.Vector3(), aimed: false, at: -1, since: 0 }));
  let forcedAt = -Infinity;
  function remove(index) {
    const entry = felled[index];
    for (let i = index + 1; i < felled.length; i++) felled[i - 1] = felled[i];
    felled.pop();
    spare.push(entry);
    return entry;
  }
  function release(index) {
    const { b, aimed, hit } = remove(index);
    // 차례 사이에 통째로 치운 건물은 다시 무너뜨리지 않는다.
    if (b.state === 'collapsing') topple(b, aimed ? hit : undefined);
  }
  /** 맞은 프레임의 먼지. 무너짐이 다음 프레임에 시작해도 맞은 것이 바로 보인다. */
  function burst(b, hit) {
    const x = hit?.x ?? b.x, y = hit?.y ?? b.baseY + Math.min(4, b.h / 2), z = hit?.z ?? b.z;
    for (let i = 0; i < 6; i++) field.puff(x, y, z, Math.cos(i * 1.047) * 9, 2 + i % 3 * 2, Math.sin(i * 1.047) * 9, 1.6, 8, 2.2, .55, .55);
  }
  return {
    enter(b, hit) {
      // 이미 떼어 낸 건물은 그 자리에서 무너진다.
      if (b.group || !spare.length) { cuts.cutNow(b); if (b.state === 'collapsing') topple(b, hit); return; }
      const entry = spare.pop();
      entry.b = b; entry.aimed = Boolean(hit); entry.at = -1; entry.since = field.clock;
      if (hit) entry.hit.copy(hit);
      felled.push(entry);
      burst(b, hit);
      if (!cuts.ahead.waiting(b) && !cuts.busy() && roomy()) { entry.at = field.clock; cuts.cutNow(b); }
    },
    /** 한 프레임에 한 채를 무너뜨리고, 다음 한 채를 떼어 낸다. 작업 스레드가 자르고 있는 큰 건물은 서 있는 채로 기다린다. */
    advance() {
      for (let i = felled.length - 1; i >= 0; i--) if (felled[i].b.state !== 'collapsing') remove(i);
      for (let i = 0; i < felled.length; i++) if (felled[i].b.group && felled[i].at !== field.clock) { release(i); break; }
      if (cuts.busy()) return;
      for (let i = 0; i < felled.length; i++) {
        const entry = felled[i];
        if (entry.b.group || cuts.ahead.waiting(entry.b)) continue;
        if (!roomy()) {
          if (field.clock - entry.since <= patience || field.clock - forcedAt < forcedGap) break;
          forcedAt = field.clock;
        }
        entry.at = field.clock;
        cuts.cutNow(entry.b);
        break;
      }
    },
    /** 조각이 닫히기 전에 그 조각의 차례를 모두 치른다. */
    flush(tile) {
      for (let i = felled.length - 1; i >= 0; i--) {
        const b = felled[i]?.b;
        if (b?.tile !== tile) continue;
        cuts.cutNow(b);
        // 자르며 통째로 치운 건물은 이미 차례에서 빠졌다.
        if (felled[i]?.b === b) release(i);
      }
    },
    /** 차례에서 뺀다. 차례에 있었으면 참이다. */
    take(b) {
      for (let i = 0; i < felled.length; i++) if (felled[i].b === b) { remove(i); return true; }
      return false;
    },
    clear() { while (felled.length) spare.push(felled.pop()); forcedAt = -Infinity; },
  };
}
