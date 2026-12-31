// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { Sphere, Vector3 } from 'three';
import { stages, view } from '../render/effect-view.js';
import { locate } from './shown.js';
import { markRange, sendRows, trackRows } from './row-uploads.js';

// 아직 떼지 않은 건물은 방향 세 값만 저장한다. 조각을 돌려주면 벡터도 골조에 남긴다.
export const upright = Object.freeze(new Vector3(1, 0, 0));
const tilt = new Vector3(), crackCenter = new Vector3(), crackBall = new Sphere();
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

/** 금을 한 번에 그린다. 자리가 정해진 금(`marks`)만 화면마다 다시 골라 먼 것부터 적는다. 겹친 금이 따로 그릴 때와 같은 차례로 얹힌다. */
function cracksAtDraw(mesh, marks) {
  const seen = new Array(marks.length).fill(null), { instanceMatrix: places } = mesh, whole = mesh.boundingSphere = new Sphere();
  trackRows(places);
  mesh.intersectsFrustum = from => {
    if (view.rehearsing) return true;
    const { normal } = from.planes[5];
    let count = 0, far = 0;
    for (let i = 0; i < marks.length; i++) {
      const mark = marks[i];
      if (!mark.visible) continue;
      const { elements: m } = mark.matrixWorld, r = .7072 * Math.hypot(m[0], m[1], m[2]);
      if (!from.intersectsSphere(crackBall.set(crackCenter.set(m[12], m[13], m[14]), r)) || !view.drawn(from, m[12] - r, m[13] - r, m[14] - r, m[12] + r, m[13] + r, m[14] + r, stages.crack.end)) continue;
      mark.userData.depth = normal.x * m[12] + normal.y * m[13] + normal.z * m[14];
      let at = count++;
      for (; at && seen[at - 1].userData.depth < mark.userData.depth; at--) seen[at] = seen[at - 1];
      seen[at] = mark;
    }
    for (let i = 0; i < count; i++) {
      const { elements } = seen[i].matrixWorld;
      const at = i * 16;
      let changed = false;
      for (let k = 0; k < 16; k++) {
        const value = Math.fround(elements[k]);
        if (places.array[at + k] === value) continue;
        places.array[at + k] = value;
        changed = true;
      }
      if (changed) markRange(places, at, at + 16);
      if (!i) whole.center.set(elements[12], elements[13], elements[14]);
      far = Math.max(far, Math.hypot(elements[12] - whole.center.x, elements[13] - whole.center.y, elements[14] - whole.center.z) + Math.hypot(elements[0], elements[1], elements[2]));
    }
    sendRows(places);
    whole.radius = far;
    mesh.count = count;
    return count > 0;
  };
}

// 금은 64개를 한 묶음으로 장면에 고정한다. 다른 건물이 사용하지 않은 금만 원래 층의 자세로 되돌린다. `pool` 은 금의 자세이고 `mesh` 는 그것을 그리는 묶음이다.
export function wallCracks(pool, mesh) {
  const owners = new Map();
  const hidden = new Map();
  function hasMark(key) {
    for (const owner of owners.values()) if (owner.key === key) return true;
    return false;
  }
  const stock = new ReusePool(pool.length, i => pool[i]);
  const records = new Map(pool.map(mark => [mark, { key: null, layer: 0, carrier: null }]));
  let session;
  cracksAtDraw(mesh, pool);
  function follow(mark, carrier) {
    const owner = records.get(mark);
    owner.carrier = carrier;
    mark.visible = Boolean(carrier);
  }
  /** 금마다 붙은 층의 지금 자세를 따른다. 숨은 층의 금은 그리지 않는다. */
  function stand() {
    for (let i = 0; i < pool.length; i++) {
      const mark = pool[i], { carrier } = records.get(mark);
      let shown = Boolean(carrier);
      for (let at = carrier; at && shown; at = at.parent) shown = at.visible;
      mark.visible = shown;
      if (!shown) continue;
      locate(carrier);
      mark.updateMatrix();
      mark.matrixWorld.multiplyMatrices(carrier.matrixWorld, mark.matrix);
    }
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
        mesh.removeFromParent();
        session = undefined;
      });
      for (const mark of pool) mark.visible = false;
      mesh.userData.unit = true;
      mesh.updateMatrixWorld = stand;
      parent.add(mesh);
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
