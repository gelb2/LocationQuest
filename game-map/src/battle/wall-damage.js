// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { Vector3 } from 'three';
import { locate } from './shown.js';

// 아직 떼지 않은 건물은 방향 세 값만 저장한다. 조각을 돌려주면 벡터도 골조에 남긴다.
export const upright = Object.freeze(new Vector3(1, 0, 0));
const tilt = new Vector3();
export function setLean(b, x, y, z, normalize = true) {
  const axis = b.leanAxis === upright ? tilt : b.leanAxis;
  axis.set(x, y, z);
  if (normalize) axis.normalize();
  b.leanX = axis.x;
  b.leanY = axis.y;
  b.leanZ = axis.z;
}
export function borrowLean(b, axis) {
  b.leanAxis = axis.set(b.leanX ?? 1, b.leanY ?? 0, b.leanZ ?? 0);
}
export function returnLean(b) {
  const { x, y, z } = b.leanAxis;
  b.leanX = x;
  b.leanY = y;
  b.leanZ = z;
  b.leanAxis = upright;
}

// 무너지지 않은 벽은 다음에 같은 조각을 지을 때 새 도형에 상태만 옮긴다.
// 건물이나 메시를 그대로 쥐면 닫은 조각의 지형과 외벽 버퍼까지 남는다.
export function wallDamage() {
  const left = new Map();
  return {
    leave(b) {
      if (b.state !== 'intact' || !(b.hp < b.maxHp || b.pushed || b.targetLean)) return;
      const { hp, damageStage, pushed, hold, leanAngle, targetLean } = b;
      left.set(b.key, { hp, damageStage, pushed, hold, leanAngle, targetLean,
        push: b.push?.slice() ?? null, axis: b.leanAxis === upright ? [b.leanX ?? 1, b.leanY ?? 0, b.leanZ ?? 0] : b.leanAxis.toArray() });
    },
    open(b) {
      const mark = left.get(b.key);
      if (!mark) return false;
      left.delete(b.key);
      const { axis, ...values } = mark;
      Object.assign(b, values);
      setLean(b, ...axis, false);
      return true;
    },
    clear() { left.clear(); },
  };
}

// 금은 64개를 장면에 고정한다. 다른 건물이 사용하지 않은 금만 원래 층의 자세로 되돌린다.
export function wallCracks(pool) {
  const owners = new Map();
  const hidden = new Map();
  function hasMark(key) {
    for (const owner of owners.values()) if (owner.key === key) return true;
    return false;
  }
  const stock = new ReusePool(pool.length, i => pool[i]);
  const records = new Map(pool.map(mark => [mark, { key: null, layer: 0, carrier: null }]));
  let session;
  function follow(mark, carrier) {
    const owner = records.get(mark);
    owner.carrier = carrier;
    mark.visible = Boolean(carrier);
  }
  function clear() {
    for (const mark of owners.keys()) follow(mark, null);
    owners.clear();
    hidden.clear();
    stock.clear();
  }
  return {
    // 지도에서는 금을 장면에 한 번만 걸고, 벽이 흔들리거나 넘어질 때 층의 변환을 따른다.
    mount(parent, lifetime) {
      if (session) clear();
      session = lifetime;
      lifetime.defer(() => {
        if (session !== lifetime) return;
        clear();
        for (const mark of pool) { mark.removeFromParent(); delete mark.updateMatrixWorld; }
        session = undefined;
      });
      for (const mark of pool) {
        const owner = records.get(mark);
        mark.visible = false;
        mark.userData.unit = true;
        mark.updateMatrixWorld = function () {
          if (!owner.carrier) return;
          for (let at = owner.carrier; at; at = at.parent) if (!at.visible) { this.visible = false; return; }
          this.visible = true;
          locate(owner.carrier);
          this.updateMatrix();
          this.matrixWorld.multiplyMatrices(owner.carrier.matrixWorld, this.matrix);
          this.matrixWorldNeedsUpdate = false;
        };
        parent.add(mark);
      }
    },
    take(b, layer) {
      const mark = stock.dequeue(), owner = records.get(mark), old = owner.key;
      owner.key = b.key;
      owner.layer = layer;
      owners.set(mark, owner);
      if (old && hidden.has(old) && !hasMark(old)) hidden.delete(old);
      follow(mark, b.tiers[layer].grp);
      return mark;
    },
    // 층 묶음을 치워도 금이 남아 있는 건물만 다시 그린다. 닫힌 조각은 잡아 두지 않는다.
    watch(b) {
      if (b.state === 'intact' && hasMark(b.key)) hidden.set(b.key, b);
    },
    forget(b) {
      if (hidden.size && hidden.get(b.key) === b) hidden.delete(b.key);
    },
    nextVisible(visible) {
      for (const [key, b] of hidden) {
        if (b.state !== 'intact' || b.group || b.tile?.state === 'gone') hidden.delete(key);
        else if (b.tile?.group?.visible !== false && visible(b)) {
          hidden.delete(key);
          return b;
        }
      }
    },
    leave(b) {
      for (const [mark, owner] of owners) if (owner.key === b.key) follow(mark, null);
    },
    open(b) {
      hidden.delete(b.key);
      for (const [mark, owner] of owners) if (owner.key === b.key) follow(mark, b.tiers[owner.layer]?.grp);
    },
    clear,
    counts: () => stock.counts(),
  };
}
