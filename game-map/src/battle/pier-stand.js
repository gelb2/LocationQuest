// 정본: [다리 기둥 밀기](../../../design/BATTLE-CANON.md#다리-기둥-밀기)
// 다리 기둥. 버티는 시간이 다 닳으면 무너지고 받치던 칸이 내려앉는다.
// 상판 칸과 따로 담는다: 길 찾기·사격·시야는 기둥을 보지 않고, 전차의 몸만 그려진 기둥 자리에서 걸린다.
import { Matrix4, Vector3 } from 'three';
import { blank } from '../gpu-arrays.js';
import { areaIndex, boxIndex, boxOf } from '../mapped/area-index.js';
import { deckThickness } from '../mapped/bridge-details.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { roadIsFootpath } from '../mapped/road-roles.js';
import { audio } from '../../../game-mode/src/audio/index.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { spawnBuildingDebris, spawnFloorDust } from '../../../game-mode/src/world/buildings.js';
import { underDeck } from './deck-gap.js';
import { groundGrid } from './ground-grid.js';
import { gap } from './ground.js';
import { holdOf } from './hold.js';
import { spanBox } from './ruin-merged.js';
import { addBox, emptyBox } from './shadow-patch.js';

const gone = new Float64Array(6);

const soffit = (b, x, z) => b.topAt ? b.topAt(x, z) - b.depth : b.deckY - deckThickness;
/** 조각의 차도. 점마다 그 위를 덮은 차도 면을 찾는다. */
function roadsOf(tile) {
  const at = boxIndex((tile.data.mobility.roads ?? []).filter(road => !roadIsFootpath(road)).map(road => [...boxOf(road), road]));
  return (x, z) => at(x, z).filter(([w, n, e, s, road]) => x >= w && x <= e && z >= n && z <= s && containsPoint(road, [x, z]));
}
/** 차도 한가운데 그려진 기둥인지(지도 자료의 결함). 고가의 길은 지면 도로에서 이미 빠졌으므로 교각을 덮은 차도는 모두 밑길이다.
 * 지상 다리는 상판이 나르는 제 길이 기둥을 덮으므로 다리를 가로지르는 차도만 센다. 물속은 차도가 아니다. */
function inRoad(tile, record, x, z) {
  if (tile.wetAt(x, z)) return false;
  const over = tile.roadsAt(x, z);
  if (record.id || !over.length) return over.length > 0;
  const [ax, az] = record.at[0], [bx, bz] = record.at.at(-1), long = Math.hypot(bx - ax, bz - az) || 1, dx = -(bz - az) / long, dz = (bx - ax) / long; // 상판의 길이 방향
  return over.some(([, , , , road]) => (road.centerlines ?? []).some(line => line.some((q, i) => {
    if (!i) return false;
    const [px, pz] = line[i - 1], u = q[0] - px, v = q[1] - pz, length = u * u + v * v, t = length ? Math.max(0, Math.min(1, ((x - px) * u + (z - pz) * v) / length)) : 0;
    return length && Math.hypot(x - px - u * t, z - pz - v * t) < road.widthM / 2 && Math.abs(u * dx + v * dz) < .9 * Math.sqrt(length);
  })));
}

