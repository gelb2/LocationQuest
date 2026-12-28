// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 먼 차, 간판, 거리 시설의 상자는 한 메시에 함께 있다(world-real/detail-range/boxes.js). 끈 종류의 상자만 빼고 나머지를 원래 차례로 당겨 보낸다.
// 게임이 고른 상자는 그대로 두고 메시의 배열만 고친다. 다시 켜면 게임이 고른 것에서 통째로 되돌아온다.
import { page } from '../../world-real/detail-range/boxes.js';
import { detailReach } from '../../world-real/detail-range/names.js';
import { sendRange } from '../../world-real/prop-sets.js';
import { boxKind, streetKinds } from '../parts/kinds.js';
import { tankAt } from './repaint.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:box-rows');
const half = detailReach / 2, step = 4;

/** `boxes` 는 지도의 상자 묶음, `hide` 는 끈 종류, `acts` 는 켠 일이다. 묶음이 없는 장면에서는 하는 일이 없다. */
export function openBoxRows({ boxes, hide, acts }) {
  const known = new Map(), lost = new Set(), { value: tank } = tankAt, plain = boxes?.send, mesh = boxes?.mesh;
  const lines = mesh ? [mesh.instanceMatrix, mesh.instanceColor, ...Object.values(mesh.geometry.attributes).filter(each => each.isInstancedBufferAttribute)] : [];
  let chosen = '', near = false, x = 0, z = 0, cut = 0;
  function kindOf(from) {
    let kind = known.get(from);
    if (!kind) known.set(from, kind = boxKind(from));
    return kind;
  }
  /** 메시에 이어 붙인 차례대로 훑어 뺄 상자의 자리를 뒤의 것으로 채운다. */
  function trim() {
    const { shelf, owners } = boxes, { from, matrix, next } = shelf;
    let row = 0, kept = 0;
    for (const own of owners) for (let at = own.first, left = own.count; left > 0; at = next[at], left -= page) {
      for (let slot = at * page, end = slot + Math.min(left, page); slot < end; slot++, row++) {
        const kind = kindOf(from[slot]);
        if (hide.has(kind)) { lost.add(kind); continue; }
        if (near && Math.hypot(matrix[slot * 16 + 12] - x, matrix[slot * 16 + 14] - z) >= half) { cut++; continue; }
        if (kept !== row) for (const { array, itemSize } of lines) array.copyWithin(kept * itemSize, row * itemSize, (row + 1) * itemSize);
        kept++;
      }
    }
    if (kept === row) return;
    // 모두 빠져도 메시는 보이는 채로 둔다. 그리기 명령은 switches.js 가 세고 나서 보내지 않는다.
    mesh.count = kept;
    if (kept) for (const each of lines) sendRange(each, kept * each.itemSize);
  }
  /** 게임이 새로 이어 붙인 장에만 거른다. */
  function send() {
    const { version } = mesh.instanceMatrix;
    plain.call(boxes);
    if (mesh.visible && version === mesh.instanceMatrix.version) return;
    lost.clear(); cut = 0;
    if (chosen && mesh.visible) trim();
  }
  /** 카메라가 멈춰 있어도 게임이 고른 상자를 처음부터 다시 이어 붙이게 한다. */
  function again() {
    boxes.owners.values().next().value?.told();
    boxes.send();
  }
  if (boxes) boxes.send = send;
  return {
    mesh,
    /** 끈 종류나 켠 일이 바뀌었다. */
    changed() {
      if (!boxes) return;
      near = acts.has('propHalf'); ({ x, z } = tank);
      const next = (near ? 'near ' : '') + [...streetKinds].filter(kind => hide.has(kind)).join(' ');
      if (next === chosen) return;
      chosen = next;
      again();
    },
    /** 전차가 4m 움직일 때마다 112m 밖의 상자를 다시 고른다. */
    frame() { if (near && Math.hypot(tank.x - x, tank.z - z) >= step) { ({ x, z } = tank); again(); } },
    /** 묶음을 그리는 장에 빠진 종류와 112m 밖이라 빠진 상자를 센다. 보낼 것이 남았으면 참이다. */
    told(hidden, count) {
      for (const kind of lost) hidden(kind);
      if (cut) count('propHalf', cut);
      return mesh.count > 0;
    },
    close() {
      if (!boxes) return;
      chosen = ''; near = false;
      if (boxes.send === send) boxes.send = plain;
      again();
    },
  };
}
