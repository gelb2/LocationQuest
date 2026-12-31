// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene } from 'three';
import { makeDetailRange } from './world-real/detail-range.js';
import { signPool } from './world-real/letters.js';
import { cameraOcclusion } from './world-real/occlusion.js';
import { cutOut, packGroupSteps, packSteps } from './world-real/part-spans.js';
import { makePropBatch } from './world-real/prop-batch.js';
import { shellGeometry } from './world-real/shell-geometry.js';
import { drain } from './world-real/steps.js';
import { beginPart, dropPart, failPart, joinPart, leaveParts, settleTile } from './world-real/tile-parts.js';
import { tilePieces } from './world-real/tile-pieces.js';
import { tileResources } from './world-real/tile-resources.js';
import { touch } from './world-real/picture-size.js';
import { weaveQueue } from './world-real/tile-weave.js';
import { planFlightEntry, prunePieceQueues, retireTilePiece, retiredGroups, tileSlots } from './world-real/tile-world.js';
import { farTasks, revealSurface, stageSurface } from './world-real/tile-stream.js';

const { release, retire } = tileResources({ useMaterials() {}, useTextures() {} }, { pictures: {}, twigs: {}, barks: [], leaves: [] });
const makeTile = () => {
  const tile = { state: 'building', group: new Group(), tasks: [], resumed: [], loose: new Map(), controller: new AbortController(), slot: {}, planned: true, planUploaded: true };
  tile.slot.tile = tile;
  return tile;
};
/** 간판 하나를 빌려 메시에 붙이는 단계. 빌리기 전, 빌린 뒤, 메시에 붙인 뒤에 쉰다. */
function* signPart(group, signs, shapes) {
  yield;
  const loan = signs.take('Shop signs');
  let mesh;
  try {
    yield;
    mesh = new Mesh(new BoxGeometry(), loan.material);
    const { geometry } = mesh;
    shapes.add(geometry);
    geometry.addEventListener('dispose', () => shapes.delete(geometry));
    mesh.userData.release = loan.release;
    group.add(mesh);
  } finally { if (!mesh) loan.release(); }
  yield;
}

test('어느 걸음에서 떠나도 붙지 못한 묶음의 간판과 도형을 한 번씩 돌려준다', () => {
  const made = [], shapes = new Set(), signs = signPool(material => made.push(material));
  for (let round = 0; round < 50; round++) {
    // 넷째 걸음은 다 만들고 붙을 차례를 기다리는 묶음, 다섯째는 붙은 묶음이다.
    for (let most = 0; most <= 5; most++) {
      const tile = makeTile(), group = new Group(), steps = beginPart(tile, group, signPart(group, signs, shapes));
      for (let i = 0; i < Math.min(most, 4); i++) steps.next();
      if (most === 5) { tile.group.add(group); joinPart(tile, group); }
      tile.state = 'gone';
      const groups = [tile.group, ...leaveParts(tile)];
      if (round % 2) { retire.start(round + ' ' + most, groups); while (retire.busy) retire.advance(); } else release(groups);
      assert.equal(signs.lent, 0, most + '번째 걸음');
      assert.equal(shapes.size, 0, most + '번째 걸음');
      assert.equal(tile.loose.size, 0);
      // 기다리던 일이 뒤늦게 끝나 다시 버려도 한 번만 돌려준다.
      dropPart({ tile, group, steps }, release);
      assert.equal(signs.lent, 0);
    }
  }
  assert.equal(made.length, 1);
});

test('단계가 오류를 내면 만들던 것을 돌려주고, 남은 기본 단계가 없으면 조각을 마친다', () => {
  const shapes = new Set(), signs = signPool(), tile = makeTile(), group = new Group();
  const steps = beginPart(tile, group, (function* () { yield* signPart(group, signs, shapes); throw new Error('다리'); })());
  for (let i = 0; i < 3; i++) steps.next();
  assert.deepEqual([signs.lent, shapes.size], [1, 1]);
  assert.throws(() => steps.next(), /다리/);
  tile.tasks.push({ klass: 1 }, { klass: 2 });
  failPart({ tile, group, steps, klass: 1, label: 'far 6' }, release);
  assert.deepEqual([signs.lent, shapes.size, group.children.length, tile.loose.size], [0, 0, 0, 0]);
  assert.equal(settleTile(tile), false);
  assert.equal(tile.state, 'building');
  tile.tasks.shift();
  tile.parked = 1;
  assert.equal(settleTile(tile), false);
  tile.parked = 0;
  assert.equal(settleTile(tile), true);
  assert.equal(tile.state, 'built');
  assert.equal(tile.tasks.length, 1);
  assert.equal(tile.broken, undefined);
});

