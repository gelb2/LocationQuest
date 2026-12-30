// 정본: [60프레임](../../../design/BATTLE-CANON.md#60프레임)
// 원본이 만든 탱크와 적을 로딩 때 합치고, 적은 종류마다 몇 기씩 만들어 두었다가 꺼내 쓴다.
import * as T from 'three';
import { stationUnit } from '../../../game-mode/src/enemies/station.js';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { openEnemySession } from '../../../game-mode/src/field/enemy-session.js';
import { pbr } from '../../../game-mode/src/tank/materials.js';
import { muzzleFlashes, podTubeCells, tankRoot, trackShoeMesh, wheelMeshes } from '../../../game-mode/src/tank/hull.js';
import { weaponModules } from '../../../game-mode/src/tank/modules.js';
import { applyScorchedWreckMaterials, charredPair, charsDark, crushedWrecks, enemies, enemyGroup, releaseWrecks } from '../../../game-mode/src/enemies/assets.js';
import { concreteDebris } from '../../../game-mode/src/world/buildings.js';
import { buildFighterJetMesh } from '../../../game-mode/src/enemies/jet-art.js';
import { createEnemyMesh } from '../../../game-mode/src/enemies/meshes.js';
import { origMaterials } from '../../../game-mode/src/world/city.js';
import { fuse, fusedMaterial, fuseSteps, rollingMaterial } from '../render/merge.js';
import { camera, layer, scene } from './scene.js';
import { updateShown } from './shown.js';
import { acceptModel, factoryTireMat } from '../../../game-mode/src/enemies/factory/unit.js';
import { fleet, specOf } from '../../../game-mode/src/enemies/units/index.js';
import { copyOf, levelsOf, recycleCopies } from './unit-copy.js';
import { openUnitDraw, unitDraw } from './unit-draw.js';
import { cardRule, openUnitCards } from './unit-cards.js';
import { openPlayerDraw, steps } from './player-draw.js';
import { playerNear } from './player-near.js';
import { fuseArm, fuseHull } from './player-shape.js';
import { pictures } from '../shared/draw-rules.js';
import { unitShape } from './unit-draw-shape.js';
import { assembleFirst } from './loading.js';
import { returnSources } from './unit-sources.js';
import { dropOnUpload, sceneLifetime } from '../webgl-resources.js';
export { gunDetail } from './unit-copy.js';

/** 숨긴 사본과, 묶어 그리는 멈춘 잔해(unit-draw.js)의 행렬은 맞추지 않는다. */
function whenShown(force) { if (this.visible && !this.still) updateShown.call(this, force); }

const local = (mesh, anchor, out = new T.Vector3()) => anchor.worldToLocal(mesh.getWorldPosition(out));

/** 그림자는 세모가 적은 도형(shadow-own.js)이 드리운다. 합치기 전에 끄면 그림자용 도형도 만들지 않는다. */
const shadeless = root => root.traverse(object => { object.castShadow = false; });

