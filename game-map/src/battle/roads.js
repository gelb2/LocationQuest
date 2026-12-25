// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 적의 길과 등장. 길은 roads-worker.js 가 잇고, 탱크 자리에서 모든 길목까지의 가장 짧은 길을 한 번에 찾아 적이 나눠 쓴다.
import * as THREE from 'three';
import { roadIsFootpath } from '../mapped/road-roles.js';
import { fordHeight, fordHold } from './ford.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { late } from '../../../game-mode/src/late.js';
import { FCS_SPECS, crushedWrecks, enemies, enemyGroup } from '../../../game-mode/src/enemies/assets.js';
import { addEnemyInstance } from '../../../game-mode/src/enemies/meshes.js';
import { fleet } from '../../../game-mode/src/enemies/units/index.js';
import { planFighterJetSortie, spawnFighterJetSortie } from '../../../game-mode/src/enemies/jets.js';
import { spawnSprite } from '../../../game-mode/src/effects/spawn.js';
import { nearbyRoadSpawns, roadDeck } from './road-spawn.js';
import { reachFrom, roadNetwork } from './road-net.js';
import { roadTrail } from './road-trail.js';
import { createDetour } from './detour.js';
import { createApproach } from './approach.js';
import { camera } from './scene.js';
import { attackDelay, liveLimit, nextSpawnSlot, waveQueue, waveRoster } from './waves.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { foeOf, seesFoe } from '../../../game-mode/src/escort/foe.js';

export const wrap = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
// 중전차는 폭 9m, 장갑차는 6m, 민간 차량의 우회로는 5m 이상 도로로 다닌다.
const widths = { heavy: 9, light: 6, civil: 5 };
const cover = 720;   // 탱크 둘레 이만큼의 조각을 잇는다
// 길 요청에 이 시간(게임 시각 초) 동안 답이 없으면 작업 스레드를 새로 연다. 목적지 길 요청의 한도(road-session.js)와 같다.
const patience = 45;

const ground = 0, bridge = 1, viaduct = 2;
/** 땅, 땅의 다리 위, 고가 위 가운데 어디에 서 있는지. */
function levelAt({ x, y, z }) {
  const deck = field.deckAt(x, z, y + .5);
  return deck ? deck.topAt ? viaduct : bridge : ground;
}

/** 다리의 외곽을 감싼 상자가 길을 잇는 범위에 드는지. 긴 다리는 전차가 그 위에 있어도 외곽의 점은 모두 멀 수 있다. */
function reaches(ring, x, z) {
  let w = Infinity, n = Infinity, e = -Infinity, s = -Infinity;
  for (const [a, b] of ring) { w = Math.min(w, a); e = Math.max(e, a); n = Math.min(n, b); s = Math.max(s, b); }
  return Math.hypot(Math.max(0, w - x, x - e), Math.max(0, n - z, z - s)) < cover + 150;
}