test('다리 단계가 오류를 내도 나머지 길과 건물이 보인다', () => {
  const tile = makeTile(), labels = farTasks(Array(10).fill(() => {}), true).map(({ label }) => label);
  tile.streamSurface = true;
  stageSurface(tile, new Group(), 'prepare');
  for (const label of labels) {
    const group = new Group(), steps = beginPart(tile, group, (function* () {})());
    group.add(new Mesh(undefined, new MeshStandardMaterial()));
    if (label === 'far 6') failPart({ tile, group, steps, klass: 1, label }, release);
    else tile.group.add(group);
    stageSurface(tile, group, label);
  }
  assert.equal(revealSurface(tile), true);
  assert.equal(tile.group.visible, true);
});

test('조각의 자료를 읽지 못하면 남은 단계를 빼고 마친다', () => {
  const tile = makeTile(), group = new Group(), steps = beginPart(tile, group, (function* () { throw new Error('자료'); })());
  assert.throws(() => steps.next(), /자료/);
  tile.tasks.push({ klass: 1 });
  tile.pieces = [{}];
  failPart({ tile, group, steps, klass: 0, label: 'prepare' }, release);
  assert.equal(settleTile(tile), true);
  assert.deepEqual([tile.broken, tile.pieces, tile.state], [true, undefined, 'built']);
});

test('지도는 만드는 묶음을 모두 적어 두고, 떠날 때와 오류가 났을 때 돌려준다', async () => {
  const source = await readFile(new URL('./world-real/tile-world.js', import.meta.url), 'utf8');
  const between = (from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));
  assert.match(between('  function nextTask()', '\n  }\n'), /beginPart\(tile, group,/);
  assert.match(between('  function close(tile', '\n  }\n'), /leaveParts\(tile\)/);
  assert.match(between('  function join(tile', '\n  }\n'), /joinPart\(tile, group\)/);
  const grow = between('  function grow(', '\n  }\n');
  assert.match(grow, /catch \(error\) \{[^]*failPart\(current, release\);[^]*settleTile\(current\.tile\)[^]*continue;/);
  assert.match(grow, /state === 'gone'\) \{ building = undefined; dropPart\(current, release\); continue; \}/);
});