let turning, tankPaint, tankSteps, near;
const moduleShapes = new Map(); // 부포 id → 처음 합친 지오메트리
/** 부포 한 문을 전차의 재질로 합친다. 같은 부포는 합친 지오메트리를 함께 쓴다. 합친 메시로는 그림판만 찍고, 화면에는 단 부포를 한 번에 그린다(player-near.js). */
function joinModule(module) {
  shadeless(module);
  const { id } = module.userData, made = fuseArm(module, tankPaint), left = near.learn(module, made), shapes = moduleShapes.get(id);
  if (!shapes) moduleShapes.set(id, made.map(mesh => mesh.geometry));
  else made.forEach((mesh, i) => { mesh.geometry.dispose(); mesh.geometry = shapes[i]; });
  for (const mesh of made) mesh.name = 'Player ' + mesh.name;
  module.userData.unit = true;
  module.userData.steps = steps(left, { shots: made });
}
const keepSurfaces = root => root.traverse(object => { if (object.isMesh && !object.userData.isHitProxy && !object.userData.shadowOnly && !object.userData.posed) origMaterials.set(object, object.material); });
/** 합친 전차에 뒤에 더하는 부포. fuseTank 뒤에 부른다. */
export function fuseModule(module) {
  joinModule(module);
  keepSurfaces(module);
}
/** 전차는 모듈에 한 벌뿐이라 한 번만 합친다. 전투를 다시 만들면 합친 전차를 그대로 쓴다. */
export function fuseTank() { return turning ??= fuseTankOnce(); }
function fuseTankOnce() {
  tankPaint = fusedMaterial('tank', pbr);
  shadeless(tankRoot);
  const made = fuseHull(tankPaint);
  for (const mesh of [...made, trackShoeMesh]) mesh.name = 'Player ' + (mesh.name || 'track shoes');
  near = playerNear({ made, paint: tankPaint });
  tankSteps = steps(near.meshes, { levels: near.levels, shots: [...made, ...podTubeCells.map(cell => cell.nose)] });
  for (const module of weaponModules) joinModule(module);
  near.place();
  tankRoot.userData.unit = true;
  // 바퀴는 셰이더가 돌리므로 원본이 바퀴마다 적는 각도를 받을 자리가 필요 없다.
  wheelMeshes.length = 0;
  // 표면 검수 모드(법선맵·와이어)는 합친 메쉬의 재질을 바꾼다.
  origMaterials.clear();
  for (const root of [tankRoot, ...weaponModules]) keepSurfaces(root);
  return () => { for (const { mesh } of muzzleFlashes) mesh.visible = false; }; // 포구의 빛 공은 그리지 않는다. 불길은 flames.js 가 그린다.
}

import { subjectBounds } from './subject.js';
import { waveRoster } from './course-waves.js';
import { field } from '../../../game-mode/src/field/hook.js';

const tire = rollingMaterial(factoryTireMat);
const rolled = new Map([[factoryTireMat, tire]]);
const parts = ['bodyPivot', 'turretGrp', 'barrelRecoilGrp', 'chinGunGrp', 'mainRotor', 'upperRotor', 'tailRotor'];
const leaves = ['hpGroup', 'muzzleFlash', 'mgFlash', 'coaxFlash', 'trackShoeMesh', 'navStrobe'];

function* template(kind, spec, fused, model) {
  const tiers = [];
  for (let tier = 0; tier < 3; tier++) {
    const unit = model.build(() => kind === 'jet' ? buildFighterJetMesh(tier, spec) : createEnemyMesh(kind, tier, spec));
    const { root } = unit, wheels = new Map();
    root.updateMatrixWorld(true);
    for (const wheel of unit.wheels ?? []) {
      const { y, z } = local(wheel, root);
      wheel.traverse(object => { if (object.isMesh) wheels.set(object, { y, z, k: wheel.userData.k ?? 1 }); });
    }
    yield 'mesh:' + tier;
    yield* fuseSteps(root, {
      moves: new Set([...parts.map(key => unit[key]), ...unit.pylonBombs ?? [], ...unit.leadingEdges ?? []].filter(Boolean)),
      leave: new Set([...leaves.map(key => unit[key]), ...unit.abCones ?? []].filter(Boolean)),
      wheels, rolled, dark: charsDark, fused, compact: true,
    });
    if (unit.shadowMesh && tier === 0) fuse(unit.shadowMesh, { fused, compact: true });
    tiers.push(unit);
    yield 'tier:' + tier;
  }
  const [near, ...far] = tiers;
  subjectBounds(near, spec.id);
  function pieces(unit) {
    const anchors = [['root', unit.root], ...parts.map(key => [key, unit[key]]),
      ...(unit.pylonBombs ?? []).map((bomb, i) => ['bomb' + i, bomb]),
      ...(unit.leadingEdges ?? []).map((edge, i) => ['leadingEdge' + i, edge])];
    const found = new Map();
    for (const [key, at] of anchors) for (const mesh of at?.children ?? []) {
      if (mesh.userData.part) found.set(key + mesh.userData.part + (mesh.userData.rolls ? 'r' : ''), mesh);
    }
    return found;
  }
  const others = far.map(pieces), links = [];
  for (const [key, mesh] of pieces(near)) {
    const [middle, small] = others.map(found => found.get(key)?.geometry ?? null);
    // 그림자는 중간 단계 외곽선을 쓴다.
    if (mesh.userData.shadowOnly && middle) mesh.geometry = middle;
    const levels = mesh.userData.shadowOnly ? [mesh.geometry] : [mesh.geometry, middle, small];
    if (!mesh.userData.shadowOnly) levelsOf.set(mesh, levels);
    links.push({ mesh, levels });
  }
  return { unit: near, shape: yield* unitShape(near, links, { dark: charsDark, fused, lifetime: fused.lifetime }) };
}

