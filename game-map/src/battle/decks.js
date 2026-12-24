// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 지도의 다리를 교각 자리에서 칸으로 나눈다. 칸마다 체력이 있고, 부서진 칸은 가운데가 꺾여 내려앉는다.
// 처음 맞은 다리만 합친 메쉬에서 지우고, 지도가 그 다리를 지을 때 쓴 함수로 만든 상판·옆면·난간·차선을 칸마다 잘라 세운다.
import * as THREE from './three.js';
import { readable } from '../gpu-arrays.js';
import { areaIndex, boxIndex, boxOf } from '../mapped/area-index.js';
import { bridgeRails, deckThickness, drivingLines } from '../mapped/bridge-details.js';
import { bridgeSites } from '../mapped/bridge-sites.js';
import { containsAt, containsPoint } from '../mapped/polygon-coverage.js';
import { roadIsFootpath } from '../mapped/road-roles.js';
import { assembleBridges } from '../world-real/bridges.js';
import { ownRail } from '../world-real/crossings.js';
import { withCutPoints } from './cut-points.js';
import { assembleRoadPaint } from '../world-real/roads.js';
import { bindPiece, clipEach, cutCollector, eachPiece, soup } from './cut.js';
import { battleWork } from './work.js';
import { gap, place, touch, unplace } from './ground.js';
import { isLasting, stripSpans } from './strip-shape.js';
import { wireStrips } from './strips.js';
import { underDeck } from './bridge-route.js';
import { groundGrid } from './ground-grid.js';
import { holdOf } from './hold.js';
import { upright } from './wall-damage.js';
import { audio } from '../../../game-mode/src/audio/index.js';
import { crushedWrecks } from '../../../game-mode/src/enemies/assets.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { late } from '../../../game-mode/src/late.js';
import { rubbleMat, spawnBuildingDebris, spawnFloorDust } from '../../../game-mode/src/world/buildings.js';

/** 다각형에서 축(dir) 방향 거리가 low..high 인 부분. */
function slice(ring, dir, low, high) {
  let points = ring.slice(0, -1);
  for (const [limit, sign] of [[low, 1], [high, -1]]) {
    const next = [], side = p => sign * (p[0] * dir[0] + p[1] * dir[1] - limit);
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length], sa = side(a), sb = side(b);
      if (sa >= 0) next.push(a);
      if (sa * sb < 0) { const t = sa / (sa - sb); next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    });
    points = next;
    if (points.length < 3) return undefined;
  }
  return [...points, points[0]];
}
const lengthOf = ({ start, end }) => Math.hypot(end[0] - start[0], end[1] - start[1]);
const falling = [];