export function standingPiers() {
  const posts = groundGrid(), held = [], felled = new Map(), worn = new Map(), zero = new Vector3(), pierMatrix = new Matrix4();
  /** 기둥 머리가 받치는 칸들. 칸 경계에 선 기둥은 양쪽 두 칸을 받친다. 겹쳐 지나가는 다른 층의 상판은 뺀다. */
  function heldBy(pier) {
    held.length = 0;
    for (const c of pier.heads) for (const b of field.cellOf(c.x, c.z)) if (b.isDeck && !held.includes(b) && gap(b, c.x, c.z) < c.r && Math.abs(soffit(b, c.x, c.z) - c.top) < underDeck) held.push(b);
    return held;
  }
  /** 처음 닿을 때 땅의 높이를 재고 버티는 시간을 정한다. 기준은 건물과 같은 부피: 받치는 칸의 바닥 면적 × 상판 높이. 한강 다리의 기둥은 밀리지 않는다. */
  function measure(c) {
    const spans = heldBy(c.pier);
    if (!spans.length) return false;
    if (spans.some(b => b.lasting)) { for (const each of c.pier.columns) each.state = 'lasting'; return false; }
    const area = spans.reduce((sum, b) => sum + b.w * b.d, 0), deckY = Math.min(...spans.map(b => b.topAt ? b.topAt(c.x, c.z) : b.deckY));
    for (const each of c.pier.columns) {
      each.baseY = field.land(each.x, each.z);
      each.h = Math.max(0, each.top - each.baseY);
      each.isTall = each.h > 16;
      each.hold = holdOf(area, Math.max(0, deckY - each.baseY));
      each.roof = deckY - underDeck;   // 이보다 높이 있는 전차는 다리 위에 있다
      each.measured = true;
    }
    return true;
  }
  /** 전차를 막는 기둥인지. 처음 물을 때 잰다. */
  const stands = c => c.state === 'intact' && !c.inRoad && (c.measured || measure(c)) && c.h > 0;
  /** 조각에 들어온 기둥 그림의 자리를 전차가 밀 수 있게 적는다. */
  function join(tile, group) {
    const [ox, oz] = tile.offset, piers = tile.piers ??= [];
    if (group.userData.piers && !tile.roadsAt) { const wet = areaIndex(tile.data.surface.water); tile.roadsAt = roadsOf(tile); tile.wetAt = (x, z) => Boolean(wet(x, z)); }
    for (const record of group.userData.piers ?? []) {
      const key = tile.id + '|' + record.at[0].map(Math.round).join(), pier = { key, tile, id: record.id, columns: [] };
      // 같은 다리가 자료에 두세 번 들어 있으면 기둥도 겹쳐 선다. 하나로 센다.
      if (piers.some(other => other.key === key)) continue;
      pier.columns = record.at.map(([px, pz]) => {
        const x = px + ox, z = pz + oz, r = record.r, ring = Array.from({ length: 9 }, (_, i) => [x + r * Math.cos(i * Math.PI / 4), z + r * Math.sin(i * Math.PI / 4)]);
        const c = { isPier: true, pier, inRoad: inRoad(tile, record, px, pz), x, z, r, top: record.top, ring, holes: [], box: [x - r, z - r, x + r, z + r], w: r * 2, d: r * 2, h: 0, baseY: 0, hold: 0, pushed: 0, push: null, shake: 0, state: felled.has(key) ? 'ruined' : 'intact', measured: false, fall: () => fell(pier) };
        posts.place(c);
        return c;
      });
      // 차도를 넘어 선 두 기둥은 상판 밖에 있어 상판 가운데에서 받치는 칸을 찾는다.
      pier.heads = record.under ? [{ x: record.under[0] + ox, z: record.under[1] + oz, r: record.r, top: record.top }] : pier.columns;
      worn.get(key)?.forEach((pushed, i) => { if (pier.columns[i]) pier.columns[i].pushed = pushed; });
      worn.delete(key);
      piers.push(pier);
    }
    for (const pier of piers) if (felled.has(pier.key)) erase(pier, group);
  }
  /** 무너진 기둥의 그림을 지운다. 고가의 교각은 합친 메쉬의 제 구간, 나머지는 기둥과 머리보 인스턴스다. */
  function erase(pier, group = pier.tile.group) {
    if (pier.id) {
      for (const { at, start, count } of pier.tile.owned?.get(pier.id) ?? []) blank(at, start * 3, count * 3);
      return;
    }
    const [ox, oz] = pier.tile.offset, m = pierMatrix, { columns } = pier, first = columns[0], last = columns.at(-1), midX = (first.x + last.x) / 2, midZ = (first.z + last.z) / 2;
    group.traverse(mesh => {
      if (!mesh.userData.support) return;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m);
        const e = m.elements, x = e[12] + ox, z = e[14] + oz;
        if (Math.hypot(x - midX, z - midZ) < .1 || columns.some(c => Math.hypot(x - c.x, z - c.z) < .1)) { mesh.setMatrixAt(i, m.makeScale(0, 0, 0)); mesh.instanceMatrix.needsUpdate = true; }
      }
    });
  }
  /** 기둥이 무너지고, 받치던 칸이 내려앉는다. */
  function fell(pier) {
    if (felled.has(pier.key)) return;
    felled.set(pier.key, pier.tile.id);
    for (const c of pier.columns) {
      c.state = 'ruined';
      spawnFloorDust(c.x, c.baseY, c.z, Math.max(c.w, c.d) * .5, 16);
      spawnBuildingDebris(c.x, c.baseY, c.z, c.w, c.h, c.d, 24, zero);
    }
    erase(pier);
    // 기둥과 그 위의 머리보다.
    emptyBox(gone);
    if (pier.id) spanBox(gone, pier.tile, pier.id);
    for (const { box: [w, n, e, s], baseY, top } of pier.columns) addBox(gone, w - 2, baseY - 1, n - 2, e + 2, top + 2, s + 2);
    field.shade(gone);
    let dropped = false;
    for (const b of heldBy(pier)) if (b.state === 'intact') { dropped = true; b.state = 'collapsing'; b.fall(); }
    if (!dropped) audio.playBuildingCollapse(false);
  }
  return {
    join, stands, near: posts.near,
    /** 조각을 떠날 때 그 조각의 기둥을 치운다. */
    leave(tile) {
      for (const pier of tile.piers ?? []) {
        pier.columns.forEach(posts.unplace);
        // 밀다 만 기둥은 건물처럼 버틴 시간이 준 채로 있다.
        if (!felled.has(pier.key) && pier.columns.some(c => c.pushed)) worn.set(pier.key, pier.columns.map(c => c.pushed));
      }
      tile.piers = tile.roadsAt = tile.wetAt = undefined;
    },
    /** 무너진 기둥과 밀다 만 시간을 잊고, 기둥이 무너졌던 조각의 번호를 돌려준다. */
    forget() { const tiles = [...felled.values()]; felled.clear(); worn.clear(); return tiles; },
  };
}