/** 나와 있는 사본마다 바퀴를 굴리고 거리 단계를 정한다. 쉬는 잔해가 화면 밖인지 볼 카메라는 그런 잔해를 처음 만났을 때 한 번만 맞춘다. */
function rollCopies(owner, crowd, scale) {
  const { position } = camera;
  let aimed = false;
  for (const copy of owner.values()) {
    const { root, spec } = copy.made;
    if (root.still && copy.waits(position, scale)) continue;
    copy.roll();
    const away = position.distanceTo(root.position), reach = scale * (spec.size.length ?? 8);
    if (root.still && !aimed) { crowd.aim(camera); aimed = true; }
    copy.see(reach / Math.max(1, away), field.clock, away, root.still && crowd.apart(copy));
    if (root.still) copy.wait(position, scale, reach, away);
  }
}

const materialKey = material => {
  const custom = material.customProgramCacheKey?.();
  return [
    custom || (material.onBeforeCompile === T.Material.prototype.onBeforeCompile ? material.type : material.id),
    material.isShaderMaterial ? material.id : '',
    Number(Boolean(material.transparent)), material.alphaTest > 0 ? 1 : 0,
    Number(Boolean(material.alphaToCoverage)), Number(Boolean(material.premultipliedAlpha)),
    material.side, Number(Boolean(material.map)), Number(Boolean(material.normalMap)),
    Number(Boolean(material.roughnessMap)), Number(Boolean(material.metalnessMap)),
    Number(Boolean(material.emissiveMap)), Number(Boolean(material.alphaMap)),
    Number(Boolean(material.envMap)), Number(Boolean(material.aoMap)), Number(Boolean(material.lightMap)),
    Number(Boolean(material.flatShading)), Number(Boolean(material.vertexColors)), Number(Boolean(material.wireframe)),
    Number(Boolean(material.fog)),
  ].join(':');
};
const shaderEntryKey = (material, object) =>
  `${materialKey(material)}:${object.type}:${Boolean(object.isInstancedMesh)}:${Boolean(object.instanceColor)}:${Boolean(object.castShadow)}:${Boolean(object.receiveShadow)}:${Boolean(object.geometry?.attributes?.color)}`;

async function submitEntries(entries, { spec, stage, pass, compiled, prepare, measure, isStopped, onlyNew = false }) {
  const batches = [];
  for (const entry of entries) {
    let tail = batches.at(-1);
    if (!tail || tail.length >= 12) batches.push(tail = []);
    tail.push(entry);
  }
  const firsts = batches.map(batch => batch.filter(({ material, object }) => {
    const key = shaderEntryKey(material, object);
    if (compiled.has(key)) return false;
    compiled.add(key);
    return true;
  }));
  await Promise.all(batches.map(async (batch, i) => {
    const draw = (items, compile) => {
      if (isStopped()) return;
      const at = performance.now(), wait = pass.draw(items, compile);
      measure(spec, compile ? stage + 'Compile' : stage, at);
      return wait;
    };
    if (firsts[i].length) await prepare(() => draw(firsts[i], true));
    if (!isStopped() && (!onlyNew || firsts[i].length)) await prepare(() => draw(batch, false));
  }));
}

const compiledTracker = () => {
  const byPass = new WeakMap();
  return pass => {
    if (!pass || (typeof pass !== 'object' && typeof pass !== 'function')) return;
    let set = byPass.get(pass);
    if (!set) byPass.set(pass, set = new Set());
    return set;
  };
};

function pendingRoster(initials, second, seed, wave) {
  const pending = new Map(), starting = new Set(initials.map(entry => entry.spec.id));
  for (const entry of [...second, ...waveRoster(fleet, seed, wave + 1).flat()]) if (!starting.has(entry.spec.id)) pending.set(entry.spec.id, entry);
  for (const [kind, specs] of Object.entries(fleet)) for (const spec of specs) if (!starting.has(spec.id)) pending.set(spec.id, { kind, spec });
  return pending;
}

