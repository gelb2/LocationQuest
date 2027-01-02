// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 지도의 건물이 맞고 무너지는 자리. 조각이 설 때 건물마다 윤곽과 높이만 적어 두고, 처음 맞은 한 채를 합친 메쉬에서 지워 같은 모양의 층 묶음으로 바꾼다.
// 층 묶음은 지도가 그 건물을 지을 때 쓴 함수·재질로 만든 벽과 지붕을 층 높이에서 자른 것이다. 붕괴 네 방식과 체력 식은 원본 코드(game-mode/src/world/buildings.js)가 맡는다.
// 전투가 부르는 이름은 여기서만 field 에 적는다. 떼어 낸 목록은 ruin-cut, 무너질 차례는 ruin-queue, 무너진 기록은 ruin-book, 바닥 파편은 ruin-rubble 이 쥔다.
import { field } from '../../../game-mode/src/field/hook.js';
import { late } from '../../../game-mode/src/late.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { concreteDebris, debris, fallingTiers, fracturedChunks, rubbleGroup } from '../../../game-mode/src/world/buildings.js';
import { record, turned } from './building-record.js';
import { wireCrumble } from './crumble.js';
import { cutCounts, cutEvictions, mountPieces, watchCuts } from './cut.js';
import { cutPointCounts } from './cut-points.js';
import { place, unplace } from './ground.js';
import { hooks } from './hooks.js';
import { clearModel, modelled, restoreModel } from './models.js';
import { piecePaints } from './piece-paints.js';
import { ruinBook } from './ruin-book.js';
import { ruinCuts } from './ruin-cut.js';
import { keep, modelOf, raise } from './ruin-landmarks.js';
import { ruinLayer } from './ruin-lay.js';
import { enroll, erase, isShell, putBack } from './ruin-merged.js';
import { ruinPaint } from './ruin-paint.js';
import { roomy, ruinQueue } from './ruin-queue.js';
import { ruinRubble } from './ruin-rubble.js';
import { ruinView } from './ruin-view.js';
import { camera } from './scene.js';
import { setLean, wallDamage } from './wall-damage.js';
import { battleWork } from './work.js';

const recordStep = 128;
const chunkLimit = 260; // 가라앉은 파편을 이만큼만 남긴다. 원본은 건물 18채라 제한이 없다.

