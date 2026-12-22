// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
import { ReusePool } from '../reuse-pool.js';

// 적 24기가 한 번에 4발씩 투하하고 양쪽으로 세 번씩 뿌리는 경우까지 준비한다.
export const bombCapacity = 96;
const flareCapacity = 144;
function unlink(list, i) {
  for (let j = i + 1; j < list.length; ++j) list[j - 1] = list[j];
  list.pop();
}

export function ordnance(scene, shape, bombs, flares) {
  function removeBomb(b) {
    b.grp.visible = false;
    b.owner = null;
    const i = bombs.indexOf(b);
    if (i >= 0) unlink(bombs, i);
  }
  function removeFlare(f) {
    const i = flares.indexOf(f);
    if (i >= 0) unlink(flares, i);
  }
  const flashes = new ReusePool(flareCapacity, () => ({
    pos: shape.position.clone(), vel: shape.position.clone(), age: 0, life: 1.55, emitCd: 0,
  }), removeFlare);
  const iron = new ReusePool(bombCapacity, () => {
    const grp = shape.clone();
    grp.visible = false;
    return { grp, vel: grp.position.clone(), owner: null, age: 0, smokeCd: 0 };
  }, removeBomb);
  let uuids = 0;
  shape.traverse(() => { uuids += 4; });
  function clear() {
    for (const b of iron.items) removeBomb(b);
    for (const f of flashes.items) removeFlare(f);
    iron.clear();
    flashes.clear();
  }
  function dispose() {
    clear();
    for (const b of iron.items) scene.remove(b.grp);
  }
  try { for (const b of iron.items) scene.add(b.grp); }
  catch (error) { dispose(); throw error; }
  return {
    drop(pos, vel, owner, seeded) {
      const b = iron.dequeue();
      if (seeded) for (let n = 0; n < uuids; n++) Math.random();
      b.grp.position.copy(pos);
      b.grp.quaternion.identity();
      b.grp.visible = true;
      b.age = b.smokeCd = 0;
      b.vel.copy(vel);
      b.owner = owner;
      bombs.push(b);
    },
    flare(pos, vel) {
      const f = flashes.dequeue();
      f.age = f.emitCd = 0;
      f.pos.copy(pos);
      f.vel.copy(vel);
      flares.push(f);
    },
    releaseBomb(b) { removeBomb(b); iron.release(b); },
    releaseFlare(f) { removeFlare(f); flashes.release(f); },
    inventory: () => ({ bombs: iron.counts(), flares: flashes.counts() }),
    clear, dispose,
  };
}
