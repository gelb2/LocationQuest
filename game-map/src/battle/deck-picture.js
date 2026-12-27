// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 끊긴 다리의 그림. 합친 메쉬에서 그 다리만 지우고, 지도가 그 다리를 지을 때 쓴 함수로 만든 상판·옆면·난간·차선을 칸마다 잘라 세운다.
import { Matrix4 } from 'three';
import { blank, readable } from '../gpu-arrays.js';
import { boxOf } from '../mapped/area-index.js';
import { drivingLines } from '../mapped/bridge-details.js';
import { assembleBridges } from '../world-real/bridges.js';
import { ownRail } from '../world-real/crossings.js';
import { assembleRoadPaint } from '../world-real/roads.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { withCutPoints } from './cut-points.js';
import { bindPiece, clipEach, cutCollector, eachPiece, soup } from './cut.js';
import { slice } from './deck-spans.js';
import { gap } from './ground.js';
import { spanBox } from './ruin-merged.js';
import { addBox, emptyBox } from './shadow-patch.js';
import { battleWork } from './work.js';

const gone = new Float64Array(6);

export function deckPicture(mats, strips) {
  const railMatrix = new Matrix4(), seen = new Set();
  /** 합친 메쉬에서 다리를 지우고, 같은 그림을 칸의 절반마다 나눠 세운다. */
  function split(bridge) {
    if (bridge.split) return;
    bridge.split = true;
    draw(bridge);
    hide(bridge);
  }
  function draw(bridge) {
    const { deck, tile, spans } = bridge, [ox, oz] = tile.offset, { data } = tile, made = cutCollector();
    withCutPoints(() => {
      assembleBridges(made, [deck], data.surface.water, mats, data.elevation.waterY, ownRail(data), drivingLines(data.mobility.roads, data.viaducts?.strips));
      assembleRoadPaint(made, { mobility: { roads: [], bridges: [deck] } }, () => deck.deckY, mats);
    });
    const work = battleWork(), mark = work.mark(), shift = [ox, 0, oz];
    const parts = made.children.filter(mesh => !mesh.material.transparent).map(mesh => ({ from: soup(mesh, shift, undefined, work), material: mesh.material }));
    for (const b of spans) {
      const middle = (b.low + b.high) / 2, { dir } = b;
      b.halves = [[b.low, middle, 1], [middle, b.high, -1]].map(([from, to, inner]) => {
        const ring = slice(b.ring, dir, from, to);
        if (!ring) return undefined;
        const ps = ring.slice(0, -1), center = [0, 1].map(axis => ps.reduce((s, p) => s + p[axis], 0) / ps.length), half = { center, ring, holes: b.holes ?? [], box: boxOf({ ring }), inner, half: (to - from) / 2 };
        const grp = strips.take(half, b);
        for (const part of parts) {
          clipEach(part.from, [[dir[0], 0, dir[1], from - (from === spans[0].low ? 1 : 0)], [-dir[0], 0, -dir[1], -to - (to === spans.at(-1).high ? 1 : 0)]], work, cut => eachPiece(cut, part.material, [center[0], deck.deckY, center[1]], mesh => bindPiece(mesh, grp)));
        }
        grp.position.set(center[0], deck.deckY, center[1]);
        return half;
      }).filter(Boolean);
    }
    work.rewind(mark);
  }

  function hide({ deck, strip, tile, twins = [] }, group = tile.group) {
    emptyBox(gone);
    for (const id of deck ? [deck.id, ...twins] : ['strip/' + strip.id]) {
      spanBox(gone, tile, id);
      for (const { at, start, count } of tile.owned?.get(id) ?? []) blank(at, start * 3, count * 3);
    }
    if (!deck) return field.shade(gone);
    const [ox, oz] = tile.offset, whole = { ring: deck.ring.map(([x, z]) => [x + ox, z + oz]), holes: [], box: boxOf({ ring: deck.ring }).map((v, i) => v + (i % 2 ? oz : ox)) }, m = railMatrix;
    group.traverse(mesh => {
      // 난간과 연석은 상자 인스턴스다.
      if (!mesh.userData.rails) return;
      for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); const e = m.elements; if (Math.abs(e[13] - deck.deckY) < 2 && gap(whole, e[12] + ox, e[14] + oz) < .8) { mesh.setMatrixAt(i, m.makeScale(0, 0, 0)); mesh.instanceMatrix.needsUpdate = true; } }
    });
    // 난간과 연석은 상판의 윤곽에서 0.8m 안, 상판에서 2m 안에 선다.
    const [w, n, e, so] = whole.box;
    field.shade(addBox(gone, w - 1.5, deck.deckY - 2, n - 1.5, e + 1.5, deck.deckY + 4, so + 1.5));
  }
  /** 끊긴 칸 위에 사진으로 만든 난간처럼 따로 세운 것을 지운다. */
  function clearOver(b, group = b.bridge.tile.group) {
    const [ox, oz] = b.bridge.tile.offset, range = { ring: b.ring, holes: b.holes ?? [], box: b.box };
    group.traverse(mesh => {
      if (mesh.name === 'Footbridges') return; // 이 메쉬는 자기 칸의 버텍스만 접는다.
      if (mesh.name === 'Lamp pools') {
        // 상판 바닥에 비친 등불의 빛.
        for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, railMatrix); const e = railMatrix.elements; if (Math.abs(e[13] - b.baseY - b.h) < 2 && gap(range, e[12] + ox, e[14] + oz) < .7) { mesh.setMatrixAt(i, railMatrix.makeScale(0, 0, 0)); mesh.instanceMatrix.needsUpdate = true; } }
        return;
      }
      const { geometry } = mesh, at = geometry?.attributes.position, box = geometry?.boundingBox;
      if (!geometry?.userData.kept && !geometry?.userData.halos || !readable(at) || mesh.isInstancedMesh || seen.has(at)) return;
      seen.add(at);
      if (box && (box.max.x + ox < b.box[0] - 2 || box.min.x + ox > b.box[2] + 2 || box.max.z + oz < b.box[1] - 2 || box.min.z + oz > b.box[3] + 2)) return;
      const { array } = at;
      let changed = false;
      for (let i = 0; i < at.count; i++) {
        const y = array[i * 3 + 1];
        if (y > b.baseY - .8 && y < b.baseY + b.h + (mesh.isPoints ? 12 : 4.5) && gap(range, array[i * 3] + ox, array[i * 3 + 2] + oz) < (mesh.isPoints ? 2 : .7)) {
          // 등불의 빛무리는 점이라 한곳에 모으면 거기서 빛난다. 땅 밑 멀리 내린다.
          if (mesh.isPoints) array[i * 3 + 1] = -1e4; else array[i * 3] = array[i * 3 + 1] = array[i * 3 + 2] = 0;
          changed = true;
        }
      }
      if (changed) { at.clearUpdateRanges(); at.needsUpdate = true; }
    });
    seen.clear();
  }
  return { split, draw, hide, clearOver };
}
