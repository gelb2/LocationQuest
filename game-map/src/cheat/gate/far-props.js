// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해) · [거리별로 그리는 것](../../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 224m까지 그리는 작은 부품을 전차에서 112m까지만 그린다. 합친 메시는 60m 칸으로, 여럿 세운 모형은 하나씩 뺀다.
import { detailLayer, detailReach } from '../../world-real/detail-range/names.js';
import { atEnd, folded, fromTank, tankAt } from './repaint.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:far-props');
const half = detailReach / 2, step = 4;
/** 작은 부품의 종류(parts/kinds.js). 지붕과 이름 있는 건물, 먼 땅도 같은 층에 있지만 저마다 다른 거리를 쓴다. */
const small = new Set(['props', 'signs', 'cars', 'walls', 'bridges', 'roads', 'rails']);
/** 벽 물건(makePropBatch)은 스스로 105m까지만 담고, 먼 상자 묶음은 box-rows.js 가 상자마다 뺀다. 1km 넘게 보이는 명소는 늘 그린다. */
const ours = (object, kindOf) => object.layers.mask === 1 << detailLayer && !object.userData.reserved && !(object.userData.range?.[1] > 1000) && small.has(kindOf(object));

/** 여럿 세운 모형은 꼭짓점에서 접는다. */
export const propFold = kindOf => ({ uniforms: { cheatTank: tankAt }, takes: (_, object) => Boolean(object?.isInstancedMesh && ours(object, kindOf)), vertex: text => atEnd(text, `#ifdef USE_INSTANCING\n  if (${fromTank} >= ${half.toFixed(1)}) ${folded}\n#endif`) });

/** 합친 메시는 게임이 쓰는 칸의 잠(`spans.asleep`, detail-range/squares.js)을 잠깐 고쳐 먼 칸을 뺀다. 보낼 칸은 그리기 직전에 고르므로(world-real/part-spans.js) 고친 채로 한 번 더 고르게 한다. */
export function openFarProps({ renderer, acts, count, sorting }) {
  const send = renderer.renderBufferDirect, known = new WeakMap(), put = [], { value: tank } = tankAt;
  let on = false, turn = 0, x = Infinity, z = 0;
  const kindOf = object => sorting.ofMap(object);
  /** 이 메시에서 112m보다 먼 칸의 번호. 전차가 4m 움직일 때마다 다시 고른다. */
  function beyond(object) {
    let each = known.get(object);
    if (!each) known.set(object, each = { turn: -1, far: [], ours: Boolean(object.geometry.userData.spans?.asleep && ours(object, kindOf)) });
    if (!each.ours || each.turn === turn) return each.far;
    each.turn = turn; each.far.length = 0;
    const { count: n, boxes } = object.geometry.userData.spans, { elements } = object.matrixWorld, px = x - elements[12], pz = z - elements[14];
    for (let i = 0, b = 0; i < n; i++, b += 6) if (Math.hypot(Math.max(boxes[b] - px, 0, px - boxes[b + 3]), Math.max(boxes[b + 2] - pz, 0, pz - boxes[b + 5])) >= half) each.far.push(i);
    return each.far;
  }
  const mine = (camera, from, geometry, material, object, group) => {
    const far = on && from && !material.isMeshDepthMaterial && object.geometry?.userData.spans ? beyond(object) : undefined;
    if (!far?.length) { send.call(renderer, camera, from, geometry, material, object, group); return; }
    const { asleep } = object.geometry.userData.spans;
    for (const i of far) if (!asleep[i]) { asleep[i] = 1; put.push(i); }
    if (put.length) {
      try { object.onBeforeRender(renderer, from, camera, geometry, material, group); } finally { for (const i of put) asleep[i] = 0; }
      count('propHalf', put.length);
      put.length = 0;
    }
    send.call(renderer, camera, from, geometry, material, object, group);
  };
  if (send) renderer.renderBufferDirect = mine;
  return {
    ready() {},
    changed() { on = acts.has('propHalf'); },
    frame() { if (on && Math.hypot(tank.x - x, tank.z - z) >= step) { ({ x, z } = tank); turn++; } },
    close() { on = false; if (renderer.renderBufferDirect === mine) renderer.renderBufferDirect = send; },
  };
}