/** 기종마다 모형의 사본과, 그것을 묶어 그리는 메시(unit-draw.js)를 준비한다. */
export function stockUnits(renderer, models, prepare) {
  const { first, sizes } = models;
  const bytes = Object.values(fleet).flat().length * (sizes[0] ** 2 + 2 * sizes[1] ** 2) * 16 / 3;
  const kinds = new Map(), owner = new Map();
  const stock = sceneLifetime(), wreckFades = new Set();
  const recycle = recycleCopies(kinds, owner, enemies, crushedWrecks, concreteDebris);
  const trace = field.spawnTrace;
  let closeEnemySession, stopped = false, longestStep = 0, mainWarm, gunWarm, shadowWarm, pending = new Map();
  function measure(spec, stage, began) {
    longestStep = Math.max(longestStep, performance.now() - began);
    trace?.step(spec, stage, began);
  }
  async function runSteps(steps, spec) {
    const step = () => {
      if (stopped) return;
      const began = performance.now(), result = steps.next();
      measure(spec, result.done ? 'lodLinks' : result.value ?? 'fuse', began);
      return result;
    };
    while (!stopped) {
      const result = await prepare(step);
      if (result?.done) return result.value;
    }
  }
  const capacity = { heavy: 7, light: 7, air: 8, jet: 7 }, land = (x, z, y) => field.height(x, z, y);
  const crowd = openUnitDraw({ rows: Object.entries(fleet).reduce((sum, [kind, specs]) => sum + capacity[kind] * specs.length, 0), among: enemyGroup, burning: crushedWrecks, land, lifetime: stock });
  scene.draw(crowd.group);
  const cards = openUnitCards({ renderer, lifetime: stock, prepare, kinds: crowd.kinds, burning: crushedWrecks, land });
  scene.draw(cards.group);
  const player = tankSteps && openPlayerDraw({ tank: tankSteps, join: module => { fuseModule(module); layer(module); return module; }, lifetime: stock, group: cards.group, cell: pictures.player.cell * cardRule().cell / pictures.unit.cell, ford: () => field.ford });
  async function assemble({ kind, spec }, next) {
    const requested = trace && performance.now();
    const loading = models.model(spec);
    models.ahead(next ?? pending.values());
    const takeModel = await loading;
    trace?.step(spec, 'workerWait', requested);
    if (stopped) return;
    const model = await prepare(() => {
      if (stopped) return;
      const at = performance.now(), source = takeModel(data => acceptModel(spec, data));
      stock.defer(source.dispose);
      measure(spec, 'acceptModel', at);
      return source;
    });
    if (stopped) return;
    const at = performance.now(), { paint } = model, fused = fusedMaterial(spec.id, paint, pbr.normalMap, stock);
    measure(spec, 'fusedMaterial', at);
    const { unit, shape } = await runSteps(template(kind, spec, fused, model), spec) ?? {};
    if (!unit || stopped) return;
    returnSources(model.tiers, unit.root);
    model.settle();
    const free = await runSteps((function* () {
      const copies = [];
      for (let i = 0; i < capacity[kind]; i++) {
        const copy = copyOf(unit, layer);
        copies.push(copy);
        stock.defer(copy.dispose);
        yield 'copy';
      }
      // 다시 올릴 일이 없는 그림이다. 32기종의 원본을 남기면 180MB를 전투 내내 붙잡는다.
      for (const map of [paint.map, paint.normalMap, paint.roughnessMap]) { renderer.initTexture(dropOnUpload(map)); yield 'texture'; }
      return copies;
    })(), spec);
    return free && { kind, spec, free, shape };
  }
  const compiledFor = compiledTracker(), isStopped = () => stopped;
  const submit = (spec, stage, pass, entries, compiled = compiledFor(pass), onlyNew = false) =>
    pass ? submitEntries(entries, { spec, stage, pass, compiled, prepare, measure, isStopped, onlyNew }) : undefined;
  async function warm({ kind, spec, free, shape }, waitJoin, doneJoin) {
    function* main(copy, first) {
      // 거리별 정점은 모든 사본이 공유하지만, 1·2단계의 BufferGeometry 인스턴스도 미리 올려 전투 중 등록을 막는다.
      // 불투명 부품은 unitDraw 가 일괄 그리므로 개별 lod-fade 는 투명 부품(유리)만 준비한다.
      for (let tier = 0; tier < (first ? 3 : 1); tier++) yield* copy.meshes(tier, first);
      if (first) for (const entry of copy.meshes(0, true, 'in')) if (entry.material.transparent) yield entry;
    }
    const beganFirst = trace && performance.now(), rest = [];
    if (free.length > 1) {
      for (let i = 1; i < free.length; i++) {
        const began = trace && performance.now();
        for (const entry of main(free[i], false)) rest.push(entry);
        trace?.step(spec, 'copyDraw', began);
      }
    }
    await Promise.all([
      submit(spec, 'mainDraw', mainWarm, main(free[0], true)).then(() => { trace?.step(spec, 'copyDraw', beganFirst); }),
      rest.length ? submit(spec, 'mainDraw', mainWarm, rest, undefined, true) : undefined,
      submit(spec, 'gunDraw', gunWarm, free[0].meshes(0, true), undefined, true),
    ]);
    if (stopped) return;
    const wreck = free.at(-1), { root, hpGroup } = wreck.made;
    applyScorchedWreckMaterials({ root, kind: kind === 'jet' ? 'air' : kind, hpGroup });
    await Promise.all([
      submit(spec, 'wreckDraw', mainWarm, wreck.meshes(0, true)),
      submit(spec, 'gunWreckDraw', gunWarm, wreck.meshes(0, true), undefined, true),
    ]);
    if (stopped) return;
    // 묶어 그리는 메시도 로딩에서 한 번 그려 셰이더와 버퍼를 올린다.
    let group;
    try {
      await waitJoin;
      group = await prepare(() => stopped ? undefined : crowd.join(spec, shape, free, charredPair(kind === 'jet' ? 'air' : kind)));
    } finally {
      doneJoin?.();
    }
    if (!group) return;
    const together = crowd.entries(group);
    await Promise.all([
      submit(spec, 'groupDraw', mainWarm, [...together[0], ...cards.entries(group)]),
      submit(spec, 'groupShadowDraw', shadowWarm, together[1]),
    ]);
    if (stopped) return;
    // 그림판을 찍는다. 읽기와 압축은 다음 기종을 짓는 동안 이어지고, 다 끝나기를 next() 가 기다린다.
    await prepare(() => stopped || cards.shoot(kind, spec, group));
    if (stopped) return;
    const sources = new Set();
    if (!unitDraw.wrecks) await submit(spec, 'wreckFadeDraw', mainWarm, wreck.wreckFades(wreckFades, sources));
    else wreck.wreckFades({ has: () => true }, sources).next();
    if (stopped) return;
    for (let i = 0; i < free.length; i += 4) {
      const chunk = free.slice(i, i + 4);
      await prepare(() => {
        if (stopped) return;
        for (const copy of chunk) {
          const at = performance.now();
          copy.prepareWreck(sources);
          copy.renew();
          stock.defer(stationUnit(copy.made, enemyGroup));
          // 세워 둔 사본은 보일 때만 맞춘다. 보이는 사본도 숨긴 다른 단계의 모형은 건너뛴다.
          copy.made.root.updateMatrixWorld = whenShown;
          if (copy.made.shadowMesh) copy.made.shadowMesh.updateMatrixWorld = whenShown;
          measure(spec, 'renew', at);
        }
      });
      if (stopped) return;
    }
    // 대기 중인 사본은 꺼낸 역순으로 돌려준다. 출격 자체는 기존 웨이브의 가용 수 검사를 거친다.
    const pool = new ReusePool(free.length, i => free[free.length - i - 1]);
    kinds.set(spec.id, { free, pool });
    field.unitPrepared?.(spec.id);
  }
  /** 내 전차의 먼 모형과 단계를 바꾸는 재질을 올리고 그림판을 찍는다. */
  async function readyPlayer() {
    await submit({ id: 'player' }, 'playerDraw', mainWarm, player.entries());
    await prepare(() => {
      if (stopped) return;
      const shots = player.shots();
      cards.film(shots, ids => player.take(ids, shots));
    });
  }
  const initials = [...new Map(first[0].map(entry => [entry.spec.id, entry])).values()];
  const assembled = assembleFirst(initials, models, assemble, () => stopped);
  assembled.catch(() => closeEnemySession?.());
  pending = pendingRoster(initials, first[1], field.seed, models.wave);
  models.ahead(pending.values());
  async function preload(progress) {
    let warming = Promise.resolve();
    try {
      while (!stopped && pending.size) {
        const entry = pending.values().next().value;
        pending.delete(entry.spec.id);
        const unit = await assemble(entry);
        await warming;
        if (unit && !stopped) {
          warming = warm(unit).then(() => { if (!stopped) progress(); });
        }
      }
      await warming;
    } finally {
      await warming.catch(() => {});
    }
  }
  if (player) cards.accompany({ shots: [], arrange: player.arrange });
  const takeUnit = (kind, spec = specOf(kind)) => {
    const at = trace && performance.now();
    const made = recycle.take(spec);
    trace?.cost('pool', at);
    return made;
  };
  closeEnemySession = openEnemySession(takeUnit);
  return {
    assembled,
    async initial(main, gun, shadow) {
      mainWarm = main; gunWarm = gun; shadowWarm = shadow;
      let prevJoin = Promise.resolve();
      try {
        await Promise.all([
          player && readyPlayer(),
          ...(await assembled).filter(Boolean).map(unit => {
            if (stopped) return;
            let doneJoin;
            const waitJoin = prevJoin;
            prevJoin = new Promise(resolve => { doneJoin = resolve; });
            return warm(unit, waitJoin, doneJoin);
          }),
        ]);
      } catch (error) {
        closeEnemySession();
        throw error;
      }
    },
    next(onProgress) {
      const total = kinds.size + pending.size;
      const progress = () => onProgress?.({ done: kinds.size, total });
      progress();
      return Promise.all(Array.from({ length: models.lanes }, () => preload(progress))).finally(models.dispose).then(() => stopped || submit({ id: 'wrecks' }, 'wrecksDraw', mainWarm, crowd.together())).then(() => stopped || cards.settled());
    },
    prioritize(entries) {
      const first = entries.filter(entry => pending.has(entry.spec.id));
      const rest = [...pending.values()];
      pending.clear();
      for (const entry of [...first, ...rest]) pending.set(entry.spec.id, entry);
    },
    availability(spec) {
      const kind = kinds.get(spec.id);
      return !kind ? 'model' : kind.free.length ? undefined : 'pool';
    },
    dispose() {
      stopped = true;
      closeEnemySession();
      models.dispose();
      wreckFades.clear();
      releaseWrecks(object => {
        for (const copy of owner.values()) if (object === copy.made.root || object === copy.made.turretGrp) return true;
        return false;
      });
      kinds.clear();
      pending.clear();
      try { recycle.clear(); } finally { stock.close(); }
    },
    get longestStep() { return longestStep; },
    get bytes() { return bytes; },
    get ready() { return kinds.size; },
    /** 거리 단계는 카메라에서 본 크기로 고른다. `scale` 은 1m 앞의 1m 가 그림에서 차지하는 화소다. 묶어 그리는 적도 여기서 정한 단계를 따르고, 쉬는 잔해는 카메라가 경계에 닿을 만큼 움직일 때까지 다시 재지 않는다. 화면 밖에서 쉬는 잔해는 가장 자세한 단계로 가기를 화면에 가까워질 때까지 미룬다. */
    roll(scale) {
      recycle.prepareOne();
      rollCopies(owner, crowd, scale);
      player?.see(camera, scale, field.clock);
    },
    /** 그릴 목록과 그림자가 묶음을 쓰게 한다. 되돌리는 함수를 준다. */
    drawWith(drawn, shadows) {
      drawn.placed = afterDraw => { near?.place(); crowd.arrange(camera, shadows, field.clock, afterDraw); cards.arrange(camera); };
      const close = shadows.ahead((sight, redrawn, patch) => crowd.shade(sight, redrawn, shadows, patch));
      return () => { drawn.placed = undefined; close(); };
    },
    crowd, cards, player, grouping: unitDraw, accompany: cards.accompany,
    collect: recycle.collect,
    inventory: recycle.inventory,
    owner,
  };
}