export function wireRuins(renderer, world) {
  const { mats } = world, view = ruinView(tankRoot.position, world.inDrawReach), { protectedBuilding, protectedAt } = view;
  const walls = wallDamage(), paint = ruinPaint(mats.facades, world.cover);
  const rubble = ruinRubble(mats, paint, world.inDrawReach), book = ruinBook(world.props, rubble);
  const layer = ruinLayer(rubble, book.regrow, view.seesBuilding);
  const cuts = ruinCuts(mats, paint, world.roofs, world.cover, settled);
  const queue = ruinQueue(cuts, topple);
  const waiting = new Set();   // 체력이 깎여 떼어 낼 건물

  /** 무너지는 중에 통째로 치우는 건물. 차례에서 빼고, 아직 적지 않았으면 한 번 적는다. */
  function settled(b) {
    queue.take(b);
    if (book.has(b)) return;
    book.write(b);
    field.onCollapse(b);
  }
  function topple(b, hit) {
    book.write(b);
    field.crash(b, hit);
    field.onCollapse(b);
  }
  const ahead = [], around = [];
  /** 45m 안에 든 모형은 부품을 미리 읽고, 달려가는 앞 14m 안의 건물 한 채는 미리 떼어 낸다. 닿거나 무너지는 순간에 하지 않는다. */
  function warm() {
    if (field.tick % 12) return;
    const { x, z } = tankRoot.position, way = Math.sign(late.steeringPolicy.linearVel), sin = Math.sin(tankRoot.rotation.y) * way, cos = Math.cos(tankRoot.rotation.y) * way;
    // 큰 모형은 작업 스레드가 맡는다(cut-ahead.js). 맡은 모형은 아래에서 읽지 않는다.
    cuts.ahead.tidy(x, z);
    for (const b of field.near(x, z, 45, around)) if (!b.isDeck && b.state === 'intact' && !b.group && b.tile.state === 'built') cuts.ahead.prepare(b);
    if (way) for (const b of field.near(x + sin * 10, z + cos * 10, 5, ahead)) if (!b.isDeck && !b.over && !b.lasting && b.state === 'intact' && !b.group && field.gap(b, x + sin * 11, z + cos * 11) < 3) { b.push ??= [sin, cos]; cuts.separate(b); return; }
    for (const b of field.near(x, z, 45, around)) if (!b.isDeck && b.state === 'intact' && b.tile.state === 'built' && b.model === undefined && modelled(b)) { modelOf(b); if (b.model !== undefined) return; }
  }

  wireCrumble();
  Object.assign(field, {
    separate: cuts.parted, rubble: layer.fell, setLean, turned, ruinView: view.aim, trims: () => paint.trims,
    // 기관포 몇 발로는 떼어 내지 않는다. 체력의 8% 가 깎일 때 층 묶음으로 바꾼다.
    beforeDamage: (b, dmg) => { if (!b.isDeck && !b.group && b.maxHp - b.hp + dmg > b.maxHp * .08) waiting.add(b); },
    /** 밀기 시작한 건물을 층 묶음으로 떼어 낸다. 따로 서야 떨린다. */
    part: b => { if (!b.group) cuts.separate(b); },
    /** 가까운 한 채로 자르는 코드를 로딩에서 한 번 돌린다. */
    rehearseCut(x, z) {
      const b = field.near(x, z, 80, around).find(b => !b.isDeck && !b.lasting && b.state === 'intact' && !b.group && b.tile.state === 'built' && !modelled(b));
      if (b) cuts.rehearse(b);
    },
    /** 한꺼번에 여러 채가 맞으면 한 프레임에 한 채씩 떼어 낸다. 무너지는 건물은 그 자리에서 떼어 낸다. */
    updateRuins(dt) {
      field.updateCrumble(dt);
      if (!cuts.busy()) cuts.tearNext();
      queue.advance();
      warm();
      if (field.tick % 3 === 1) layer.tend(tankRoot.position.x, tankRoot.position.z);
      if (cuts.busy()) return;
      for (const b of waiting) {
        const ready = b.state === 'intact' && !b.group && b.tile.state !== 'gone';
        if (ready && (cuts.ahead.waiting(b) || !roomy())) continue;
        // 따로 만든 모형은 읽는 일과 자르는 일을 다른 프레임에 한다.
        if (ready && b.model === undefined && modelled(b) && modelOf(b)) return;
        waiting.delete(b);
        if (ready) { cuts.separate(b); return; }
      }
      const returning = field.wallCracks.nextVisible(protectedBuilding);
      if (returning) { if (cuts.ahead.waiting(returning) || !roomy()) waiting.add(returning); else cuts.separate(returning); }
    },
    beforeCollapse: (b, dir, hit) => {
      if (b.lasting) return true;
      if (b.isDeck || b.isHalt) { b.state = 'collapsing'; b.fall(dir, hit); return true; }
      // 모형이 선 자리는 부품을 읽은 뒤에 무너뜨린다. 없으면 그대로 둔다.
      if (!b.group && modelled(b) && !cuts.ahead.large(b) && !modelOf(b)) return true;
      if (dir?.lengthSq() > 1e-4) b.push = [dir.x, dir.z].map(value => value / Math.hypot(dir.x, dir.z));
      b.state = 'collapsing'; b.hp = 0;
      queue.enter(b, hit);
      return true;
    },
    finishRuins: cuts.finish,
    ruinsLeft: book.checkpoint,
    /** 지금 무너진 건물 목록의 이름. 되돌리면 바뀐다. */
    ruinsName: () => hooks.name,
    /** 전차가 밟고 있는 둘레의 무너진 건물. 목록 전체가 옛것이어도 전차가 선 자리의 건물은 다시 서지 않게 한다. */
    ruinsNear(x, z) {
      const tiles = {}, models = [];
      for (const b of field.near(x, z, 20, around)) if (!b.isDeck && hooks.fallen.get(b.tile.id)?.has(b.id)) { (tiles[b.tile.id] ??= []).push(b.id); if (b.special) models.push(b.key); }
      return { tiles, models };
    },
    keepRuins: view.keepTile,
    trim() {
      if (!view.aimed) view.aim(camera);
      for (const b of cuts.parted) if (b.state === 'intact' && b.targetLean > 0 && !b.bare) book.strip(b);
      for (let i = 0; fracturedChunks.length > chunkLimit && i < fracturedChunks.length; i++) {
        const { mesh, settled } = fracturedChunks[i], { x, z } = mesh.position;
        if (!settled || protectedAt(x, z)) continue;
        if (!view.visibleChunk(mesh)) { fracturedChunks[i].recycle(); fracturedChunks.splice(i--, 1); }
      }
      // drop 은 지금 보는 건물만 목록에서 뺀다. 빠지면 같은 자리를 다시 본다.
      for (let i = 0; i < cuts.parted.length; i++) {
        const b = cuts.parted[i];
        if (b.state === 'ruined') { if (b.ruinDrawn) cuts.drop(b); else b.ruinDrawn = true; } else if (b.state === 'intact' && !cuts.returning(b) && !b.pushed && !b.bare && !b.targetLean && (!b.special || b.stood) && !protectedBuilding(b)) cuts.unpart(b);
        if (cuts.parted[i] !== b) i--;
      }
    },
    /** 모든 건물을 처음대로 돌린다. `rebuilt` 를 주면 다시 지을 조각의 번호만 거기에 더하고, 짓는 일은 부른 쪽이 한 번에 한다. */
    restoreBuildings(rebuilt) {
      const again = rebuilt ?? new Set();
      // 아직 열리지 않은 조각은 무너진 건물을 뺀 채 짓는 중일 수 있다. 연 조각만 보면 그 건물이 빠진 채 선다.
      for (const [id, ids] of hooks.fallen) if (ids.size) again.add(id);
      walls.clear();
      field.wallCracks.clear();
      waiting.clear();
      queue.clear();
      for (const chunk of fracturedChunks) chunk.recycle();
      for (const tier of fallingTiers) tier.recycle();
      for (const each of concreteDebris) each.recycle();
      fracturedChunks.length = fallingTiers.length = concreteDebris.length = 0;
      const changed = new Set([...cuts.parted, ...book.all()]);
      for (const tile of field.tiles.values()) for (const b of tile.houses ?? []) if (b.hp < b.maxHp) changed.add(b);
      for (const b of changed) {
        const standing = field.tiles.get(b.tile.id) === b.tile && b.tile.state !== 'gone';
        rubble.clear(b);
        restoreModel(b);
        cuts.drop(b);
        world.roofs?.unveil(b.tile, b.id);
        book.erase(b);
        // 합친 메쉬가 그대로 서 있으면 지운 좌표를 되돌리고, 조각이 다시 지어졌으면 한 번 더 짓는다. 벽에 달린 것은 다시 지어야 돌아온다.
        if (standing && (book.has(b) || b.special || b.bare) || !standing && field.tiles.has(b.tile.id)) again.add(b.tile.id);
        if (standing) putBack(b.saved);
        Object.assign(b, { rubbleMesh: null, pushed: 0, fellAt: -99, cleared: null, push: null, craters: [], saved: null, bare: false, special: false, model: undefined, hp: b.maxHp, state: 'intact', damageStage: 0, leanAngle: 0, targetLean: 0, shake: 0, hitCooldown: 0, smokeAcc: 0 });
      }
      book.clear(); layer.forget(); cuts.forgetReturning();
      field.clearCrumble();
      if (!rebuilt) for (const id of again) world.again(id);
      field.shade();
    },
    /** 첫 화면으로 나가며 적어 둔 목록(`ruinsLeft`)대로 다시 무너뜨린다. 지도를 처음대로 돌린 뒤에만 부른다. 페이지를 새로 열 때와 같은 길로 잔해를 놓는다. */
    recallBuildings(saved) {
      hooks.recall(saved);
      for (const [id, ids] of hooks.fallen) if (ids.size) world.again(id, { keepInputs: true });
    },
    /** 조각에 새로 들어온 것에서 이미 무너진 건물의 몫을 지운다(무너질 때 만드는 중이던 것). */
    joinRuins(tile, group) {
      enroll(tile, group);
      raise(tile, group);
      for (const id of hooks.fallen.get(tile.id) ?? []) {
        erase(tile, id, () => true);
        const b = book.find(tile, id);
        if (b?.special && b.tile === tile) clearModel(b, field.gap, group);
      }
      for (const b of cuts.parted) if (b.tile === tile && b.state === 'intact' && !cuts.returning(b)) {
        erase(tile, b.id, b.special ? () => true : isShell, b.saved);
        if (b.special) clearModel(b, field.gap, group);
      }
    },
    /** 벽에 달린 것이 무너진 뒤에 들어오면 다시 지운다. `box` 는 조각 안 좌표의 네모다. */
    stripLate(tile, box) {
      const [ox, oz] = tile.offset;
      for (const b of tile.houses ?? []) if (b.bare && b.box[0] <= box[2] + ox && b.box[2] >= box[0] + ox && b.box[1] <= box[3] + oz && b.box[3] >= box[1] + oz) book.strip(b);
    },
    /** 조각을 열기 전에 건물 기록을 `recordStep` 채마다 쉬며 만든다. 한꺼번에 만들면 휴대폰에서 20ms가 걸린다. */
    *buildingSteps(tile) {
      const { buildings, covers = [] } = tile.data.structures;
      const ready = tile.readyHouses = new Map();
      for (const item of [...buildings, ...covers]) {
        if (ready.size % recordStep === recordStep - 1) yield;
        ready.set(item, record(tile, item));
      }
      yield;
    },
    openBuildings(tile) {
      // 길 위에 뜬 시설(mapped/over-road.js)은 포탄만 막는다. 밑으로 전차와 적이 지나간다.
      const { buildings, covers = [] } = tile.data.structures, overhead = new Set(covers), { readyHouses } = tile;
      tile.readyHouses = undefined;
      tile.houses = [...buildings, ...covers].map(item => {
        const old = book.find(tile, item.id) ?? book.recall(tile, item);
        if (old) { old.tile = tile; if (overhead.has(item)) old.over = true; place(old); if (old.state === 'ruined') layer.open(old); if (old.special) { erase(tile, item.id, () => true); clearModel(old, field.gap); } return old; }
        const b = readyHouses?.get(item) ?? record(tile, item);
        if (overhead.has(item)) { b.over = true; if (item.posts) keep(b); }
        if (walls.open(b)) {
          if (b.pushed || b.targetLean || b.damageStage) waiting.add(b);
          else field.wallCracks.watch(b);
        }
        place(b);
        return b;
      });
    },
    layRuins: layer.lay, ruinsWaiting: layer.waiting,
    closeBuildings(tile) {
      queue.flush(tile);
      for (const b of tile.houses ?? []) {
        unplace(b);
        waiting.delete(b);
        cuts.ahead.forget(b);
        field.wallCracks.forget(b);
        if (b.state === 'collapsing') field.endFall(b);
        if (b.state === 'ruined') { rubble.clear(b); cuts.drop(b); book.shelve(b); }
        else if (b.state === 'intact') {
          if (!b.lasting) walls.leave(b);
          if (b.group) cuts.drop(b);
        }
      }
      tile.houses = undefined;
    },
    /** 로딩 때 파편의 자리를 잡는다. */
    reservePieces(charred, lifetime) {
      // 가장 먼저 맡겨 잔해와 조각을 모두 거둔 뒤에 돈다.
      lifetime.defer(paint.release);
      cuts.reserve(lifetime, world.stage);
      cuts.ahead.open(lifetime);
      field.cutsReady = cuts.ahead.ready;
      field.cutsAhead = cuts.ahead.counts;
      field.clearCuts = cuts.ahead.clear;
      field.buildingCounts = cuts.counts;
      mountPieces(rubbleGroup, lifetime, mats.bridge, world.stage, world.stage && piecePaints(world, paint.trims, hooks.tiles.values()));
      field.wallCracks.mount(rubbleGroup, lifetime);
      field.cutCounts = cutCounts;
      field.cutEvictions = cutEvictions;
      field.cutWorkCounts = () => battleWork().counts();
      watchCuts(view.inSight);
      lifetime.defer(() => watchCuts(null));
      field.cutPointCounts = cutPointCounts;
      const groundParts = field.groundParts = rubble.reserve();
      lifetime.defer(() => { groundParts.dispose(); if (field.groundParts === groundParts) field.groundParts = null; });
      debris.prepare(charred, lifetime);
    },
  });
}