test('240m 칸이 물러날 때 prop-batch, detail-range, coverSplit이 조각별 핸들을 멱등하게 비우고 재방문 시 중복이 없다', () => {
  // 1. prop-batch: piece key 단위로만 제거하고 veil 상태는 유지한다.
  const rule = { impostor: { m: 40 }, end: { m: 120 } };
  const coloredBox = () => {
    const g = new BoxGeometry(1, 1, 1);
    g.setAttribute('color', new Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    return g;
  };
  const batch = makePropBatch({
    rules: () => ({ box: rule }),
    models: { box: coloredBox },
    casters: new Set(),
    tints: [new Color('#ffffff')],
    name: 'Test props',
    capacity: { box: 8 },
  });
  const tileOwner = { id: '0_0', offset: [0, 0] };
  const pieceA = { id: 'A' }, pieceB = { id: 'B' };
  const listsA = { box: new Float32Array([10, 0, 10, 0, 1, 1, 0]) };
  const listsB = { box: new Float32Array([300, 0, 300, 0, 1, 1, 0]) };
  batch.addPiece(tileOwner, [0, 0], listsA, pieceA);
  batch.addPiece(tileOwner, [0, 0], listsB, pieceB);
  const camera = new PerspectiveCamera(60, 1, 0.1, 1000);
  camera.position.set(10, 5, 20);
  camera.lookAt(10, 0, 10);
  camera.updateMatrixWorld();
  batch.update(camera, camera.position, false);
  assert.equal(batch.counts().box, 1);

  batch.remove(tileOwner, pieceA);
  batch.remove(tileOwner, pieceA); // idempotent
  batch.update(camera, camera.position, false);
  assert.equal(batch.counts().box, 0);

  // B는 남아 있다.
  camera.position.set(300, 5, 310);
  camera.lookAt(300, 0, 300);
  camera.updateMatrixWorld();
  batch.update(camera, camera.position, false);
  assert.equal(batch.counts().box, 1);

  // A를 다시 방문해도 중복되지 않는다.
  batch.addPiece(tileOwner, [0, 0], listsA, pieceA);
  camera.position.set(10, 5, 20);
  camera.lookAt(10, 0, 10);
  camera.updateMatrixWorld();
  batch.update(camera, camera.position, false);
  assert.equal(batch.counts().box, 1);
  batch.dispose();

  // 2. detail-range + coverSplit: 그룹 단위로 crowds, squares, boards, coverSplit entries를 비운다.
  const worldGroup = new Group(), scene = new Scene();
  scene.add(worldGroup);
  const details = makeDetailRange(worldGroup, { packed: true });
  const groundMat = new MeshStandardMaterial({ name: 'Ground' });
  const cover = cameraOcclusion(groundMat);
  const split = cover.split(scene);

  const pieceGroup = new Group();
  const trimMat = new MeshStandardMaterial({ name: 'Building trims' });
  const trimGeo = new BoxGeometry(2, 2, 2).toNonIndexed();
  trimGeo.userData.owners = [['b1', 0, trimGeo.attributes.position.count]];
  const trimMesh = new Mesh(trimGeo, trimMat);
  trimMesh.name = 'Building trims';
  const lampGeo = new BoxGeometry(1, 1, 1);
  const lampMat = new MeshStandardMaterial({ name: 'Street lamps' });
  const lampMesh = new InstancedMesh(lampGeo, lampMat, 2);
  lampMesh.name = 'Street lamps';
  lampMesh.setMatrixAt(0, new Matrix4().makeTranslation(5, 0, 5));
  lampMesh.setMatrixAt(1, new Matrix4().makeTranslation(8, 0, 8));
  pieceGroup.add(trimMesh, lampMesh);
  worldGroup.add(pieceGroup);

  const addSteps = details.addSteps(pieceGroup);
  while (!addSteps.next().done) {}
  cover.add(pieceGroup, false, tileOwner);
  assert.equal(split.counts().entries, 1);

  details.remove(pieceGroup);
  cover.releaseGroup(pieceGroup);
  pieceGroup.removeFromParent();
  assert.equal(split.counts().entries, 0);

  // 재방문 시 중복 등록 없이 정상 추가/제거된다.
  const revisitGroup = new Group();
  const revisitTrim = new Mesh(trimGeo.clone(), trimMat);
  revisitTrim.name = 'Building trims';
  const revisitLamp = new InstancedMesh(lampGeo.clone(), lampMat, 1);
  revisitLamp.name = 'Street lamps';
  revisitLamp.setMatrixAt(0, new Matrix4().makeTranslation(5, 0, 5));
  revisitGroup.add(revisitTrim, revisitLamp);
  worldGroup.add(revisitGroup);
  const revisitSteps = details.addSteps(revisitGroup);
  while (!revisitSteps.next().done) {}
  cover.add(revisitGroup, false, tileOwner);
  assert.equal(split.counts().entries, 1);
  details.remove(revisitGroup);
  cover.releaseGroup(revisitGroup);
  assert.equal(split.counts().entries, 0);
  details.leave();
  cover.dispose();
  groundMat.dispose();
  trimMat.dispose();
  lampMat.dispose();
  trimGeo.dispose();
  lampGeo.dispose();
});

test('240m 조각 회수 뒤 재방문 시 generation 무효화 및 kerbOwner·콜백 중복이 없다', () => {
  const prevDoc = globalThis.document;
  globalThis.document = {
    createElement() {
      const grad = { addColorStop() {} };
      return {
        width: 0, height: 0,
        getContext: () => ({ createRadialGradient: () => grad, fillRect() {}, fillStyle: '' }),
      };
    },
  };
  try {
    const data = {
      structures: { buildings: [], bridges: [], tunnels: [] },
      mobility: { roads: [] },
      roads: [],
      rail: [],
      street: { roadSurfaces: [], lamps: [], signals: [], fences: [], crosswalks: [], humps: [], parkingLots: [] },
    };
    const tile = {
      state: 'built',
      data,
      terrainAt: () => 0,
      roadAt: () => null,
      buildingAt: () => null,
      light: [],
    };
    const mats = {
      laneWhite: new MeshStandardMaterial(),
      laneYellow: new MeshStandardMaterial(),
      fixtures: Object.assign(new MeshStandardMaterial(), { userData: { light() {} } }),
      curb: new MeshStandardMaterial(),
      curbTop: new MeshStandardMaterial(),
      lampPole: new MeshStandardMaterial(),
      lampGlow: new MeshStandardMaterial(),
      guardrail: new MeshStandardMaterial(),
    };
    const stops = [];
    const owner = { own: x => x, letGo() {}, ownMesh() {} };
    let roofCalls = 0, propCalls = 0, shopCalls = 0, lightCalls = 0;
    const pieces = tilePieces(tile, {
      half: 120,
      size: 120,
      mats,
      signs: signPool(),
      stops,
      replaced: new Set(),
      faced: new Set(),
      taken: () => false,
      noParking: () => false,
      owner,
      profile: () => ({ glow: 1 }),
      putRoofs: () => { roofCalls++; },
      putProps: () => { propCalls++; },
      addShop: () => { shopCalls++; },
      addLight: () => { lightCalls++; },
    });
    assert.equal(pieces.length, 4);
    const p0 = pieces[0];
    const group0 = new Group();
    const tasks1 = p0.run();
    for (const t of tasks1) {
      const res = t.run(group0);
      if (res && typeof res.next === 'function') while (!res.next().done) {}
    }
    assert.equal(p0.hasKerbs, true);
    assert.equal(lightCalls, 1);
    assert.equal(roofCalls, 1);
    assert.equal(propCalls, 1);
    assert.equal(shopCalls, 1);

    // 회수 중 in-flight 작업이 늦게 끝나도 generation이 올라갔으면 반영되지 않는다.
    const midTasks = p0.run();
    const firstStep = midTasks[3].run(new Group());
    p0.generation++;
    p0.releaseKerbs();
    p0.queued = false;
    assert.equal(p0.hasKerbs, false);
    while (!firstStep.next().done) {}
    assert.equal(lightCalls, 1, '회수 뒤 완료된 구세대 task는 addLight를 호출하지 않는다');

    // 재방문 시 다시 kerbs와 light를 정상 생성하며 중복되지 않는다.
    const revisitTasks = p0.run();
    const revisitGroup = new Group();
    for (const t of revisitTasks) {
      const res = t.run(revisitGroup);
      if (res && typeof res.next === 'function') while (!res.next().done) {}
    }
    assert.equal(p0.hasKerbs, true);
    assert.equal(lightCalls, 2);
    assert.equal(pieces[1].hasKerbs, false);

    for (const m of Object.values(mats)) m.dispose();
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});

test('weaveQueue.drop이 회수된 240m 묶음을 waiting에서 빼고 compileAsync와 hidden을 안전하게 정리한다', async () => {
  const held = [], freed = [], compiled = [];
  let now = 0, resolveInFlight;
  const shown = {
    hold(group, why) { held.push([group, why]); },
    free(group, why) { freed.push([group, why]); },
  };
  const weave = batch => new Promise(resolve => {
    batch.traverse(object => compiled.push(object.name));
    if (!resolveInFlight) resolveInFlight = resolve;
    else resolve();
  });
  const weaving = weaveQueue(weave, shown, () => now);
  const tile = { state: 'built' };
  const matA = new MeshStandardMaterial(), matB = new MeshStandardMaterial();
  const geo = new BoxGeometry();
  const groupA = new Group(), groupB = new Group();
  const meshA1 = new Mesh(geo, matA); meshA1.name = 'A1';
  const meshA2 = new Mesh(geo, matA); meshA2.name = 'A2';
  const meshB1 = new Mesh(geo, matB); meshB1.name = 'B1';
  groupA.add(meshA1, meshA2);
  groupB.add(meshB1);

  weaving.hold(tile, groupA);
  weaving.hold(tile, groupB);
  assert.equal(weaving.hidden, 2);

  // groupA 첫 객체만 시작하고 기한 초과로 멈춘 뒤 groupA를 회수한다.
  let calls = 0;
  const originalNow = () => (calls++ < 2 ? 0 : 100);
  const weavingTimed = weaveQueue(weave, shown, originalNow);
  const matC = new MeshStandardMaterial(), matC2 = new MeshStandardMaterial(), matD = new MeshStandardMaterial();
  const groupC = new Group(), groupD = new Group();
  const meshC1 = new Mesh(geo, matC); meshC1.name = 'C1';
  const meshC2 = new Mesh(geo, matC2); meshC2.name = 'C2';
  const meshD1 = new Mesh(geo, matD); meshD1.name = 'D1';
  groupC.add(meshC1, meshC2);
  groupD.add(meshD1);

  weavingTimed.hold(tile, groupC);
  weavingTimed.hold(tile, groupD);
  assert.equal(weavingTimed.hidden, 2);
  weavingTimed.advance(10);
  assert.deepEqual(compiled, ['C1']);

  weavingTimed.drop(new Set([groupC]));
  assert.equal(weavingTimed.hidden, 1);
  assert.ok(freed.some(([g, why]) => g === groupC && why === 'weaving'));

  // 진행 중이던 promise가 끝나도 hidden이 이중 차감되지 않고 groupD만 엮는다.
  resolveInFlight();
  await Promise.resolve();
  assert.equal(weavingTimed.hidden, 1);
  calls = -10;
  weavingTimed.advance(10);
  await Promise.resolve();
  assert.equal(weavingTimed.hidden, 0);
  assert.equal(compiled.includes('C2'), false);
  assert.equal(compiled.includes('D1'), true);

  weaving.release();
  matA.dispose(); matB.dispose(); matC.dispose(); matC2.dispose(); matD.dispose(); geo.dispose();
});

test('parked Promise 단계가 있는 240m 칸을 점진 회수해도 이중 release나 group.children 손상이 없다', async () => {
  const tile = makeTile();
  tile.id = 'parked-piece-tile';
  tile.offset = [0, 0];
  tile.light = [];
  tile.shops = [];
  tile.owned = new Map();
  const piece = {
    box: [0, 0, 240, 240], queued: true, generation: 1, groups: [], tasks: [], lights: [], shops: [],
    releaseKerbs() {},
  };
  const group = new Group();
  const geo = new BoxGeometry(), mat = new MeshStandardMaterial();
  const childMesh = new Mesh(geo, mat);
  group.add(childMesh);
  piece.groups.push(group);

  let releaseCalls = 0, settledResolve, retiredPayload;
  const parkedPromise = new Promise(resolve => { settledResolve = resolve; });
  const steps = (function* () { yield parkedPromise; })();
  const part = { tile, group, klass: 2, label: 'piece 0', piece, gen: 1, steps: beginPart(tile, group, steps) };
  const yielded = part.steps.next();
  assert.equal(yielded.value, parkedPromise);
  tile.parked = 1;

  const ctx = {
    arriving: [], warming: [],
    props: { remove() {} }, roofs: { remove() {} }, cover: null,
    retire: { busy: false, start(_id, groups) { retiredPayload = groups; } },
    release: () => { releaseCalls++; },
    clearBuilding() {},
    dropWeave() {},
    recastGroup() {},
    eyeMeshes: () => null,
  };

  retireTilePiece(tile, piece, ctx, true);
  assert.equal(piece.queued, false);
  assert.equal(retiredGroups.has(group), true);
  assert.deepEqual(retiredPayload, [group]);
  assert.equal(group.children.length, 1, '점진 회수 대기 중에는 group.children이 비워지지 않는다');

  // parked Promise가 늦게 끝나고 prunePieceQueues가 돌아도 이중 release / clear가 일어나지 않는다.
  settledResolve();
  await parkedPromise;
  tile.parked--;
  if (!(part.piece && retiredGroups.has(part.group))) tile.resumed.push(part);
  // 방어 경로 검증: stale entry가 resumed에 있더라도 prunePieceQueues가 dropPart를 건너뛴다.
  tile.resumed.push(part);
  prunePieceQueues(tile, () => { releaseCalls++; });
  assert.equal(releaseCalls, 0);
  assert.equal(group.children.length, 1, 'prunePieceQueues가 점진 회수 중인 group을 비우지 않는다');

  geo.dispose(); mat.dispose();
});

test('packSteps는 65535 이하 정점 메시를 Uint16 색인으로 줄이고, 중복 정점 인덱싱 메시를 piece 단위로 합친다', () => {
  const mat = new MeshStandardMaterial();
  const makeUnsharedBox = (id, x, lift = 0) => {
    const raw = new BoxGeometry(4, 6, 4).toNonIndexed();
    raw.deleteAttribute('uv');
    const count = raw.attributes.position.count;
    raw.setIndex(Array.from({ length: count }, (_, i) => i));
    raw.setAttribute('finish', new Float32BufferAttribute(new Float32Array(count * 3).fill(0.5), 3));
    const mesh = new Mesh(raw, mat);
    mesh.position.y = lift;
    mesh.name = 'Parts model ' + id;
    mesh.userData.house = id;
    return mesh;
  };
  const a = makeUnsharedBox('a', 0, 2);
  const b = makeUnsharedBox('b', 10, 5);
  const triKey = (pos, idx) => {
    const list = [];
    for (let i = 0; i < idx.length; i += 3) {
      list.push([0, 1, 2].map(k => [0, 1, 2].map(c => (pos[idx[i + k] * 3 + c]).toFixed(3)).join(',')).join(' '));
    }
    return list.sort();
  };
  const expectedA = triKey(a.geometry.attributes.position.array.map((v, i) => i % 3 === 1 ? v + 2 : v), a.geometry.index.array);
  const packed = drain(packSteps([a, b]));
  const { position } = packed.geometry.attributes, index = packed.geometry.index.array;
  const { owners } = packed.geometry.userData;
  assert.ok(index instanceof Uint16Array, '65535 이하 정점은 Uint16Array 색인을 쓴다');
  assert.equal(position.count, 48, '두 상자(각 36->24 고유 꼭짓점)가 72 -> 48로 줄어든다');
  assert.equal(owners.length, 2);
  assert.equal(owners[0][2], 24);
  assert.equal(owners[1][1], 24);
  assert.equal(owners[1][2], 24);
  const cutA = cutOut(packed, 0, owners[0][1], owners[0][2]);
  assert.deepEqual(triKey(cutA.geometry.attributes.position.array, cutA.geometry.index.array), expectedA);
  packed.geometry.dispose();

  // 65535 정점을 넘기면 Uint32Array를 유지한다.
  const largeGeo = new BufferGeometry();
  const largePos = new Float32Array(66000 * 3);
  for (let i = 0; i < 66000; i++) largePos[i * 3] = i;
  largeGeo.setAttribute('position', new Float32BufferAttribute(largePos, 3));
  largeGeo.setAttribute('normal', new Float32BufferAttribute(new Float32Array(66000 * 3), 3));
  largeGeo.setIndex([0, 1, 2, 3, 4, 5]);
  const largePacked = drain(packSteps([new Mesh(largeGeo, mat)]));
  assert.ok(largePacked.geometry.index.array instanceof Uint32Array);
  largePacked.geometry.dispose();
  mat.dispose();
});

test('packGroupSteps와 shellGeometry는 rim과 oldTown uv를 Float16으로 압축하고 wall/lanes uv는 Float32를 유지한다', () => {
  const mat = new MeshStandardMaterial();
  const facadeMesh = new Mesh(new BoxGeometry(4, 6, 4).toNonIndexed(), mat);
  facadeMesh.name = 'facade 0';
  facadeMesh.material = { key: 'facade 0', uuid: 'f0', isMaterial: true, transparent: false };
  const vCount = facadeMesh.geometry.attributes.position.count;
  facadeMesh.geometry.setAttribute('rim', new Float32BufferAttribute(new Float32Array(vCount * 3).fill(2.5), 3));
  const fGroup = new Group();
  fGroup.add(facadeMesh);
  drain(packGroupSteps(fGroup, () => 'facade 0'));
  const packedFacade = fGroup.children[0].geometry;
  assert.equal(packedFacade.attributes.rim.isFloat16BufferAttribute, true);
  assert.ok(packedFacade.attributes.rim.array instanceof Uint16Array);
  assert.equal(Boolean(packedFacade.attributes.uv.isFloat16BufferAttribute), false, 'facade uv는 Float32 유지');
  assert.ok(packedFacade.index.array instanceof Uint16Array);

  const shell = shellGeometry({
    position: packedFacade.attributes.position.array,
    uv: new Float32Array(packedFacade.attributes.uv.count * 2),
    rim: packedFacade.attributes.rim.array,
    index: packedFacade.index.array,
  }, [0, 0, 0, 4, 6, 4]);
  assert.equal(shell.attributes.rim.isFloat16BufferAttribute, true);
  assert.equal(Boolean(shell.attributes.uv.isFloat16BufferAttribute), false);
  shell.dispose();
  packedFacade.dispose();

  for (const name of ['Tiled roofs', 'Far tiled roofs', 'Fortress wall']) {
    const g = new Group();
    const m = new Mesh(new BoxGeometry(4, 4, 4).toNonIndexed(), mat);
    m.name = name;
    g.add(m);
    drain(packGroupSteps(g));
    const pg = g.children[0].geometry;
    assert.equal(pg.attributes.uv.isFloat16BufferAttribute, true, `${name} uv는 Float16`);
    assert.ok(pg.attributes.uv.array instanceof Uint16Array);
    const townShell = shellGeometry({ position: pg.attributes.position.array, uv: pg.attributes.uv.array, index: pg.index.array }, [0, 0, 0, 4, 4, 4]);
    assert.equal(townShell.attributes.uv.isFloat16BufferAttribute, true, `${name} shellGeometry도 Float16 복원`);
    townShell.dispose();
    pg.dispose();
  }

  const wallGroup = new Group();
  const wallMesh = new Mesh(new BoxGeometry(4, 4, 4).toNonIndexed(), mat);
  wallMesh.name = 'Parts wall 1';
  wallGroup.add(wallMesh);
  drain(packGroupSteps(wallGroup));
  assert.equal(Boolean(wallGroup.children[0].geometry.attributes.uv.isFloat16BufferAttribute), false, 'Building part walls uv는 Float32 유지');
  wallGroup.children[0].geometry.dispose();
  mat.dispose();
});

test('tileSlots와 planFlightEntry는 터치에서 9슬롯과 최대 8타일 예약을 유지하고 초과 길 타일은 launchLoads로 넘긴다', () => {
  assert.equal(tileSlots, touch ? 9 : 16);
  const frame = {
    size: 960,
    half: 480,
    at: (x, z) => `${Math.floor(x / 960)}_${Math.floor(z / 960)}`,
    middle: id => { const [c, r] = id.split('_').map(Number); return [(c + 0.5) * 960, (r + 0.5) * 960]; },
    around: (_x, _z, reach) => reach > 300
      ? [{ id: '0_0' }, { id: '1_0' }, { id: '-1_0' }, { id: '0_1' }, { id: '0_-1' }]
      : [{ id: '0_0' }, { id: '1_0' }],
  };
  const tiles = Object.fromEntries(['0_0', '1_0', '-1_0', '0_1', '0_-1', '2_0', '3_0', '4_0', '5_0', '6_0', '7_0', '8_0'].map(id => [id, {}]));
  const index = { tiles };
  const plans = { snapped: [0, 0], routes: [{ paths: [[[10, 10], [2000, 10]]] }, { paths: [[[10, 10], [10, 1000]]] }] };
  const flightSeen = ['2_0', '3_0', '4_0', '5_0', '6_0', '7_0', '8_0'];

  const tLaunch = new Set(), tLoads = new Set(), tEntry = new Set();
  planFlightEntry({
    frame, index, needed: 600, flightSeen, destinations: ['0_0'],
    origin: { x: 10, z: 10 }, plans,
    slotLimit: 9, hasTile: () => false, launchTiles: tLaunch, launchLoads: tLoads, entryTiles: tEntry, isTouch: true,
  });
  assert.equal(tEntry.size, 8, '터치 첫 화면 빌드는 flightSeen + landingArea 최대 8타일 상한');
  assert.ok(tEntry.has('0_0') && !tEntry.has('-1_0') && !tEntry.has('0_1'));
  assert.ok(tLoads.has('-1_0') && tLoads.has('0_1') && tLoads.has('1_0'), '남은 needed 및 앞길 타일은 launchLoads로 선행 로드');

  const dLaunch = new Set(), dLoads = new Set(), dEntry = new Set();
  planFlightEntry({
    frame, index, needed: 600, flightSeen, destinations: ['0_0'],
    origin: { x: 10, z: 10 }, plans,
    slotLimit: 16, hasTile: () => false, launchTiles: dLaunch, launchLoads: dLoads, entryTiles: dEntry, isTouch: false,
  });
  assert.ok(dEntry.size >= 11, '데스크톱에서는 needed/앞길 타일을 함께 오픈한다');
});

test('Building part walls 색 속성은 normalized=true여야 하며, 2.5를 넘는 실제 서울 색조(>2.5..4.0)를 2.5로 자르지 않는다', () => {
  const mat = new MeshStandardMaterial();
  const makeWall = colorTriple => {
    const g = new BoxGeometry(2, 2, 2).toNonIndexed();
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    const slot = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      col[i * 3] = colorTriple[0]; col[i * 3 + 1] = colorTriple[1]; col[i * 3 + 2] = colorTriple[2];
      slot[i * 4] = 11; slot[i * 4 + 1] = 0.5; slot[i * 4 + 2] = 0.3; slot[i * 4 + 3] = 5;
    }
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    g.setAttribute('slot', new Float32BufferAttribute(slot, 4));
    const m = new Mesh(g, mat);
    m.name = 'Parts wall test';
    return m;
  };
  const group = new Group();
  group.add(makeWall([4.0, 1.5, 0.4]), makeWall([7.0, 0.15, 0.0]));
  drain(packGroupSteps(group));
  const packed = group.children[0].geometry;
  const colorAttr = packed.attributes.color;
  assert.equal(colorAttr.normalized, true, 'Uint8 color 속성은 WebGL에서 0..1로 정규화되어야 한다 (255배 과노출 방지)');
  // facadeMaterial 은 vColor.rgb = vColor.rgb * vColor.rgb * 7.0 로 디코드하므로 sqrt(raw / 7) 인코딩으로 0..7.0 범위를 표현한다.
  if (colorAttr.array instanceof Uint8Array) {
    const decode = u => (u / 255) ** 2 * 7;
    assert.ok(Math.abs(decode(colorAttr.array[0]) - 4.0) < 0.1, `4.0 손실: ${decode(colorAttr.array[0])}`);
    assert.ok(Math.abs(decode(colorAttr.array[1]) - 1.5) < 0.1, `1.5 손실: ${decode(colorAttr.array[1])}`);
    const tail = colorAttr.array.length - 4;
    assert.ok(Math.abs(decode(colorAttr.array[tail]) - 7.0) < 0.05, `7.0 손실: ${decode(colorAttr.array[tail])}`);
    assert.ok(Math.abs(decode(colorAttr.array[tail + 1]) - 0.15) < 0.03, `어두운 값 0.15 손실: ${decode(colorAttr.array[tail + 1])}`);
    assert.equal(packed.userData.wallColor, true);
  } else {
    assert.equal(colorAttr.isFloat16BufferAttribute, true);
  }
  packed.dispose();
  mat.dispose();
});