export function wireDecks(renderer, world) {
  const axis = new THREE.Vector3(), zero = new THREE.Vector3(), railMatrix = new THREE.Matrix4(), { mats } = world, kept = new Map();   // 다리 열쇠 → 칸들. 조각을 떠났다 돌아와도 끊긴 채로 있다
  const redraw = () => field.shade(), strips = wireStrips({ mats, lost: lift }), shut = new Map(); // 고가 열쇠 → 끊긴 칸의 번호
  /** 칸 하나가 갖는 값. 한강을 건너는 다리는 체력이 줄지 않는다(사용자 지시). */
  const spanOf = (bridge, item, part, own) => {
    const b = {
      isDeck: true, bridge, lasting: isLasting(item), part, isTall: true, isLandmark: false, facadeMat: rubbleMat, group: null, coreMesh: null, tiers: [], craters: [], rubbleMesh: null, hitMeshes: [], ruinH: 0, under: 0,
      damageStage: 0, state: 'intact', shake: 0, hitCooldown: 0, smokeAcc: 0, leanAxis: upright, leanAngle: 0, targetLean: 0, halves: [],
      fall: () => breakSpan(b), ...own,
    };
    // 교량 체력은 시안에 없어 높은 건물의 식(280 + 높이×3.5)에 상판 높이를 넣었다. 땅의 높이는 처음 물을 때 잰다.
    b.hp = b.maxHp = b.lasting ? Infinity : 280;
    return b;
  };

  /** 다리 하나의 칸 목록. 그림은 처음 맞을 때 나눈다. */
  function spansOf(tile, deck, sites) {
    const [ox, oz] = tile.offset, ring = deck.ring.map(([x, z]) => [x + ox, z + oz]), rails = bridgeRails(deck, tile.data.surface.water), way = [...rails].sort((a, b) => lengthOf(b) - lengthOf(a))[0];
    let dir = [1, 0];
    if (way) { const length = lengthOf(way); dir = [(way.end[0] - way.start[0]) / length, (way.end[1] - way.start[1]) / length]; }
    // 교각 자리는 지도의 pierRows 와 같다: 사진으로 확인한 다리는 기록한 칸 수, 나머지는 난간 길이의 30%와 70%.
    const site = sites.find(item => item.deck === deck), cuts = [];
    if (way && deck.crossesWater && deck.role === 'official_deck_outline' && lengthOf(way) > 18) {
      const from = (way.start[0] + ox) * dir[0] + (way.start[1] + oz) * dir[1], parts = site ? Array.from({ length: site.spans - 1 }, (_, i) => (i + 1) / site.spans) : [.3, .7];
      cuts.push(...parts.map(part => from + lengthOf(way) * part));
    }
    const along = ring.map(([x, z]) => x * dir[0] + z * dir[1]), ends = [Math.min(...along), ...cuts, Math.max(...along)], out = [], bridge = { deck, tile, spans: out, split: false };
    for (let i = 0; i + 1 < ends.length; i++) {
      const [low, high] = [ends[i], ends[i + 1]], part = slice(ring, dir, low, high);
      if (!part || high - low < .5) continue;
      const points = part.slice(0, -1), x = points.reduce((s, p) => s + p[0], 0) / points.length, z = points.reduce((s, p) => s + p[1], 0) / points.length;
      out.push(spanOf(bridge, deck, out.length + 1, {
        name: deck.name ?? '이름 없는 다리', deck, deckY: deck.deckY, ring: part, holes: [], box: boxOf({ ring: part }), x, z, yaw: -Math.atan2(dir[1], dir[0]), w: high - low, d: deck.widthM, low, high, dir, baseY: deck.deckY - deckThickness, h: deckThickness,
      }));
    }
    return bridge;
  }

  /** 고가 하나의 칸들. 끊긴 적이 있으면 끊긴 채로 세운다. */
  function stripOf(tile, strip) {
    const bridge = { strip, tile, split: false }, { spans, rows, marks } = stripSpans(strip, tile.offset), broken = shut.get(tile.id + '|' + strip.id);
    Object.assign(bridge, { rows, marks, spans: spans.map((own, i) => spanOf(bridge, strip, i + 1, { name: strip.name ?? (strip.kind === 'viaduct' ? '고가도로' : '이름 없는 다리'), yaw: -Math.atan2(own.dir[1], own.dir[0]), ...own })) });
    for (const b of broken ? bridge.spans.filter(({ part }) => broken.has(part)) : []) { b.state = 'ruined'; strips.halve(b); for (const half of b.halves) lay(b, half); }
    if (broken) { bridge.split = true; strips.rest(bridge); }
    return bridge;
  }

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
      assembleBridges(made, [deck], data.surface.water, mats, data.elevation.waterY, ownRail(data), drivingLines(data.mobility.roads));
      assembleRoadPaint(made, { mobility: { roads: [], bridges: [deck] } }, () => deck.deckY, mats);
    });
    const work = battleWork(), mark = work.mark(), shift = [ox, 0, oz];
    const parts = made.children.filter(mesh => !mesh.material.transparent).map(mesh => ({ from: soup(mesh, shift, undefined, work), material: mesh.material }));
    for (const b of spans) {
      const middle = (b.low + b.high) / 2, { dir } = b;
      b.halves = [[b.low, middle, 1], [middle, b.high, -1]].map(([from, to, inner]) => {
        const ring = slice(b.ring, dir, from, to);
        if (!ring) return undefined;
        const ps = ring.slice(0, -1), center = [0, 1].map(axis => ps.reduce((s, p) => s + p[axis], 0) / ps.length), half = { center, ring, holes: [], box: boxOf({ ring }), inner, half: (to - from) / 2 };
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
  /** 돌아온 조각의 다리. 떠나 있는 동안 그림을 내준 칸이 있으면 다시 짓는다. */
  function reopen(bridge) {
    const { spans } = bridge;
    for (const b of spans) b.away = false;
    if (!bridge.split || spans.every(b => b.halves.every(half => half.grp))) return;
    for (const b of spans) drop(b);
    draw(bridge);
    for (const b of spans) if (b.state !== 'intact') { b.state = 'ruined'; for (const half of b.halves) lay(b, half); }
  }

  function hide({ deck, strip, tile, twins = [] }, group = tile.group) {
    for (const { at, start, count } of (deck ? [deck.id, ...twins] : ['strip/' + strip.id]).flatMap(id => tile.owned?.get(id) ?? [])) if (at.array) { at.array.fill(0, start * 3, (start + count) * 3); at.addUpdateRange(start * 3, count * 3); at.needsUpdate = true; }
    if (!deck) return redraw();
    const [ox, oz] = tile.offset, whole = { ring: deck.ring.map(([x, z]) => [x + ox, z + oz]), holes: [], box: boxOf({ ring: deck.ring }).map((v, i) => v + (i % 2 ? oz : ox)) }, m = railMatrix;
    group.traverse(mesh => {
      // 난간과 연석은 상자 인스턴스다.
      if (!mesh.userData.rails) return;
      for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); const e = m.elements; if (Math.abs(e[13] - deck.deckY) < 2 && gap(whole, e[12] + ox, e[14] + oz) < .8) { mesh.setMatrixAt(i, m.makeScale(0, 0, 0)); mesh.instanceMatrix.needsUpdate = true; } }
    });
    redraw();
  }
  /** 끊긴 칸 위에 사진으로 만든 난간처럼 따로 세운 것을 지운다. */
  function clearOver(b, group = b.bridge.tile.group) {
    const [ox, oz] = b.bridge.tile.offset, seen = new Set(), range = { ring: b.ring, holes: [], box: b.box };
    group.traverse(mesh => {
      const { geometry } = mesh, at = geometry?.attributes.position, box = geometry?.boundingBox;
      if (!geometry?.userData.kept || !readable(at) || mesh.isInstancedMesh || seen.has(at)) return;
      seen.add(at);
      if (box && (box.max.x + ox < b.box[0] - 2 || box.min.x + ox > b.box[2] + 2 || box.max.z + oz < b.box[1] - 2 || box.min.z + oz > b.box[3] + 2)) return;
      const { array } = at;
      let changed = false;
      for (let i = 0; i < at.count; i++) {
        const y = array[i * 3 + 1];
        if (y > b.baseY - .8 && y < b.baseY + b.h + 4.5 && gap(range, array[i * 3] + ox, array[i * 3 + 2] + oz) < .7) { array[i * 3] = array[i * 3 + 1] = array[i * 3 + 2] = 0; changed = true; }
      }
      if (changed) { at.clearUpdateRanges(); at.needsUpdate = true; }
    });
  }

  /** 떨어진 조각이 멈추는 기울기와 높이. */
  function restOf(b, half) {
    const bed = field.land(...half.center), under = Math.max(0, b.deckY - bed), tilt = Math.min(.3, Math.atan2(under * .55, half.half * 2));
    return { tilt: tilt * half.inner, rest: Math.min(b.deckY, bed + .4 + half.half * Math.sin(tilt) * .9) };
  }
  /** 떨어진 조각을 멈춘 자리에 놓고 밟을 수 있는 면으로 만든다. */
  function lay(b, half, { tilt, rest } = restOf(b, half)) {
    const { grp, center, ring, box } = half, { dir } = b, slope = Math.tan(tilt), face = { ring, holes: [] };
    if (!grp) return; // 그림을 내준 조각은 밟는 면도 없다
    grp.position.y = rest;
    grp.quaternion.setFromAxisAngle(axis.set(dir[1], 0, -dir[0]), tilt);
    half.slab = { b, top: (x, z) => x < box[0] || x > box[2] || z < box[1] || z > box[3] || !containsAt(face, x, z) ? -Infinity : rest - ((x - center[0]) * dir[0] + (z - center[1]) * dir[1]) * slope };
    field.slabs.push(half.slab);
  }

  /** 칸이 끊긴다. 두 조각이 가운데부터 꺾여 떨어지고, 올라가 있던 유닛은 받칠 것이 없어져 같이 떨어진다. */
  function breakSpan(b) {
    if (b.lasting) return;
    const { strip, tile } = b.bridge;
    if (strip) {
      const key = tile.id + '|' + strip.id;
      if (!shut.has(key)) shut.set(key, new Set());
      shut.get(key).add(b.part);
      strips.halve(b);
      strips.rest(b.bridge);
      if (!b.bridge.split) { b.bridge.split = true; hide(b.bridge); }
    } else { split(b.bridge); kept.set(tile.id + '|' + b.deck.id, b.bridge); }
    b.craters.length = 0;
    audio.playBuildingCollapse(true);
    late.camShake = Math.min(.65, late.camShake + .36);
    spawnFloorDust(b.x, b.deckY, b.z, Math.max(b.w, b.d) * .5, 16);
    spawnBuildingDebris(b.x, b.deckY - 1, b.z, b.w, 1.5, b.d, 24, zero);
    clearOver(b);
    const inside = (x, z) => gap(b, x, z) < .3;
    for (const half of b.halves) falling.push({ b, half, y: half.grp?.position.y ?? b.deckY, v: 0, angle: 0, ...restOf(b, half) });
    field.onCollapse(b);
    field.navigation?.cut(b);
    field.closeRoads(b);
    field.clearStreet(inside);
    for (const w of crushedWrecks) if (inside(w.root.position.x, w.root.position.z)) w.baseY = w.root.position.y = field.land(w.root.position.x, w.root.position.z);
    redraw();
  }

  // 다리 기둥. 전차가 밀면 건물과 같은 걸음(field.ram)으로 버티는 시간이 닳고, 다 닳으면 받치던 칸이 내려앉는다.
  // 상판 칸과 따로 담는다: 길 찾기·사격·시야는 기둥을 보지 않고, 전차의 몸만 그려진 기둥 자리에서 걸린다.
  const posts = groundGrid(), touching = [], held = [], felled = new Map(), travel = new THREE.Vector3(), contact = new THREE.Vector3();
  const looking = [], beside = [0, 0];
  let body = 0; // 전차의 충돌 반지름. 원본 resolveTankBuildingCollisions 가 건넨다.
  const soffit = (b, x, z) => b.topAt ? b.topAt(x, z) - b.depth : b.deckY - deckThickness;
  /** 기둥 머리가 받치는 칸들. 칸 경계에 선 기둥은 양쪽 두 칸을 받친다. 겹쳐 지나가는 다른 층의 상판은 뺀다. */
  function heldBy(pier) {
    held.length = 0;
    for (const c of pier.columns) for (const b of field.cellOf(c.x, c.z)) if (b.isDeck && !held.includes(b) && gap(b, c.x, c.z) < c.r && Math.abs(soffit(b, c.x, c.z) - c.top) < underDeck) held.push(b);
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
  /** 전차를 막는 기둥인지. 처음 물을 때 잰다. */
  const stands = c => c.state === 'intact' && !c.inRoad && (c.measured || measure(c)) && c.h > 0;
  /** 조각에 들어온 기둥 그림의 자리를 전차가 밀 수 있게 적는다. */
  function joinPiers(tile, group) {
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
      piers.push(pier);
    }
    for (const pier of piers) if (felled.has(pier.key)) erase(pier, group);
  }
  /** 무너진 기둥의 그림을 지운다. 고가의 교각은 합친 메쉬의 제 구간, 나머지는 기둥과 머리보 인스턴스다. */
  function erase(pier, group = pier.tile.group) {
    if (pier.id) {
      for (const { at, start, count } of pier.tile.owned?.get(pier.id) ?? []) if (at.array) { at.array.fill(0, start * 3, (start + count) * 3); at.addUpdateRange(start * 3, count * 3); at.needsUpdate = true; }
      return;
    }
    const [ox, oz] = pier.tile.offset, m = railMatrix, { columns } = pier, first = columns[0], last = columns.at(-1), midX = (first.x + last.x) / 2, midZ = (first.z + last.z) / 2;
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
    redraw();
    let dropped = false;
    for (const b of heldBy(pier)) if (b.state === 'intact') { dropped = true; b.state = 'collapsing'; b.fall(); }
    if (!dropped) audio.playBuildingCollapse(false);
  }
  /** 전차가 기둥에 닿은 걸음(원본 resolveTankBuildingCollisions 가 부른다). 직접 몰 때만 밀린다. 자동 주행은 막지도 무너뜨리지도 않는다. */
  field.ramPiers = (dt, sinY, cosY, drive, reach) => {
    body = reach;
    if (!field.driven()) return;
    const { x, y, z } = tankRoot.position, way = Math.sign(drive.linearVel || 1), list = posts.near(x, z, 8, touching);
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (c.state !== 'intact' || c.inRoad) continue;
      const [cx, cz] = touch(c, tankRoot.position.x, tankRoot.position.z), dx = tankRoot.position.x - cx, dz = tankRoot.position.z - cz, dist = Math.hypot(dx, dz);
      if (dist >= reach || !stands(c) || y >= c.roof) continue;
      field.ram(c, dt, dx, dz, dist, reach, drive, travel.set(sinY * way, 0, cosY * way), contact.set(cx, c.baseY + 3, cz));
    }
  };
  /** 옆 자리 (x, z) 가 차도이고 다른 기둥에 닿지 않는지. */
  function clearBeside(x, z, passed) {
    const { tile } = passed.pier, [ox, oz] = tile.offset;
    if (!tile.roadsAt?.(x - ox, z - oz).length) return false;
    for (let i = 0; i < looking.length; i++) { const c = looking[i]; if (c !== passed && stands(c) && Math.hypot(c.x - x, c.z - z) < body + c.r) return false; }
    return true;
  }
  /** 자동 주행이 겨눌 점. 앞의 기둥을 차도 안에서 옆으로 비켜 갈 수 있으면 그 옆 자리이고, 아니면 가던 점 그대로다(기둥은 길을 막지 않는다). */
  field.aroundPiers = point => {
    const { x, y, z } = tankRoot.position, long = Math.hypot(point[0] - x, point[1] - z);
    if (!long || !body) return point;
    const ux = (point[0] - x) / long, uz = (point[1] - z) / long, list = posts.near(x, z, 34, looking);
    let first, nearest = 34, aside = 0;
    for (let i = 0; i < list.length; i++) {
      const c = list[i], along = (c.x - x) * ux + (c.z - z) * uz, off = (c.x - x) * uz - (c.z - z) * ux;
      if (along <= 0 || along >= nearest || Math.abs(off) >= body + c.r || !stands(c) || y >= c.roof) continue;
      first = c; nearest = along; aside = off;
    }
    if (!first) return point;
    // 기둥을 둘러 충돌 원이 비껴가는 접선을 겨눈다. 옆 자리를 곧장 겨누면 그 원에 스친다.
    const keep = body + first.r, cx = first.x - x, cz = first.z - z, away = Math.hypot(cx, cz);
    if (away <= keep) return point;
    const sin = keep / away, cos = Math.sqrt(1 - sin * sin);
    for (let side = aside > 0 ? -1 : 1, tries = 0; tries < 2; tries++, side = -side) {
      const vx = (cx * cos + cz * sin * side) * cos, vz = (cz * cos - cx * sin * side) * cos;
      // .65 라디안보다 크게 꺾으면 조종이 제자리에서 돈다(navigation-pilot.js).
      if ((vx * ux + vz * uz) / Math.hypot(vx, vz) < Math.cos(.65) || !clearBeside(first.x + uz * keep * side, first.z - ux * keep * side, first)) continue;
      beside[0] = x + vx; beside[1] = z + vz;
      return beside;
    }
    return point;
  };

  field.bridgeCounts = strips.counts;
  field.updateDecks = dt => {
    for (let i = falling.length - 1; i >= 0; i--) {
      const f = falling[i], { grp, center } = f.half, { dir } = f.b;
      f.v += 9.8 * dt;
      f.y = Math.max(f.rest, f.y - f.v * dt);
      if (grp) grp.position.y = f.y;
      f.angle += (f.tilt - f.angle) * Math.min(1, dt * 3.2);
      // dir 쪽이 내려가는 기울기: 축은 dir 를 왼쪽으로 돌린 수평선이다.
      if (grp) grp.quaternion.setFromAxisAngle(axis.set(dir[1], 0, -dir[0]), f.angle);
      if (f.y > f.rest || Math.abs(f.angle - f.tilt) > .01) continue;
      falling.splice(i, 1);
      f.b.state = 'ruined';
      late.camShake = Math.min(.58, late.camShake + .2);
      spawnFloorDust(center[0], f.rest + .4, center[1], f.half.half + f.b.d * .3, 14);
      lay(f.b, f.half, f);
    }
  };
  // 맞기 시작하면 체력을 정한다(상판에서 땅까지의 높이를 안다).
  const before = field.beforeDamage;
  field.beforeDamage = (b, dmg) => { if (b.isDeck) { if (!b.measured && !b.lasting) { b.measured = true; b.under = Math.max(0, b.deckY - field.land(b.x, b.z)); b.hp += b.under * 3.5; b.maxHp = b.hp; } } else before(b, dmg); };
  field.openDecks = tile => {
    const sites = bridgeSites(tile.data);
    // 서울 자료에는 같은 다리가 두세 번 들어 있다. 한 다리로 세우고 지울 때 함께 지운다.
    const decks = [], twins = new Map();
    for (const deck of tile.data.mobility.bridges) {
      if (deck.stones || !(deck.ring?.length > 3)) continue;
      const same = decks.find(({ point: [x, z], widthM }) => Math.hypot(x - deck.point[0], z - deck.point[1]) < 2 && Math.abs(widthM - deck.widthM) < 1);
      if (same) twins.set(same, [...twins.get(same) ?? [], deck.id]); else decks.push(deck);
    }
    tile.decks = decks.map(deck => {
      const old = kept.get(tile.id + '|' + deck.id);
      if (old) { old.tile = tile; reopen(old); }
      const bridge = old ?? spansOf(tile, deck, sites);
      bridge.twins = twins.get(deck) ?? [];
      return bridge;
    });
    for (const strip of tile.data.viaducts?.strips ?? []) tile.decks.push(stripOf(tile, strip));
    for (const { spans } of tile.decks) spans.forEach(place);
  };
  /** 다시 지은 조각에 끊긴 다리가 있으면 그 다리의 그림을 지운다. */
  field.joinDecks = (tile, group) => { joinPiers(tile, group); for (const bridge of tile.decks ?? []) if (bridge.split) { hide(bridge, group); if (!bridge.deck) continue; for (const b of bridge.spans) if (b.state !== 'intact') clearOver(b, group); } };
  field.closeDecks = tile => {
    for (const pier of tile.piers ?? []) pier.columns.forEach(posts.unplace);
    tile.piers = tile.roadsAt = tile.wetAt = undefined;
    for (const bridge of tile.decks ?? []) {
      bridge.spans.forEach(unplace);
      if (bridge.deck) { if (bridge.tile === tile) { bridge.tile = { id: tile.id, offset: tile.offset }; for (const b of bridge.spans) b.away = true; } continue; } // 닫힌 조각의 자료를 붙들지 않는다
      strips.discard(bridge.rest);
      for (const b of bridge.spans) drop(b);
    }
    tile.decks = undefined;
  };
  /** 떨어진 조각의 밟는 면을 치운다. */
  function lift(half) {
    const at = field.slabs.indexOf(half.slab);
    if (at >= 0) field.slabs.splice(at, 1);
    half.slab = null;
  }
  /** 끊긴 칸의 두 조각과 그 위를 밟던 면을 치운다. */
  function drop(b) {
    for (const half of b.halves) { strips.discard(half); lift(half); }
    for (let i = falling.length - 1; i >= 0; i--) if (falling[i].b === b) falling.splice(i, 1);
    b.halves = [];
  }
  field.restoreDecks = () => {
    const again = new Set();
    falling.length = 0;
    for (const bridge of kept.values()) {
      for (const b of bridge.spans) {
        for (const half of b.halves) strips.discard(half);
        Object.assign(b, { craters: [], halves: [], hp: b.maxHp, state: 'intact', damageStage: 0, shake: 0 });
      }
      bridge.split = false;
      again.add(bridge.tile.id);
    }
    for (const key of shut.keys()) again.add(key.split('|')[0]);
    for (const id of felled.values()) again.add(id);
    felled.clear();
    shut.clear();
    kept.clear();
    field.slabs.length = 0;
    return again;
  };
}
