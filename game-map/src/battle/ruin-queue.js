// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 아직 떼어 내지 않은 채 무너지는 건물은 떼어 내는 프레임과 무너지는 프레임을 가른다. 차례를 기다리는 자리 32개.
import { field } from '../../../game-mode/src/field/hook.js';
import * as THREE from './three.js';

/** `cuts` 는 떼어 내는 쪽(ruin-cut.js), `topple` 은 떼어 낸 건물을 무너뜨리는 일이다. */
export function ruinQueue(cuts, topple) {
  const felled = [], spare = Array.from({ length: 32 }, () => ({ b: null, hit: new THREE.Vector3(), aimed: false, at: -1 }));
  function release(index) {
    const entry = felled[index];
    for (let i = index + 1; i < felled.length; i++) felled[i - 1] = felled[i];
    felled.pop();
    spare.push(entry);
    topple(entry.b, entry.aimed ? entry.hit : undefined);
  }
  /** 맞은 프레임의 먼지. 무너짐이 다음 프레임에 시작해도 맞은 것이 바로 보인다. */
  function burst(b, hit) {
    const x = hit?.x ?? b.x, y = hit?.y ?? b.baseY + Math.min(4, b.h / 2), z = hit?.z ?? b.z;
    for (let i = 0; i < 6; i++) field.puff(x, y, z, Math.cos(i * 1.047) * 9, 2 + i % 3 * 2, Math.sin(i * 1.047) * 9, 1.6, 8, 2.2, .55, .55);
  }
  return {
    enter(b, hit) {
      // 이미 떼어 낸 건물은 그 자리에서 무너진다.
      if (b.group || !spare.length) { cuts.separate(b); topple(b, hit); return; }
      const entry = spare.pop();
      entry.b = b; entry.aimed = Boolean(hit); entry.at = -1;
      if (hit) entry.hit.copy(hit);
      felled.push(entry);
      burst(b, hit);
      if (!cuts.ahead.waiting(b) && !cuts.busy()) { cuts.separate(b); entry.at = field.clock; }
    },
    /** 한 프레임에 한 채를 무너뜨리고, 다음 한 채를 떼어 낸다. 작업 스레드가 자르고 있는 큰 건물은 서 있는 채로 기다린다. */
    advance() {
      for (let i = 0; i < felled.length; i++) if (felled[i].b.group && felled[i].at !== field.clock) { release(i); break; }
      if (cuts.busy()) return;
      for (let i = 0; i < felled.length; i++) if (!felled[i].b.group && !cuts.ahead.waiting(felled[i].b)) { cuts.separate(felled[i].b); felled[i].at = field.clock; break; }
    },
    /** 조각이 닫히기 전에 그 조각의 차례를 모두 치른다. */
    flush(tile) { for (let i = felled.length - 1; i >= 0; i--) if (felled[i].b.tile === tile) { cuts.separate(felled[i].b); release(i); } },
    clear() { while (felled.length) spare.push(felled.pop()); },
  };
}