export function wireRoads(world, worker, resumeWave, reopen) {
  const nets = {}, trees = {}, chases = {}, trail = roadTrail();
  let asked = 0, waiting = false, askedAt, centre, signature = '', stale = true, worn = false;
  // 전차를 다른 곳에 다시 세운 횟수와 시각, 마지막 요청과 마지막 답이 몇 번째 자리의 길인지.
  let place = 0, placedAt = field.clock ?? 0, askedPlace, answered;
  const receive = ({ data: { id, out } }) => {
    waiting = false;
    if (id !== asked) return;
    for (const name in out) { nets[name] = roadNetwork(out[name]); for (const kept of [trees[name], chases[name]]) if (kept) kept.old = true; }
    field.networks = nets;
    field.roadsTurn = (field.roadsTurn ?? 0) + 1;
    answered = askedPlace;
    for (const e of enemies) if (e.nav) e.nav.at = -99;
  };
  worker.onmessage = receive;
  // 작업 스레드가 오류를 내거나 답을 잃으면 다음 요청이 영영 막힌다. 길은 지상 적만 쓰므로 공중 적만 남는다.
  function restart() {
    if (reopen) worker = reopen();
    worker.onmessage = receive;
    waiting = false; stale = true;
    field.stats.roadRestarts = (field.stats.roadRestarts ?? 0) + 1;
  }
  /** 전차가 지나간 자리를 적이 아직 지날 수 있는지. 물가와 건물은 `moveEnemy` 와 같은 기준이다. */
  function passable(x, z, y, deck) {
    if (!field.ready2(x, z)) return true;
    if (!field.deckAt(x, z, y + .5) && (deck || field.water(x, z) === 1)) return false;
    return !field.cellOf(x, z).some(b => !b.isDeck && b.state === 'intact' && field.gap(b, x, z) === 0);
  }
  let gathering;
  /** 탱크가 움직이거나 조각이 바뀌면 둘레의 길을 다시 잇는다. `most` 는 이번에 할 단계 수다. 한 번에 다 모으면 프레임 하나가 30ms 넘게 밀린다. */
  function refresh(most = Infinity) {
    const { x, z } = tankRoot.position, level = levelAt(tankRoot.position);
    trail.mark(tankRoot.position, level, level === ground && field.water(x, z) === 1);
    if (worn) {
      worn = false;
      // 끊긴 다리와 다시 선 건물 앞까지의 자취를 버린다. 그 자취로 정한 길은 도로로 다시 찾는다.
      if (trail.trim(passable)) for (const name in chases) chases[name].old = true;
    }
    if (!gathering && waiting && field.clock - askedAt > patience) restart();
    gathering ??= gather();
    for (; most > 0; most--) if (gathering.next().done) { gathering = undefined; return; }
  }
  function* gather() {
    const { x, z } = tankRoot.position, half = world.frame.half, around = [...field.tiles.values()].filter(tile => tile.houses && Math.hypot(Math.max(0, Math.abs(tile.offset[0] - x) - half), Math.max(0, Math.abs(tile.offset[1] - z) - half)) < cover);
    const now = around.map(tile => tile.id).sort().join();
    if (waiting || !around.length || !stale && now === signature && centre && Math.hypot(centre[0] - x, centre[1] - z) < 260) return;
    signature = now; centre = [x, z]; stale = false; waiting = true; askedAt = field.clock; askedPlace = place;
    const near = ([px, pz]) => Math.hypot(px - x, pz - z) < cover + 150, send = part => worker.postMessage({ part });
    // 조각 몇 개의 길과 건물을 한 번에 넘기면 베끼는 데만 15ms 걸린다. 모은 만큼씩 넘기고, 마지막에 이으라고 한다.
    for (const tile of around) {
      // 여러 프레임에 나눠 모으는 동안 전차가 멀리 옮겨지면 조각이 내려간다. 남은 조각의 길로 답을 받고 곧바로 다시 모은다.
      if (!tile.houses) { stale = true; continue; }
      const { data, offset: [ox, oz], houses, decks } = tile;
      const roads = [], bridges = [], water = [], broken = [], strips = [];
      const move = ring => ring.map(([a, b]) => [a + ox, b + oz]);
      for (const road of data.mobility.roads) if (!roadIsFootpath(road) && road.widthM >= widths.civil && road.centerlines?.length) {
        const lines = road.centerlines.map(move).flatMap(line => { const out = [[]]; for (const p of line) if (near(p)) out.at(-1).push(p); else if (out.at(-1).length) out.push([]); return out.filter(part => part.length > 1); });
        if (lines.length) roads.push({ role: road.role, widthM: road.widthM, centerlines: lines, ...road.role === 'carriageway' && { ring: move(road.ring), holes: [] } });
      }
      send({ roads });
      yield;
      for (const deck of data.mobility.bridges) if (!deck.stones && reaches(deck.ring, x - ox, z - oz)) bridges.push({ id: deck.id, deckY: deck.deckY, ring: move(deck.ring), holes: [], widthM: deck.widthM, ...deck.endpoints && { endpoints: move(deck.endpoints) } });
      for (const { deck, strip, spans } of decks ?? []) {
        if (deck) { for (const b of spans) if (b.state !== 'intact') broken.push(b.ring); continue; }
        if (strip.foot || !near([spans[0]?.x ?? Infinity, spans[0]?.z ?? 0])) continue;
        // 고가는 높이를 적은 길로 따로 잇는다. 끝이 땅에 닿은 곳만 땅의 길과 만난다.
        let line = [];
        const end = () => { if (line.length > 1) strips.push({ points: line, widthM: spans[0].d, down: [line[0], line.at(-1)].map(([px, pz, y]) => Math.abs(y - field.land(px, pz)) < 1.3) }); line = []; };
        for (const b of spans) { if (b.state !== 'intact') { end(); continue; } for (const { l, r, y } of line.length ? b.rows.slice(1) : b.rows) line.push([(l[0] + r[0]) / 2, (l[1] + r[1]) / 2, y]); }
        end();
      }
      send({ bridges, broken, strips });
      yield;
      for (let from = 0; from < houses.length; from += 800) {
        const buildings = [];
        for (let i = from; i < Math.min(houses.length, from + 800); i++) { const b = houses[i]; if (b.state === 'intact' && near([b.x, b.z])) buildings.push(b.ring); }
        if (buildings.length) send({ buildings });
        yield;
      }
      for (const item of data.surface.water) if (item.role === 'surface' || item.wide) water.push(move(item.ring));
      send({ water });
      yield;
    }
    worker.postMessage({ id: ++asked, widths });
  }
  /** 전차에서 모든 길목까지의 길. 적의 등장과 추격(`chase`)은 전차가 지나온 길도 도로에 이어 쓴다. */
  function treeOf(kind, chase = false) {
    const kept = chase ? chases : trees, net = nets[kind], { x, z } = tankRoot.position, tree = kept[kind], level = levelAt(tankRoot.position);
    if (!net) return undefined;
    if (tree && !tree.old && tree.level === level && Math.hypot(tree.x - x, tree.z - z) < 20) return tree;
    const at = trace && performance.now();
    const found = reachFrom(net, x, z, level === viaduct, tree?.found ?? tree?.spare, level === bridge, chase ? add => trail.seeds(net, tankRoot.position, bridge, viaduct, add) : undefined);
    trace?.cost('tree', at);
    return kept[kind] = { x, z, level, found, spare: found ? undefined : tree?.found ?? tree?.spare };
  }
  /** 적의 자리에서 탱크까지의 길. `trailing` 은 이 적이 앞서 전차의 자취를 따랐는지다. 자취와 도로가 나란하면 길을 다시 찾을 때마다 옮겨 다니지 않게, 40m 넘게 짧아질 때만 바꾼다. */
  function route(kind, at, trailing) {
    const { x, z } = at, net = nets[kind], tree = treeOf(kind, true)?.found, level = levelAt(at), from = net?.entry(x, z, level === viaduct, false, level === bridge);
    // 전차가 지나온 길 바로 곁에 있으면 그 길이 도로보다 가까울 때 그대로 따라간다.
    const beside = trail.near(at), behind = beside < 0 ? Infinity : trail.metres(beside, tankRoot.position);
    const along = () => beside < 0 ? undefined : { points: trail.follow(beside, tankRoot.position, [[x, z]]), metres: behind, trailing: true };
    if (!tree || !from || from.gap > 40) return along();
    const ends = [from.a, from.b].map(node => ({ node, all: tree.cost[node] + Math.hypot(net.at[node * 3] - from.on[0], net.at[node * 3 + 1] - from.on[1]) })).sort((p, q) => p.all - q.all);
    if (behind < ends[0].all + (trailing === undefined ? 0 : trailing ? 40 : -40) || !Number.isFinite(ends[0].all)) return along();
    const points = [[x, z], from.on];
    let last = -1;
    for (let node = ends[0].node; node >= 0; node = tree.back[node]) { points.push(net.point(node)); last = node; }
    // 도로로 가도 곁에 있는 자취의 앞선 자리로 이어지면, 되돌아갔다가 이 자리를 다시 지난다. 바로 자취를 따른다.
    if (tree.via[last] >= 0 && beside >= tree.via[last]) return along();
    if (tree.via[last] >= 0) trail.follow(tree.via[last], tankRoot.position, points);
    else points.push(tree.start.on);
    return { points, metres: ends[0].all, trailing: false };
  }
  /** 아무 두 곳 사이의 길(자동 조종). */
  field.routeTo = (kind, to) => {
    const net = nets[kind], tree = treeOf(kind)?.found;
    if (!net || !tree || !Number.isFinite(tree.cost[to])) return undefined;
    const points = [];
    for (let node = to; node >= 0; node = tree.back[node]) points.push(net.point(node));
    points.push(tree.start.on);
    points.reverse();
    return { points, metres: tree.cost[to] };
  };
  field.roadEntry = kind => {
    const p = tankRoot.position, level = levelAt(p);
    return nets[kind]?.entry(p.x, p.z, level === viaduct, true, level === bridge);
  };
  field.reached = kind => { const tree = treeOf(kind)?.found; return tree && { at: nets[kind].at, cost: tree.cost }; };
  field.closeRoads = () => { stale = worn = true; };
  field.refreshRoads = refresh;
  field.gatheringRoads = () => Boolean(gathering);
  /** 지금 자리의 길을 받았는지. 답이 끝내 오지 않아도 한도가 지나면 참이다. 지상 적은 자리가 없어 빠지고 공중 적과 웨이브는 이어진다. */
  field.roadsReady = () => answered === place || field.clock - placedAt > patience;

  const variants = {
    heavy: [[76, 1.6], [88, 1.3], [82, 1.5]],
    light: [[44, 5.2], [48, 5.6], [52, 4.9]],
    air: [[54, 9.5, 17, 1], [62, 10.5, 22, -1]],
  };
  const entry = { near: 120, far: 190, route: 520 };
  // 무리가 한꺼번에 나오면 그 프레임에 모형과 그림자를 처음 그리는 일이 몰린다. 한 기씩 이 간격(초)으로 내보낸다.
  const between = .05;
  // 우회로에서는 꺾이는 자리마다 제자리에서 돌고, 이 속도(m/s)를 넘지 않는다.
  const detour = createDetour(field, enemies), approach = createApproach(field, tankRoot), detourSpeed = 5.6;
  const turnRate = { heavy: .9, light: 1.5 }, lane = { heavy: 2.2, light: 1.4 }, spacing = 9, body = 4.5, airSpeed = 4;
  const trace = field.spawnTrace;
  const waves = waveQueue(number => {
    const at = trace && performance.now(), groups = waveRoster(fleet, field.seed, number);
    trace?.cost('roster', at);
    return groups;
  }, resumeWave), view = new THREE.Frustum(), matrix = new THREE.Matrix4();
  const ball = new THREE.Sphere(), sight = new THREE.Vector3(), attackers = new Set();
  const _tmpSpray = new THREE.Vector3();
  const front = 100 * Math.PI / 180;
  let retryAt = 0, requested = false;
  field.waves = waves;
  field.spawnWave = () => { requested = true; };
  field.hasRoom = () => liveCount() < liveLimit;
  // 반전한 전투기는 우리 전차를 치지 않으므로 동시 주공격 수에 들지 않는다. 반전 전에 전차로 오던 전투기는 쏘지 않고 지나간다.
  field.attacking = e => e.isJet && (e.prey || field.spoofing?.()) ? Boolean(e.prey) : attackers.has(e);
  field.attackDelay = attackDelay;
  function liveCount() { let n = 0; for (const e of enemies) if (e.alive) n++; return n; }
  function calledCount() { let n = 0; for (const e of enemies) if (e.alive && e.called) n++; return n; }
  function updateView() { view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); }
  function outside(x, y, z, radius, hidden = false) {
    ball.center.set(x, y, z); ball.radius = radius;
    if (!view.intersectsSphere(ball)) return true;
    if (!hidden) return false;
    sight.copy(ball.center).sub(camera.position);
    const reach = sight.length();
    return field.march(camera.position, sight.multiplyScalar(1 / reach), reach - radius, 3, 1) < Infinity;
  }
  const reasons = () => ({ candidate: 0, tile: 0, model: 0, pool: 0, outside: 0 });
  const failures = field.stats.spawnFailures = reasons();
  // 기존 등장 시도 횟수와 별도로 예약 단계, 직전 재검사, 실제 제외 수를 센다.
  const reserveMisses = field.stats.spawnReservationFailures = reasons();
  const recheckMisses = field.stats.spawnRecheckFailures = reasons();
  field.stats.spawnSlots = waves.stats;
  let pack;
  const groundKind = kind => kind === 'heavy' || kind === 'light';
  function occupied(x, z, gap, kind) {
    for (const e of enemies) if (e.alive && (!kind || e.kind === kind) && Math.hypot(e.root.position.x - x, e.root.position.z - z) < gap) return true;
    return false;
  }
  function soil(spot) {
    const { x, z, roadY } = spot;
    if (!field.ready2(x, z)) return 'tile';
    if (roadY === undefined) {
      if (field.water(x, z) && !field.deckAt(x, z)) return 'candidate';
      spot.y = field.height(x, z, field.land(x, z) + 2);
    } else {
      const deckY = roadDeck(field, x, z, roadY);
      if (deckY === undefined) return 'candidate';
      spot.y = deckY;
    }
    if (field.cellOf(x, z).some(b => !b.isDeck && b.state === 'intact' && spot.y < b.baseY + b.h && field.gap(b, x, z) < 4) || occupied(x, z, 16)) return 'candidate';
    if (!outside(x, spot.y + 2, z, 5, true)) return 'outside';
  }
  function reserved(slot, x, z, gap, sameKind) {
    for (const other of pack.slots) {
      if (other === slot || other.done || !other.spot || (sameKind ? other.kind !== slot.kind : !groundKind(other.kind))) continue;
      if (Math.hypot(other.spot.x - x, other.spot.z - z) < gap) return true;
    }
    return false;
  }
  const nearbySpots = { heavy: [], light: [] };
  const probe = { x: 0, y: 0, z: 0, roadY: undefined, rotY: 0 };
  function groundSpot(slot, angle) {
    const { x, z, heading, auto } = pack, { kind } = slot;
    const tree = pack.trees[kind] ??= treeOf(kind, true)?.found;
    if (!tree) return 'candidate';
    const spawns = nets[kind]?.spawns, spots = spawns?.spots, nearby = pack.nearby[kind] ??= nearbyRoadSpawns(spawns, x, z, entry.far, nearbySpots[kind]);
    let best = Infinity, found, failure = 'candidate';
    for (const spot of nearby) {
      const s = spot * 5, px = spots[s], pz = spots[s + 1], along = spots[s + 4];
      if (tree.cost[spots[s + 3]] > entry.route) continue;
      const away = Math.hypot(px - x, pz - z);
      if (away < entry.near || away > entry.far) continue;
      const bearing = Math.atan2(px - x, pz - z), behind = auto && Math.abs(wrap(bearing - heading)) > front;
      const rank = (behind ? 10 : 0) + Math.abs(wrap(bearing - angle)) + (away - entry.near) * .004;
      if (rank >= best || reserved(slot, px, pz, 16, false)) continue;
      probe.x = px; probe.z = pz; probe.roadY = Number.isNaN(spots[s + 2]) ? undefined : spots[s + 2];
      const reason = soil(probe);
      if (reason) {
        if (reason === 'outside' || reason === 'tile' && failure === 'candidate') failure = reason;
        continue;
      }
      best = rank;
      const aim = Math.atan2(x - px, z - pz);
      probe.rotY = Math.abs(wrap(aim - along)) < Math.PI / 2 ? along : wrap(along + Math.PI);
      found ??= {};
      Object.assign(found, probe);
    }
    slot.spot = found;
    return found ? undefined : failure;
  }
  function airHeight(x, z, alt) {
    let y = field.height(x, z) + alt;
    for (const b of field.near(x, z, 14)) if (b.state === 'intact') y = Math.max(y, b.baseY + b.h + 8);
    return y;
  }
  /** 반지름 `r` 로 도는 헬기가 주포 사거리 안에 드는 가장 높은 자리. 여의도의 330m 지붕 위로 올라가면 어떤 무기도 닿지 않아 다음 웨이브가 막힌다. */
  const airCeiling = r => tankRoot.position.y + Math.sqrt(FCS_SPECS.main.maxRange ** 2 - r * r);
  function airSpot(slot, angle) {
    const { x, z } = pack, { alt } = slot, ceiling = airCeiling(slot.dist);
    let failure = 'candidate', lowest = Infinity;
    for (let j = 0; j < 24; j++) {
      const ang = angle + (j % 2 ? -1 : 1) * Math.ceil(j / 2) * Math.PI / 12;
      const px = x + Math.sin(ang) * 155, pz = z + Math.cos(ang) * 155;
      if (reserved(slot, px, pz, 20, true) || occupied(px, pz, 20, 'air')) continue;
      const y = airHeight(px, pz, alt);
      if (y >= lowest) continue;
      if (!outside(px, y, pz, 8, true)) { failure = 'outside'; continue; }
      lowest = y;
      slot.spot = { x: px, y, z: pz, orbitAng: ang, orbitDist: 155, orbitSpd: slot.speed / slot.dist * slot.dir, anchorX: x, anchorZ: z };
      if (y <= ceiling) return;
    }
    return slot.spot ? undefined : failure;
  }
  function recheck(slot) {
    const spot = slot.spot, { x, z } = tankRoot.position;
    if (slot.kind === 'jet') return outside(spot.x, spot.y, spot.z, 9) ? undefined : 'outside';
    if (slot.kind === 'air') {
      spot.y = airHeight(spot.x, spot.z, slot.alt);
      if (occupied(spot.x, spot.z, 20, 'air')) return 'candidate';
      return outside(spot.x, spot.y, spot.z, 8, true) ? undefined : 'outside';
    }
    const away = Math.hypot(spot.x - x, spot.z - z);
    return away < entry.near || away > entry.far ? 'candidate' : soil(spot);
  }
  field.unitPrepared = id => {
    let needed = false;
    for (const slot of pack?.slots ?? []) {
      if (!slot.done && slot.reason === 'model' && slot.spec.id === id) { slot.checked = false; needed = true; }
    }
    if (needed) retryAt = Math.min(retryAt, field.clock);
  };
  field.prepareSpawns = () => {
    if (!field.roadsReady() || !field.tour.fight && !requested || document.body.hasAttribute('data-battle-lab')) return;
    const roster = waves.upcoming(), { x, z } = tankRoot.position, heading = field.travelYaw(), auto = !field.driven();
    if (pack?.roster !== roster) {
      const slots = roster.map(({ kind, spec }, i) => {
        const [dist, speed, alt, dir] = variants[kind]?.[i % variants[kind].length] ?? [];
        return { kind, spec, dist, speed, alt, dir, offset: ((i + .5) / roster.length * 2 - 1) * front };
      });
      pack = { roster, slots, cursor: 0 };
      field.prioritizeUnits?.([...roster, ...waves.later()]);
    }
    if (pack.turn !== field.roadsTurn || auto !== pack.auto || Math.hypot(pack.x - x, pack.z - z) > 16 || Math.abs(wrap(pack.heading - heading)) > .45) {
      Object.assign(pack, { x, z, heading, auto, turn: field.roadsTurn, nearby: {}, trees: {} });
      for (const slot of pack.slots) if (!slot.done && slot.reason !== 'model') { slot.checked = false; slot.spot = undefined; }
    }
    const slot = nextSpawnSlot(pack, field.unitAvailability);
    if (!slot) return;
    slot.checked = true;
    slot.spot = undefined;
    slot.reason = field.unitAvailability?.(slot.spec);
    if (slot.reason) { reserveMisses[slot.reason]++; return; }
    updateView();
    const angle = pack.heading + slot.offset;
    if (slot.kind === 'jet') {
      // 미리 잡는 비행 경로의 난수가 조준과 발사 순서를 바꾸지 않게 한다.
      let state = field.seed ^ Math.imul(waves.number + 1, 2654435761) ^ Math.trunc(slot.offset * 10000);
      const random = () => ((state = Math.imul(state, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
      slot.spot = planFighterJetSortie({ angle, outside }, random, slot.spec.country);
      if (!slot.spot) slot.reason = 'outside';
    } else if (slot.kind === 'air') slot.reason = airSpot(slot, angle);
    else {
      const at = trace && performance.now();
      slot.reason = groundSpot(slot, angle);
      trace?.cost('ground', at);
    }
    if (slot.reason) reserveMisses[slot.reason]++;
  };
  function send({ kind, spec }, level, index, _count, wave, group) {
    const slot = pack?.slots[index];
    if (!slot?.checked) return false;
    let reason = field.unitAvailability?.(spec) ?? slot.reason;
    if (!reason && slot.spot) reason = recheck(slot);
    let enemy;
    if (!reason && slot.spot) {
      if (kind === 'jet') enemy = spawnFighterJetSortie(0, { spec, site: slot.spot });
      else {
        enemy = addEnemyInstance({ kind, spec, ...slot.spot });
        if (enemy && kind === 'air') Object.assign(enemy, { alt: slot.alt, orbitGoal: slot.dist });
        else if (enemy) {
          enemy.root.position.y = slot.spot.y;
          Object.assign(enemy, { speed: slot.speed, standoff: slot.dist });
        }
      }
      if (!enemy) reason = 'pool';
    }
    if (!enemy) {
      reason ??= 'candidate';
      if (slot.spot) recheckMisses[reason]++;
      if (reason !== 'model' || !slot.modelCounted) {
        failures[reason]++; field.stats.noSpawn++; trace?.fail();
      }
      slot.modelCounted ||= reason === 'model';
      slot.reason = reason;
      slot.checked = reason === 'model' || reason === 'pool';
      slot.spot = undefined;
      return false;
    }
    slot.done = true;
    enemy.waveLevel = level;
    enemy.hp = enemy.maxHp *= level.health;
    enemy.mainFireCd = attackDelay(1.4, 3.6, level, Math.random());
    field.onSpawn(enemy, wave, group);
    trace?.spawn(spec, wave, group);
    return true;
  }
  function retire(i) {
    const e = enemies[i];
    if (e.alive) {
      if (e.shadowMesh) e.shadowMesh.visible = false;
      field.stats.retired++;
    }
    if (!crushedWrecks.some(w => w.root === e.root)) e.root.visible = false;
    enemies.splice(i, 1);
  }
  /** 피아식별 반전이 부르는 편대. 등장 상한, 사본 수, 체력은 웨이브의 전투기와 같다. 들어온 수를 돌려준다. */
  field.callJets = (spec, count, random) => {
    updateView();
    const site = planFighterJetSortie({ angle: random() * Math.PI * 2, outside }, random, spec.country);
    let sent = 0;
    for (; site && sent < count; sent++) {
      // 뒤따르는 기체는 옆으로 16m, 뒤로 22m 떨어진다.
      const side = sent * 16, back = sent * 22;
      const enemy = spawnFighterJetSortie(0, { spec, site: { ...site, aimX: site.aimX - site.dirZ * side, aimZ: site.aimZ + site.dirX * side,
        x: site.x - site.dirZ * side - site.dirX * back, z: site.z + site.dirX * side - site.dirZ * back, start: site.start + back } });
      if (!enemy) break;
      enemy.called = true;
      enemy.waveLevel = waves.level;
      enemy.hp = enemy.maxHp *= waves.level.health;
      field.onSpawn(enemy, waves.number, 0);
    }
    return sent;
  };
  /** 반전이 끝나면 불러온 편대는 지나간 뒤 돌아오지 않는다. */
  field.recallJets = () => {
    for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].alive && enemies[i].called && enemies[i].jetPhase === 'cooldown') { attackers.delete(enemies[i]); retire(i); }
  };
  field.redeployRoads = () => {
    trail.clear();
    field.closeRoads();
    // 앞 자리의 도로망에서 첫 무리의 자리를 찾다 지상 적을 빼지 않게, 새 자리의 길이 올 때까지 웨이브를 세운다.
    place++; placedAt = field.clock;
    waves.moved();
    // 재투입 때만 새 출발점의 도로망 밖에 남은 무리를 풀에 돌려준다.
    // 주행이나 조각 교체 중에는 아래의 방향·시야 조건을 유지한다.
    const { x, z } = tankRoot.position;
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i], p = e.root.position;
      if (!e.alive || Math.hypot(p.x - x, p.z - z) <= cover) continue;
      attackers.delete(e);
      retire(i);
    }
  };
  /** 새 작전은 1웨이브부터다. 앞 작전의 적은 남기지 않는다. */
  field.restartWaves = (from = 1) => {
    attackers.clear();
    for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].alive) retire(i);
    waves.restart(from);
    pack = undefined; requested = false; retryAt = 0;
    field.stats.waves = 0;
  };
  field.advanceWave = auto => {
    if (field.clock < retryAt || !field.roadsReady() || !auto && !requested) return;
    const at = trace && performance.now();
    updateView();
    const { x, z } = tankRoot.position, yaw = field.travelYaw(), sin = Math.sin(yaw), cos = Math.cos(yaw);
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i], p = e.root.position;
      if (e.alive) {
        const ahead = (p.x - x) * sin + (p.z - z) * cos;
        // 도로망 밖으로 처진 적은 쫓아올 길이 없다. 카메라가 뒤를 비추는 동안에도 거둬야 다음 웨이브가 나온다.
        const stranded = ahead < 0 && Math.hypot(p.x - x, p.z - z) > cover;
        if (!stranded && (ahead >= -300 || e.root.visible && !outside(p.x, p.y + e.aimY, p.z, e.radius + 4))) continue;
      }
      retire(i);
    }
    const spawning = trace && performance.now();
    const roster = waves.upcoming();
    if (pack?.roster !== roster) { trace?.cost('wave', at); return; }
    if (waves.step(field.clock, liveCount(), send, pack.slots, 1, calledCount())) {
      requested &&= waves.more;
      retryAt = field.clock + (waves.more ? between : .35);
      field.stats.waves = waves.number;
    }
    trace?.cost('spawn', spawning);
    trace?.cost('wave', at);
  };
  field.assignAttackers = () => {
    attackers.clear();
    if (!late.enemyFireEnabled) return;
    const slots = waves.level.slots;
    for (const e of enemies) {
      if (!e.alive || !e.root.visible || !e.isJet || e.prey || e.jetProgress < -105 || e.jetProgress > -10) continue;
      attackers.add(e);
      if (attackers.size >= slots) return;
    }
    for (const e of enemies) {
      if (!e.alive || !e.root.visible || e.isJet || e.crushing) continue;
      const d = e.root.position.distanceToSquared((foeOf(e)?.root ?? tankRoot).position);
      if (d < 121 || d > 122 * 122 || !seesFoe(e)) continue;
      attackers.add(e);
      if (attackers.size >= slots) return;
    }
  };

  /** 길을 오른쪽 차로로 옮기고 2m 간격으로 나눈다. */
  function lanePath(points, side) {
    const out = [];
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1], dx = points[i][0] - ax, dz = points[i][1] - az, length = Math.hypot(dx, dz);
      if (length < .2) continue;
      const n = Math.max(1, Math.round(length / 2)), rx = -dz / length * side, rz = dx / length * side;
      for (let k = i === 1 ? 0 : 1; k <= n; k++) {
        let px = ax + dx * k / n + rx, pz = az + dz * k / n + rz;
        // 차로가 건물에 닿거나 상판 밖의 물 위로 나가면 길 가운데로 간다.
        if (field.water(px, pz) === 1 && !field.deckAt(px, pz) || field.near(px, pz, 2).some(b => !b.isDeck && b.state === 'intact' && field.gap(b, px, pz) < 1.6)) { px -= rx; pz -= rz; }
        out.push([px, pz]);
      }
    }
    return out;
  }

  const velocities = new WeakMap();
  field.velocity = (e, out) => { const v = velocities.get(e); return v ? out.set(v[0], 0, v[1]) : out.set(0, 0, 0); };
  const go = (e, x, z) => { const v = velocities.get(e); if (v) { v[0] = x; v[1] = z; } else velocities.set(e, [x, z]); };

  function seat(e, dt) {
    const p = e.root.position, yaw = e.root.rotation.y, sin = Math.sin(yaw), cos = Math.cos(yaw), half = e.kind === 'heavy' ? 2.6 : 2.2;
    const h = (f, r) => field.height(p.x + sin * f + cos * r, p.z + cos * f - sin * r, p.y + .5);
    const front = h(half, 0), back = h(-half, 0), left = h(0, 1.4), right = h(0, -1.4), land = Math.max(h(0, 0), (front + back) / 2);
    // 호위전차는 우리 전차와 같은 규칙으로 물에 든다. 적은 다리 위로만 건너므로 `ford` 가 없다.
    const { ford } = e, floor = ford ? fordHeight(field, ford, p, land, dt) : land, level = ford?.wet ? 1 - ford.phase : 1;
    if (ford && (ford.phase || ford.ahead)) e.fall = 0; // 물가에서는 떨어지지 않고 둑에 걸친 채 내려간다
    else if (floor < p.y - .8) {
      if (!e.fall && field.clock - (e.fellAt ?? -9) > 2) field.onFall(e.escort ? '호위전차' : e.kind === 'heavy' ? '적 중전차' : '적 장갑차');
      e.fellAt = field.clock; e.fall ||= 0;
      e.fall += 9.8 * dt; p.y = Math.max(floor, p.y - e.fall * dt);
      if (p.y <= floor) touchdown(e);
      return;
    }
    if (e.fall) touchdown(e);
    p.y += (floor - p.y) * (1 - Math.exp(-dt * 9.5));
    e.root.rotation.order = 'YXZ';
    const ease = 1 - Math.exp(-dt * 6);
    e.root.rotation.x += (THREE.MathUtils.clamp(level * Math.atan2(back - front, half * 2), -.5, .5) - e.root.rotation.x) * ease;
    e.root.rotation.z += (THREE.MathUtils.clamp(level * Math.atan2(left - right, 2.8), -.4, .4) - e.root.rotation.z) * ease;
    if (ford) p.y = Math.max(p.y, fordHold(field, ford, e.feet, p, yaw, e.root.rotation.x, e.root.rotation.z));
  }
  function touchdown(e) {
    e.fall = 0; e.hullRock = Math.min(.14, e.hullRock + .12); late.camShake = Math.min(.4, late.camShake + .08);
    for (let i = 0; i < 8; i++) spawnSprite({ pos: e.root.position, vel: _tmpSpray.set((Math.random() - .5) * 9, 1.5 + Math.random() * 2, (Math.random() - .5) * 9), color: 0x8a857e, size0: 1.6, size1: 6, life: 1.5, drag: .92, grav: .5, opacity: .5, useCloud: true });
  }

  // 뒤로 처지거나 멀어진 적은 우리 전차 최고 속도의 1.5배로 쫓아와, 주포가 돌아보는 60m 안에 든다.
  // 배율은 유닛의 평소 속도마다 다르고 세 배보다 작아지지 않는다.
  const frontLimit = Math.cos(front);
  const shaded = 4, offRoad = 14;
  function pace(e, p, own) {
    const chaseSpeed = Math.max(3, 1.5 * late.steeringPolicy.maxFwd / own);
    const dx = p.x - tankRoot.position.x, dz = p.z - tankRoot.position.z, away = Math.hypot(dx, dz);
    if (away > FCS_SPECS.main.maxRange) return chaseSpeed;
    // 건물에 가려 있으면 가까이 있어도 주포가 닿지 않는다. 모퉁이에서 잠깐 가린 것은 넘긴다.
    if (e.kind !== 'air') {
      if (field.sees(e)) e.shownAt = field.clock;
      else if (field.clock - (e.shownAt ??= field.clock) > shaded) return chaseSpeed;
    }
    if (field.driven()) return 1;
    const yaw = field.travelYaw();
    return dx * Math.sin(yaw) + dz * Math.cos(yaw) < frontLimit * away ? chaseSpeed : 1;
  }
  // 호위전차도 적 전차와 같은 땅 높이, 도로망, 화면 판정을 쓴다(escort/move.js).
  field.seat = seat; field.lanePath = lanePath; field.roadTo = route;
  field.unseen = (p, radius) => { updateView(); return outside(p.x, p.y, p.z, radius); };
  /** 도는 원에서 앞으로 56m 안의 가장 높은 지붕. */
  function roofAround(e, r) {
    const turn = 7 / r * Math.sign(e.orbitSpd || 1);
    let roof = 0;
    for (let i = 0; i <= 8; i++) for (const b of field.near(e.anchorX + Math.sin(e.orbitAng + turn * i) * r, e.anchorZ + Math.cos(e.orbitAng + turn * i) * r, 7)) if (b.state === 'intact' && !b.isDeck) roof = Math.max(roof, b.baseY + b.h + 8);
    return roof;
  }
  /** 원래 거리로 돌 수 없을 만큼 높은 건물이 있으면 비켜 갈 반지름. 좁힌 원도 막히면 지붕이 가장 낮은 원이다. */
  function orbitWithin(e, goal) {
    let best = goal, lowest = Infinity;
    for (let part = 4; part; part--) {
      const r = goal * part / 4, roof = roofAround(e, r);
      if (roof <= airCeiling(r)) return r;
      if (roof < lowest) { lowest = roof; best = r; }
    }
    return best;
  }
  function walled(x, z) {
    for (const b of field.cellOf(x, z)) if (!b.isDeck && b.state === 'intact' && field.gap(b, x, z) === 0) return true;
    return false;
  }
  const rest = { x: Infinity, z: Infinity, at: 0 };
  /** 우리 전차가 2초 넘게 한자리에 있는지. 달리는 동안에는 도로 밖의 길을 미리 찾지 않는다. */
  function resting() {
    const { x, z } = tankRoot.position;
    if (Math.hypot(rest.x - x, rest.z - z) > 3) { rest.x = x; rest.z = z; rest.at = field.clock; }
    return field.clock - rest.at > 2;
  }
  /** 건물이 8m 안에 있는 자리. 트인 곳에서는 몰려 있던 적이 흩어지면 틈이 나므로 앞차를 지나치지 않는다. */
  const alley = p => field.near(p.x, p.z, 8).some(b => !b.isDeck && b.state === 'intact' && field.gap(b, p.x, p.z) < 8);
  /** 비켜 갈 틈이 없어 지나치는 중인 앞차. 그 밖의 적과는 겹치지 않는다. */
  const passing = nav => field.clock < nav.pass ? nav.through : undefined;
  /** 다음 걸음에 차체가 겹칠 만큼 더 가까워지는 지상 적. */
  function touching(e, nx, nz) {
    const p = e.root.position, through = passing(e.nav);
    for (const o of enemies) {
      if (o === e || o === through || !o.alive || o.kind === 'air') continue;
      const q = o.root.position, d = Math.hypot(q.x - nx, q.z - nz);
      if (d < body && d < Math.hypot(q.x - p.x, q.z - p.z) && Math.abs(q.y - p.y) < 4) return o;
    }
    return undefined;
  }
  const overlapped = e => {
    const p = e.root.position;
    for (const o of enemies) if (o !== e && o.alive && o.kind !== 'air' && Math.hypot(o.root.position.x - p.x, o.root.position.z - p.z) < body && Math.abs(o.root.position.y - p.y) < 4) return true;
    return false;
  };
  function sameEnd(a, b) {
    if (!a?.length || !b?.length) return false;
    const p = a[a.length - 1], q = b[b.length - 1];
    return Math.hypot(p[0] - q[0], p[1] - q[1]) < 12;
  }
  /** 앞으로 10m 안의 길에 차체가 걸리는 적. 차로로 옮겨 가려고 옆을 볼 때 나란히 선 적은 앞차가 아니다. */
  function ahead(nav, { root: { position: q } }) {
    for (let k = nav.i, end = Math.min(nav.path.length, nav.i + 5); k < end; k++) if (Math.hypot(nav.path[k][0] - q.x, nav.path[k][1] - q.z) < body) return true;
    return false;
  }
  /** 길에서 앞차를 막 지난 점의 번호. */
  function beyond(nav, { root: { position: q } }) {
    let next = nav.i + 1;
    for (let k = nav.i, end = Math.min(nav.path.length, nav.i + 16); k < end; k++) if (Math.hypot(nav.path[k][0] - q.x, nav.path[k][1] - q.z) < body + 2) next = k + 1;
    return next;
  }
  field.moveEnemy = (e, dt, ts) => {
    const p = e.root.position, tank = tankRoot.position, own = e.kind === 'air' ? airSpeed : e.speed ?? 2, fast = e.pace = pace(e, p, own);
    if (e.kind === 'air') {
      if (e.stationary) return 0;
      // 원본처럼 원을 돌되, 원을 원본 거리까지 좁히고 중심이 탱크를 따라간다. 지붕보다 8m 위를 지킨다.
      const over = foeOf(e)?.root.position ?? tank, dx = over.x - e.anchorX, dz = over.z - e.anchorZ, away = Math.hypot(dx, dz), shift = Math.min(away, own * fast * dt);
      if (away > 12) { e.anchorX += dx / away * shift; e.anchorZ += dz / away * shift; }
      if (e.orbitGoal) e.orbitDist += THREE.MathUtils.clamp((e.orbitTight ?? e.orbitGoal) - e.orbitDist, -6 * dt, 6 * dt);
      e.orbitAng += e.orbitSpd * fast * dt;
      const nx = e.anchorX + Math.sin(e.orbitAng) * e.orbitDist, nz = e.anchorZ + Math.cos(e.orbitAng) * e.orbitDist, mx = nx - p.x, mz = nz - p.z, moved = Math.hypot(mx, mz);
      if (e.roofAt === undefined || field.tick - e.roofAt >= 6) {
        e.roofAt = field.tick + e.id % 3; e.roof = 0;
        const ahead = moved > 1e-5 ? 56 / moved : 0;
        for (let t = 0; t <= 1; t += .125) for (const b of field.near(nx + mx * ahead * t, nz + mz * ahead * t, 7)) if (b.state === 'intact' && !b.isDeck) e.roof = Math.max(e.roof, b.baseY + b.h + 8);
        if (e.orbitGoal && (e.orbitTight < e.orbitGoal || e.roof > airCeiling(e.orbitGoal))) e.orbitTight = orbitWithin(e, e.orbitGoal);
      }
      const want = Math.max(field.height(nx, nz) + (e.alt ?? 17), e.roof);
      e.orbitAlt += THREE.MathUtils.clamp(want - e.orbitAlt, (e.orbitAlt > airCeiling(e.orbitGoal ?? 0) ? -14 : -5) * dt, 14 * dt);
      p.set(nx, e.orbitAlt + Math.sin(ts * .002 + e.id) * 1.4, nz);
      e.root.rotation.x = .14; e.root.rotation.z = e.orbitSpd >= 0 ? -.26 : .26;
      if (moved > 1e-4) e.root.rotation.y = Math.atan2(mx, mz);
      return moved;
    }
    seat(e, dt);
    if (e.stationary || e.fall) { go(e, 0, 0); return 0; }
    const nav = e.nav ??= { path: null, i: 0, at: -99, goal: [0, 0], wait: 0, pass: 0, from: [p.x, p.z], mark: field.clock, aside: [], turn: 0, join: 0, askAt: -9, parked: false, through: undefined, near: false, closeAt: -9, spare: [], firing: false, trailing: undefined };
    // 멈춰 쏠 거리는 노리는 차까지로, 길과 추격은 우리 전차까지로 잰다.
    const prey = foeOf(e)?.root.position ?? tank, away = Math.hypot(prey.x - p.x, prey.z - p.z), hold = away <= (fast > 1 ? Math.min(45, e.standoff ?? 60) : e.standoff ?? 60) && seesFoe(e);
    const stop = () => { go(e, 0, 0); nav.mark = field.clock; nav.from[0] = p.x; nav.from[1] = p.z; return 0; };
    // 가려는데 못 가는 동안에는 막힘 시계를 되돌리지 않는다. 8초 동안 0.8m 를 못 가면 막힌 적으로 센다.
    const tally = () => {
      if (field.clock - nav.mark <= 8) return;
      if (Math.hypot(p.x - nav.from[0], p.z - nav.from[1]) < .8 && !e.stuck) { e.stuck = true; field.stats.stuck++; field.note(`${e.kind} #${e.id} 8초 동안 0.8m 못 감`, p); }
      nav.mark = field.clock; nav.from[0] = p.x; nav.from[1] = p.z;
    };
    const held = () => { go(e, 0, 0); tally(); return 0; };
    nav.firing = hold;
    // 비켜 갈 틈이 없어 앞차를 지나치는 중이면 겹친 채 서지 않는다.
    if (hold && (field.clock > nav.pass || !overlapped(e))) return stop();
    // 건물이나 물에 막힌 적은 우회로를 따라 길로 돌아간 뒤 다시 달린다.
    if (nav.turn < nav.aside.length) {
      const ax = nav.aside[nav.turn] - p.x, az = nav.aside[nav.turn + 1] - p.z, left = Math.hypot(ax, az);
      const off = left > .01 ? wrap(Math.atan2(ax, az) - e.root.rotation.y) : 0, most = turnRate[e.kind] * dt;
      e.root.rotation.y += THREE.MathUtils.clamp(off, -most, most);
      if (Math.abs(off) > most) return held();
      const speed = Math.min(detourSpeed, own * fast), step = Math.min(left, speed * dt), nx = left > .01 ? p.x + ax / left * step : p.x, nz = left > .01 ? p.z + az / left * step : p.z;
      if (touching(e, nx, nz)) {
        nav.wait += dt;
        if (nav.wait > 2) nav.aside.length = 0; // 비켜 갈 자리에 다른 적이 들어왔다
        return stop();
      }
      if (!walled(nx, nz)) {
        p.x = nx; p.z = nz;
        if (step === left && (nav.turn += 2) >= nav.aside.length) nav.i = nav.join;
        tally();
        go(e, Math.sin(e.root.rotation.y) * speed, Math.cos(e.root.rotation.y) * speed);
        return step;
      }
      nav.aside.length = 0;
    }
    // 탱크가 20m 넘게 움직였거나 길이 바뀌면 4초 간격으로 다시 찾는다.
    const moved = Math.hypot(nav.goal[0] - tank.x, nav.goal[1] - tank.z);
    /** 도로 끝에서 전차까지 남은 길을 잇는다. 이었으면 참이다. */
    const closeIn = () => {
      if (nav.near && moved < 10 || field.clock < nav.closeAt || levelAt(tank) !== ground) return false;
      const path = nav.path ?? nav.spare, found = approach(p, path);
      if (found === false) nav.closeAt = field.clock + 1;
      if (!found) return false;
      nav.path = path; nav.i = nav.wait = 0; nav.near = true; nav.none = nav.parked = false; nav.at = field.clock; nav.goal[0] = tank.x; nav.goal[1] = tank.z;
      return true;
    };
    // 도로망이 바뀌어도 전차가 그 자리면 가까이 온 길을 지킨다. 도로로 돌아가면 다시 도로 끝에서 시작한다.
    if (nav.near && nav.at < 0 && moved < 20) nav.at = field.clock;
    if (field.clock - nav.at > 4 && (!nav.path || nav.at < 0 || moved > 20)) {
      nav.near = false;
      nav.at = field.clock + (e.id % 5) * .12; nav.goal = [tank.x, tank.z];
      const way = route(e.kind, p, nav.trailing);
      nav.trailing = way?.trailing;
      nav.path = way ? lanePath(way.points.slice(1), lane[e.kind]) : null; nav.i = 0; nav.none = !way;
      if (!way && !e.lost) { e.lost = true; field.stats.lost++; field.note(`${e.kind} #${e.id} 길 없음`, p); }
    }
    if (nav.none && !closeIn()) return stop();
    if (!nav.path) return held();
    // 전차가 도로에서 떨어져 있으면 도로 끝까지 갔다가 되돌아오지 않고, 길이 닿은 자리에서 바로 전차 쪽으로 간다.
    if (!nav.near && moved < 10 && nav.path.length && resting()) {
      const end = nav.path[nav.path.length - 1];
      if (Math.hypot(end[0] - tank.x, end[1] - tank.z) > offRoad && Math.hypot(p.x - tank.x, p.z - tank.z) < 150) closeIn();
    }
    // 추격 속도에서는 도는 반지름이 7m를 넘어 3m 안으로 들지 못한 점의 둘레를 맴돈다. 앞 16m 안에서 가장 가까운 점까지는 지나친 것으로 본다.
    let close = Infinity;
    for (let k = nav.i, end = Math.min(nav.path.length, nav.i + 9); k < end; k++) { const d = Math.hypot(nav.path[k][0] - p.x, nav.path[k][1] - p.z); if (d < close) { close = d; nav.i = k; } }
    while (nav.i < nav.path.length && Math.hypot(nav.path[nav.i][0] - p.x, nav.path[nav.i][1] - p.z) < 3) nav.i++;
    if (nav.i >= nav.path.length) { if (!closeIn()) nav.parked = true; return stop(); } // 탱크가 선 도로 끝까지 왔다
    const [gx, gz] = nav.path[nav.i], want = Math.atan2(gx - p.x, gz - p.z), err = wrap(want - e.root.rotation.y), rate = turnRate[e.kind] * dt;
    // 앞이 1.5초 동안 막히면 옆으로 비켜 간다. 골목에서 6초가 지나도록 비켜 갈 틈이 없으면 앞차를 지나친다.
    let front;
    const through = passing(nav);
    for (const o of enemies) {
      if (o === e || o === through || !o.alive || o.kind === 'air' || Math.abs(o.root.position.y - p.y) > 4) continue; // 다리 위와 아래
      const dx = o.root.position.x - p.x, dz = o.root.position.z - p.z, d = Math.hypot(dx, dz);
      if (d < spacing && (dx * Math.sin(want) + dz * Math.cos(want)) / (d || 1) > .6 && ahead(nav, o)) { front = o; break; }
    }
    const queued = () => {
      nav.wait += dt;
      if (nav.wait > 1.5 && field.clock >= nav.askAt) {
        const past = beyond(nav, front);
        // 앞차가 길 끝에 섰거나 길 끝의 줄에 서 있으면 그 뒤에 선다. 지나쳐도 갈 자리가 없다.
        if (past >= nav.path.length || front.nav?.parked && sameEnd(nav.path, front.nav.path)) { nav.wait = 0; if (!closeIn()) nav.parked = true; return stop(); }
        // 마주 온 적이 이미 비켜 가고 있으면 6초까지 서서 보낸다. 함께 비키면 서로의 길을 막는다.
        if (nav.wait < 6 && front.nav?.turn < front.nav?.aside.length && Math.cos(front.root.rotation.y - want) < -.5) return stop();
        const join = detour(p, nav.path, past, nav.aside, true);
        if (join >= 0) { nav.wait = nav.turn = 0; nav.join = join; }
        else if (join === -1) {
          nav.askAt = field.clock + 1;
          // 전차 앞 골목에서는 앞에서 쏘는 적의 뒤에 줄을 선다.
          if (nav.near && front.nav?.firing) { nav.wait = 0; nav.parked = true; }
          else if (nav.wait > 6 && alley(p)) { nav.wait = 0; nav.pass = field.clock + 5; nav.through = front; }
        }
      }
      return stop();
    };
    if (front) return queued();
    e.root.rotation.y += THREE.MathUtils.clamp(err, -rate, rate);
    const speed = own * fast * Math.max(.12, Math.cos(Math.min(1.45, Math.abs(err)))), step = speed * dt, nx = p.x + Math.sin(e.root.rotation.y) * step, nz = p.z + Math.cos(e.root.rotation.y) * step;
    if (front = touching(e, nx, nz)) return queued();
    nav.wait = 0;
    if (walled(nx, nz) || field.water(nx, nz) === 1 && !field.deckAt(nx, nz, p.y + .5)) {
      if (field.clock >= nav.askAt) {
        const join = detour(p, nav.path, nav.i, nav.aside);
        if (join !== undefined) nav.askAt = field.clock + 1;
        if (join >= 0) { nav.turn = 0; nav.join = join; }
        else if (join === -1) { nav.path = null; nav.at = field.clock - 2; }
      }
      return held();
    }
    p.x = nx; p.z = nz;
    nav.parked = false;
    tally();
    go(e, Math.sin(e.root.rotation.y) * speed, Math.cos(e.root.rotation.y) * speed);
    return step;
  };
}
