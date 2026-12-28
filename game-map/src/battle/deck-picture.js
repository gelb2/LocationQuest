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
import { battleWork } from './work.js';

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
    for (const { at, start, count } of (deck ? [deck.id, ...twins] : ['strip/' + strip.id]).flatMap(id => tile.owned?.get(id) ?? [])) blank(at, start * 3, count * 3);
    if (!deck) return field.shade();
    const [ox, oz] = tile.offset, box = boxOf({ ring: deck.ring }), whole = { ring: deck.ring.map(([x, z]) => [x + ox, z + oz]), holes: [], box: box.map((v, i) => v + (i % 2 ? oz : ox)) }, m = railMatrix;
    const onDeck = (x, y, z) => Math.abs(y - deck.deckY) < 2 && gap(whole, x + ox, z + oz) < .8;
    // 다 지은 조각의 난간은 거리별 묶음이 갖고 있다. 다시 짓는 조각은 아직 묶음에 들지 않았다.
    if (group === tile.group) tile.details?.take((x, z, mesh, matrices, at) => mesh.userData.rails && onDeck(x, matrices[at + 13], z), [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2, Math.max(box[2] - box[0], box[3] - box[1]) / 2 + 2]);
    group.traverse(mesh => {
      // 난간은 상자 인스턴스다.
      if (!mesh.userData.rails || mesh.geometry.attributes.lodDither) return;
      for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); const e = m.elements; if (onDeck(e[12], e[13], e[14])) { mesh.setMatrixAt(i, m.makeScale(0, 0, 0)); mesh.instanceMatrix.needsUpdate = true; } }
    });
    field.shade();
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
