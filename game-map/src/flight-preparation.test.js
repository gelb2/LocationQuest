// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Texture, Vector3, WebGLRenderTarget } from 'three';
import { sunLight } from './lighting.js';
import { sceneResources } from './webgl-resources.js';
import { tileResources } from './world-real/tile-resources.js';
import { makeTrees } from './world-real/vegetation.js';
import { twin } from './render/merge.js';
import { assembleFirst, modelDelivery, modelQueue, whileLoading, workerLanes } from './battle/loading.js';
import { checkedPreparation, landingTiles, preparationQueue, waitForUploads } from './world-real/flyover.js';
import { firstPicture } from './world-real/map/first-picture.js';
import { makeFilm } from './world-real/film.js';

test('터치에서는 첫 무리도 한 기종과 다음 한 벌만 준비하고 취소 뒤에는 시작하지 않는다', async () => {
  const entries = ['a', 'b', 'c'], steps = [], waiting = entries.map(() => Promise.withResolvers());
  let stopped = false;
  const ready = assembleFirst(entries, { lanes: 1 }, (entry, next) => {
    steps.push([entry, next]);
    return waiting[steps.length - 1].promise;
  }, () => stopped);
  assert.deepEqual(steps, [['a', ['b']]]);
  waiting[0].resolve('first');
  await Promise.resolve();
  assert.deepEqual(steps, [['a', ['b']], ['b', ['c']]]);
  stopped = true;
  waiting[1].resolve('second');
  assert.deepEqual(await ready, ['first', 'second']);
  assert.equal(steps.length, 2);
});

test('첫 무리의 순서와 데스크톱 동시 조립을 유지한다. 하나가 실패하면 터치에서 다음 기종을 조립하지 않는다', async () => {
  const start = [], entries = ['a', 'b', 'c'], first = Promise.withResolvers();
  const result = assembleFirst(entries, { lanes: 3 }, entry => {
    start.push(entry);
    return entry === 'a' ? first.promise : entry;
  }, () => false);
  assert.deepEqual(start, entries);
  first.resolve('a');
  assert.deepEqual(await result, entries);
  start.length = 0;
  await assert.rejects(assembleFirst(entries, { lanes: 1 }, entry => {
    start.push(entry);
    throw new Error('중단');
  }, () => false), /중단/);
  assert.deepEqual(start, ['a']);
  assert.deepEqual(await assembleFirst([], { lanes: 1 }, assert.fail, () => false), []);
});

test('prepareUnits는 터치에서도 작업자 1개에 최대 2기종까지 대기열을 채워 파이프라인을 유지한다', async t => {
  const battleFolder = new URL('./battle/', import.meta.url).href;
  const hooks = registerHooks({
    resolve(id, context, next) {
      if (context.parentURL?.startsWith(battleFolder) && id === '../../../game-mode/src/field/hook.js') {
        return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent('export const field = { seed: 1 };') };
      }
      if (context.parentURL?.startsWith(battleFolder) && id === '../../../game-mode/src/enemies/units/index.js') {
        return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent('export const fleet = {};') };
      }
      if (context.parentURL?.startsWith(battleFolder) && id === '../world-real/picture-size.js') {
        return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent('export const touch = true; export const sizes = { unit: [448, 128] };') };
      }
      if (context.parentURL?.startsWith(battleFolder) && id === './course-waves.js') {
        return {
          shortCircuit: true,
          url: 'data:text/javascript,' + encodeURIComponent('export const waveRoster = () => [[{ kind: "heavy", spec: { id: "a" } }, { kind: "heavy", spec: { id: "a" } }, { kind: "light", spec: { id: "b" } }, { kind: "air", spec: { id: "c" } }], [{ kind: "jet", spec: { id: "d" } }]];'),
        };
      }
      return next(id, context);
    },
  });
  const prevWorker = globalThis.Worker, prevDocument = globalThis.document;
  const sent = [], workers = [];
  globalThis.document = Object.assign(new EventTarget(), { hidden: false });
  globalThis.Worker = class {
    constructor() { workers.push(this); }
    postMessage(msg) {
      sent.push(msg.spec.id);
      queueMicrotask(() => this.onmessage?.({ data: { id: msg.spec.id, art: { color: { close() {} } }, tiers: [] } }));
    }
    terminate() { this.terminated = true; }
  };
  t.after(() => { globalThis.Worker = prevWorker; globalThis.document = prevDocument; hooks.deregister(); });
  const { prepareUnits } = await import('./battle/prepare-models.js?touch-prep=1');
  let arrived = 0;
  const models = prepareUnits({ wave: 1 }, { extensions: { has: () => false } }, () => { arrived++; });
  assert.equal(models.lanes, 1);
  // 첫 무리에 중복(a, a)이 있어도 서로 다른 2기종(a, b)까지 미리 예약한다.
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(sent, ['a', 'b']);
  assert.equal(arrived, 2);
  // ahead()는 대기 상한(2)을 넘기지 않는다.
  models.ahead([{ spec: { id: 'c' } }, { spec: { id: 'd' } }]);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(sent, ['a', 'b'], '이미 2기종이 대기 중이면 더 쌓지 않는다');
  (await models.model({ id: 'a' }))(m => m);
  models.ahead([{ spec: { id: 'c' } }, { spec: { id: 'd' } }]);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(sent, ['a', 'b', 'c'], '하나를 꺼내면 다음 1기종을 바로 채운다');
  models.dispose();
  assert.equal(workers[0].terminated, true);
});

test('도시 경계 밖은 기다리지 않고 건물이 없는 하천·공원을 첫 전투에 포함한다', () => {
  const index = { tiles: { street: {}, park: { buildings: 0 }, river: { water: true }, hill: {} } };
  const visible = ['street', 'park', 'outside'];
  const near = ['river', 'park', 'outside', 'river', 'hill'];
  assert.deepEqual(landingTiles(index, visible, near, 4), ['river', 'park', 'hill']);
  assert.deepEqual(landingTiles(index, visible, near, 3), ['river', 'park']);
  assert.deepEqual(landingTiles(index, visible, near, 2), ['park']);
  assert.deepEqual(landingTiles(index, near, near, 4), ['river', 'park', 'hill']);
});

function delivery() {
  const stop = new AbortController(), closed = [];
  const art = Object.fromEntries(['color', 'normal', 'surface'].map(name => [name, { close: () => closed.push(name) }]));
  const source = { art, tiers: [0, 1, 2] };
  return { source, closed, stop, take: modelDelivery(source, stop.signal) };
}

test('모형을 꺼낸 직후 취소하면 미인수 그림만 한 번씩 닫는다', async () => {
  const { stop, closed, take } = delivery();
  const ready = await Promise.resolve(take);
  stop.abort();
  stop.abort();
  assert.throws(() => ready(() => assert.fail('취소된 모형 인수')), { name: 'AbortError' });
  assert.deepEqual(closed, ['color', 'normal', 'surface']);
  const late = [];
  modelDelivery({ art: { color: { close: () => late.push('color') } } }, stop.signal);
  assert.deepEqual(late, ['color']);
});

test('모형 인수 도중 예외가 나면 실패를 전파하고 미인수 그림을 남기지 않는다', () => {
  const { stop, closed, take } = delivery();
  const failure = new Error('재질 인수 실패');
  assert.throws(() => take(() => { throw failure; }), error => error === failure);
  assert.throws(() => take(() => assert.fail('실패한 모형 재인수')), /이미 넘긴 모형/);
  stop.abort();
  assert.deepEqual(closed, ['color', 'normal', 'surface']);
});

test('재질이 넘겨받은 그림은 작업자를 종료해도 계속 쓴다', () => {
  const { source, stop, closed, take } = delivery();
  const claimed = take(model => model);
  assert.equal(claimed, source);
  assert.throws(() => take(() => assert.fail('같은 모형 재인수')), /이미 넘긴 모형/);
  stop.abort();
  assert.equal(claimed.art.color, source.art.color);
  assert.deepEqual(closed, []);
});

test('작업자 셋은 첫 작업자가 스크립트를 다 읽은 뒤에 나머지를 열어 한 번만 받는다', async () => {
  const opened = [], open = () => { opened.push(new EventTarget()); return opened.at(-1); };
  const lanes = workerLanes(3, open);
  await new Promise(setImmediate);
  assert.equal(opened.length, 1);
  assert.equal(lanes[0], opened[0], '첫 작업자는 기다리지 않고 일을 받는다');
  opened[0].dispatchEvent(new Event('message'));
  opened[0].dispatchEvent(new Event('message'));
  assert.deepEqual(await Promise.all(lanes), opened);
  assert.equal(opened.length, 3);
});

test('첫 작업자가 스크립트를 받지 못하면 기다리던 자리도 같은 까닭으로 실패한다', async () => {
  const first = new EventTarget(), lanes = workerLanes(3, () => first);
  first.dispatchEvent(Object.assign(new Event('error'), { message: '스크립트 없음' }));
  await assert.rejects(lanes[1], /스크립트 없음/);
  await assert.rejects(lanes[2], /스크립트 없음/);
  assert.equal(workerLanes(1, () => first).length, 1);
});

test('무거운 첫 기종을 기다리지 않고 끝난 작업자에게 다음 기종을 맡긴다', async () => {
  const work = [], stop = new AbortController();
  const next = modelQueue(['가', '나', '다'], stop.signal, (worker, id) => {
    const job = Promise.withResolvers();
    work.push({ worker, id, ...job });
    return job.promise;
  });
  const results = [0, 1, 2, 3, 4].map(next);
  assert.equal(work.length, 3);
  work[2].resolve('둘');
  assert.equal(await results[2], '둘');
  assert.equal(work[3].worker, '다');
  work[1].resolve('하나');
  assert.equal(await results[1], '하나');
  assert.deepEqual(work.map(job => [job.worker, job.id]), [['가', 0], ['나', 1], ['다', 2], ['다', 3], ['나', 4]]);
  work[4].resolve('넷');
  work[3].resolve('셋');
  work[0].resolve('영');
  assert.deepEqual(await Promise.all(results), ['영', '하나', '둘', '셋', '넷']);
  stop.abort();
  await assert.rejects(next(5), { name: 'AbortError' });
});

test('모형 실패를 호출한 쪽에 알리고 종료할 때 대기 중인 작업을 시작하지 않는다', async () => {
  const stop = new AbortController(), task = Promise.withResolvers();
  let starts = 0;
  const next = modelQueue(['가'], stop.signal, () => { starts++; return task.promise; });
  const active = next(1), waiting = next(2);
  stop.abort();
  await assert.rejects(waiting, { name: 'AbortError' });
  task.reject(new Error('모형 실패'));
  await assert.rejects(active, /모형 실패/);
  assert.equal(starts, 1);
});

test('재질을 복제한 뒤에도 원본 텍스처만 한 번 해제하고 재질 셋을 모두 돌려준다', () => {
  const resources = sceneResources(new Scene()), texture = new Texture();
  const original = new MeshStandardMaterial();
  original.userData.extraTextures = [texture];
  const copy = original.clone(), branch = twin(original);
  // three의 일반 사본에는 텍스처를 설명한 객체가 남는다. 전투에서 나눈 사본은 원본을 읽는다.
  assert.equal(copy.userData.extraTextures[0].isTexture, undefined);
  assert.equal(branch.userData.extraTextures[0], texture);
  const materials = [original, copy, branch];
  const calls = [texture, ...materials].map(object => {
    let count = 0;
    object.addEventListener('dispose', () => count++);
    return () => count;
  });
  resources.useMaterials(materials);
  resources.release();
  assert.deepEqual(calls.map(read => read()), [1, 1, 1, 1]);
});

test('한 조각을 닫아도 공용 건물과 나무 재질은 남고, 계절 그림과 마감 배열까지 종료 때 한 번만 해제한다', () => {
  const scene = new Scene(), resources = sceneResources(scene);
  const map = new Texture(), twigs = new Texture(), bark = new MeshStandardMaterial();
  const leaf = new MeshStandardMaterial({ map });
  const kit = { leaves: [leaf], barks: [bark], models: [{ wood: new BoxGeometry(), leaves: new BoxGeometry() }],
    pictures: { map }, twigs: { map: twigs }, target: { texture: new Texture() } };
  const library = { material: new MeshStandardMaterial(), glass: new MeshStandardMaterial(),
    colorArray: new Texture(), dataArray: new Texture(), grime: new Texture() };
  const { release, shareTwin } = tileResources(resources, kit, library);
  const disposed = new Map();
  const track = object => {
    disposed.set(object, 0);
    object.addEventListener('dispose', () => disposed.set(object, disposed.get(object) + 1));
    return object;
  };
  const facade = library.material.clone(), variant = facade.clone();
  shareTwin(library.material, facade);
  shareTwin(library.material, facade);
  shareTwin(facade, variant);
  const common = [leaf, bark, map, twigs, facade, variant, ...Object.values(library)].map(track);
  const rows = [{ x: 0, y: 0, z: 0, spread: 1, height: 2, turn: 0, variant: 0, tint: '#ffffff' }];
  function open(last) {
    const group = new Group();
    scene.add(group);
    const trees = makeTrees(group, undefined, rows, kit);
    const far = group.getObjectByName('Distant trees');
    const wall = new BoxGeometry(), image = new Texture();
    const local = new MeshStandardMaterial({ map: image });
    local.userData.extraTextures = [map, image];
    const another = new MeshStandardMaterial({ map: image });
    shareTwin(local, another);
    group.add(new Mesh(wall, library.material), new Mesh(wall, [local, another]), new Mesh(wall, facade));
    if (!last) group.add(new Mesh(wall, variant));
    const own = [far.geometry, far.material, far.customDepthMaterial, local, another, wall, image].map(track);
    return { group, trees, own };
  }
  const a = open(false), b = open(true);
  a.group.removeFromParent();
  a.trees.dispose();
  release(a.group);
  for (const item of a.own) assert.equal(disposed.get(item), 1);
  for (const item of [...common, ...b.own]) assert.equal(disposed.get(item), 0);
  leaf.map = twigs;
  b.trees.dispose();
  resources.release();
  for (const item of [...common, ...a.own, ...b.own]) assert.equal(disposed.get(item), 1);
});

test('비행이 그리지 않는 적 표시를 전투 준비에서 화면에 한 번 그린다', () => {
  let target = null;
  const over = [], renderer = {
    extensions: { has: () => true }, getDrawingBufferSize: size => size.set(1440, 900),
    getRenderTarget: () => target, setRenderTarget(next) { target = next; }, render() {},
  };
  const film = makeFilm(renderer, { sun: { shadow: { map: {} } } });
  film.resize(false);
  film.prepareBattle();
  film.over(() => over.push(target));
  target = film.picture;
  film.prepareBattle();
  film.prepareBattle();
  // 화면에 그릴 때와 버퍼에 그릴 때의 셰이더가 다르므로 화면에 그려야 한다.
  assert.deepEqual(over, [null]);
  assert.equal(target, film.picture);
});

test('비행 없이 바로 연 지도도 젖은 길의 반사 셰이더를 첫 로딩에서 준비한다', async () => {
  let target = null;
  const draws = [], renderer = {
    debug: {}, extensions: { has: () => true }, getDrawingBufferSize: size => size.set(1440, 900),
    getRenderTarget: () => target, setRenderTarget(next) { target = next; }, render: mesh => draws.push([target, mesh.material]),
  };
  const film = makeFilm(renderer, { sun: { shadow: { map: {} } } });
  film.resize(false);
  target = film.picture;
  const steps = [];
  let active = false;
  const check = step => { assert.ok(active); steps.push(step); };
  await firstPicture(renderer, {
    compile() { check('compile'); },
    beforePicture() { check('before'); },
    film: {
      picture: film.picture,
      render() { check('render'); },
      prepareMirror() { check('mirror'); film.prepareMirror(); },
    },
  }, new PerspectiveCamera(), null, work => {
    active = true;
    try { return work(); } finally { active = false; }
  });
  assert.deepEqual(steps, ['compile', 'before', 'render', 'mirror']);
  assert.equal(draws.length, 1);
  assert.match(draws[0][1].fragmentShader, /ground\.a > \.97/);
  assert.ok(draws[0][0] && draws[0][0] !== film.picture);
  assert.equal(target, film.picture);
});

test('착지와 돌아가기에서 탐색·전투 버퍼를 재사용하고 크기가 바뀔 때만 다시 준비한다', () => {
  let target = null, width = 1440, height = 900, fail = false;
  const draws = [];
  const renderer = {
    extensions: { has: () => true },
    getDrawingBufferSize(size) { return size.set(width, height); },
    getRenderTarget: () => target,
    setRenderTarget(next) { target = next; },
    render(mesh) {
      if (fail) throw new Error('그리기 실패');
      if (!mesh.isScene) draws.push([target, mesh.material.uniforms]);
    },
  };
  const film = makeFilm(renderer, { sun: { shadow: { map: {} } } }), profile = sunLight({ day: 225, minute: 1150 }), scene = new Scene(), eye = new PerspectiveCamera(), aim = new Vector3(0, 0, -10);
  film.light({ ...profile, air: { ...profile.air, wet: 1 } }, 0, 0);
  // 젖은 길을 보는 그림 한 장: 안개, 젖은 길의 반사, 빛 번짐, 화면 차례로 그린다.
  const shown = () => { draws.length = 0; film.render(scene, eye, 0, aim); return draws.splice(0); };
  film.resize(false);
  const [air, mirror] = shown().map(([buffer]) => buffer);
  assert.deepEqual([air.width, air.height], [720, 450]);
  target = film.picture;
  fail = true;
  assert.throws(() => film.prepareBattle(), /그리기 실패/);
  assert.equal(target, film.picture);
  fail = false;
  film.prepareBattle();
  assert.equal(target, film.picture);
  assert.equal(draws.length, 2);
  const [combatAir, combatMirror] = draws.splice(0).map(([buffer]) => buffer);
  const buffers = [air, mirror, combatAir, combatMirror];
  assert.equal(new Set(buffers).size, 4);
  const disposed = new Map();
  for (const buffer of buffers) buffer.addEventListener('dispose', () => {
    disposed.set(buffer, (disposed.get(buffer) ?? 0) + 1);
  });
  for (const battle of [true, false, true, false]) {
    film.resize(battle);
    film.prepareBattle();
    assert.equal(draws.length, 0);
    const [a, m, , screen] = shown();
    assert.equal(a[0], battle ? combatAir : air);
    assert.equal(m[0], battle ? combatMirror : mirror);
    assert.equal(screen[1].air.value, a[0].texture);
    assert.equal(screen[1].mirror.value, m[0].texture);
    assert.deepEqual(a[1].texel.value.toArray(), [1 / a[0].width, 1 / a[0].height]);
    assert.deepEqual([film.picture.width, film.picture.height], [width, height]);
  }
  assert.equal(disposed.size, 0);
  width = 1281; height = 801;
  film.resize(false);
  film.prepareBattle();
  assert.deepEqual(draws.map(([b]) => [b.width, b.height]), [[321, 201], [321, 201]]);
  assert.deepEqual([air.width, air.height], [641, 401]);
  assert.deepEqual(buffers.map(b => disposed.get(b)), [1, 1, 1, 1]);
  film.dispose();
  assert.deepEqual(buffers.map(b => disposed.get(b)), [2, 2, 2, 2]);
});

test('첫 그림의 임시 버퍼만 분리하고 다른 연결은 지킨다', () => {
  let target = null;
  const sets = [];
  const renderer = {
    extensions: { has: () => true },
    getDrawingBufferSize: size => size.set(1440, 900),
    getRenderTarget: () => target,
    setRenderTarget(next) { target = next; sets.push(next); },
    render() {},
  };
  const film = makeFilm(renderer, { sun: { shadow: { map: {} } } });
  const scene = new Scene(), eye = new PerspectiveCamera(), aim = new Vector3(0, 0, -10);
  film.resize(false);

  // 연결된 대상 해제: 임시 버퍼에 그린 직후 해제하면 렌더러에서 분리한다.
  const bound = film.warmTarget();
  assert.ok(bound instanceof WebGLRenderTarget);
  film.render(scene, eye, 0, aim, bound);
  assert.equal(renderer.getRenderTarget(), bound);
  bound.dispose();
  assert.equal(renderer.getRenderTarget(), null);
  assert.equal(sets.at(-1), null);

  // 예외 취소 후 해제: 준비 도중 예외가 나도 finally 해제에서 묶인 버퍼를 분리한다.
  const aborted = film.warmTarget();
  assert.throws(() => {
    try {
      film.render(scene, eye, 0, aim, aborted);
      throw Object.assign(new Error('준비 취소'), { name: 'AbortError' });
    } finally {
      aborted.dispose();
    }
  }, { name: 'AbortError' });
  assert.equal(renderer.getRenderTarget(), null);

  // 다른 대상 유지: GPU에 붙이기 전이나 다른 버퍼로 바뀐 뒤에 해제하면 현재 대상을 건드리지 않는다.
  const other = new WebGLRenderTarget(1, 1);
  const untouched = film.warmTarget();
  renderer.setRenderTarget(other);
  const beforeUntouched = sets.length;
  untouched.dispose();
  assert.equal(renderer.getRenderTarget(), other);
  assert.equal(sets.length, beforeUntouched);

  const switched = film.warmTarget();
  film.render(scene, eye, 0, aim, switched);
  renderer.setRenderTarget(other);
  const beforeSwitched = sets.length;
  switched.dispose();
  assert.equal(renderer.getRenderTarget(), other);
  assert.equal(sets.length, beforeSwitched);

  // 다른 타깃 자체를 해제해도 임시 버퍼 처리가 개입하지 않는다.
  const beforeOther = sets.length;
  other.dispose();
  assert.equal(renderer.getRenderTarget(), other);
  assert.equal(sets.length, beforeOther);

  renderer.setRenderTarget(null);
  film.dispose();
});

test('모드를 열 번 바꿔도 환경광을 그린 뒤 반납한 버퍼를 되살리지 않는다', () => {
  let target = null;
  const disposed = new Set(), rebound = [];
  const renderer = {
    extensions: { has: () => true },
    getDrawingBufferSize: size => size.set(1440, 900),
    getRenderTarget: () => target,
    setRenderTarget(next) {
      if (next && disposed.has(next)) rebound.push(next);
      target = next;
    },
    render() {},
  };
  const film = makeFilm(renderer, { sun: { shadow: { map: {} } } });
  const envPicture = new WebGLRenderTarget(256, 128, { depthBuffer: false });
  const scene = new Scene(), eye = new PerspectiveCamera(), aim = new Vector3(0, 0, -10);

  for (let round = 0; round < 10; round++) {
    film.resize(round % 2 === 1);
    const output = film.warmTarget();
    output.addEventListener('dispose', () => disposed.add(output));
    try {
      film.render(scene, eye, round, aim, output);
    } finally {
      output.dispose();
    }
    // environment-light.js가 getRenderTarget()으로 이전 대상을 보관했다 복원하는 흐름을 재현한다.
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(envPicture);
    renderer.setRenderTarget(before);
  }

  assert.equal(disposed.size, 10);
  assert.equal(rebound.length, 0);
  assert.equal(renderer.getRenderTarget(), null);
  envPicture.dispose();
  film.dispose();
});

test('같은 프레임의 여러 준비 요청은 4ms를 나눠 쓰고 밀린 일은 순서대로 이어 간다', async () => {
  const frames = [], steps = [];
  let time = 100;
  const turn = preparationQueue(4, callback => frames.push(callback), () => time);
  const work = (label, cost) => turn(() => { steps.push(label); time += cost; return label; });
  const results = [work('조각', 1), work('재질', 3), work('차체', 1)];
  assert.equal(frames.length, 1);
  assert.deepEqual(steps, []);
  frames.shift()();
  assert.deepEqual(steps, ['조각', '재질']);
  assert.equal(frames.length, 1);
  frames.shift()();
  assert.equal(await work('그림자', 1), '그림자');
  assert.deepEqual(await Promise.all(results), ['조각', '재질', '차체']);
  assert.equal(frames.length, 0);
  time += 16;
  const last = work('텍스처', 1);
  assert.equal(frames.length, 1);
  frames.shift()();
  await last;
  assert.deepEqual(steps, ['조각', '재질', '차체', '그림자', '텍스처']);
});

test('한 장을 오래 그리는 기기는 준비에도 같은 비율의 시간을 쓴다', async () => {
  const frames = [], steps = [];
  let time = 1000;
  const turn = preparationQueue(4, callback => frames.push(callback), () => time, .25);
  const works = Array.from({ length: 24 }, (_, i) => turn(() => { steps.push(i); time += 1; }));
  frames.shift()();
  assert.equal(steps.length, 4);
  time = 1064;
  frames.shift()();
  assert.equal(steps.length, 20);
  // 탭을 숨겼다 돌아온 긴 틈은 세지 않는다.
  time = 9000;
  frames.shift()();
  assert.equal(steps.length, 24);
  await Promise.all(works);
});

test('컴파일 대기나 실패가 별개 모형의 준비를 막지 않는다', async () => {
  let next, finish;
  const turn = preparationQueue(4, callback => { next = callback; }, () => 10);
  const pending = turn(() => new Promise(done => { finish = done; }));
  const failure = turn(() => { throw new Error('컴파일 중단'); });
  const model = turn(() => '등록');
  next();
  await assert.rejects(failure, /컴파일 중단/);
  assert.equal(await model, '등록');
  finish();
  await pending;
});

test('준비 중 시간이 끝나 추가한 일에는 프레임 하나만 예약한다', async () => {
  const frames = [];
  let time = 100, extra;
  const turn = preparationQueue(4, callback => frames.push(callback), () => time);
  const first = turn(() => {
    time += 4;
    extra = turn(() => 2);
    return 1;
  });
  frames.shift()();
  assert.equal(frames.length, 1);
  frames.shift()();
  assert.deepEqual(await Promise.all([first, extra]), [1, 2]);
  assert.equal(frames.length, 0);
});

test('제출이 끝난 경우에만 화면을 열고 실패·유실·취소 때도 동기 객체를 회수한다', async () => {
  for (const state of ['success', 'signaled', 'failed', 'lost', 'aborted', 'missing']) {
    const controller = new AbortController();
    let time = 0, deleted = 0, flushed = 0;
    const fence = {};
    const gl = {
      CONDITION_SATISFIED: 1, ALREADY_SIGNALED: 2, TIMEOUT_EXPIRED: 3, WAIT_FAILED: 4,
      fenceSync() { return state === 'missing' ? null : fence; },
      flush() { flushed++; },
      deleteSync(value) { assert.equal(value, fence); deleted++; },
      isContextLost() { return time && state === 'lost'; },
      clientWaitSync(value, flags, wait) {
        assert.deepEqual([value, flags, wait], [fence, 0, 0]);
        if (!time) return this.TIMEOUT_EXPIRED;
        if (state === 'failed') return this.WAIT_FAILED;
        return state === 'signaled' ? this.ALREADY_SIGNALED : this.CONDITION_SATISFIED;
      },
    };
    const pending = waitForUploads(gl, controller.signal, resolve => {
      time += 1000;
      if (state === 'aborted') controller.abort();
      resolve();
    });
    if (state === 'success' || state === 'signaled') await pending;
    else await assert.rejects(pending, state === 'aborted' ? { name: 'AbortError' } : /GPU/);
    assert.equal(deleted, state === 'missing' ? 0 : 1);
    assert.equal(flushed, deleted);
  }
});

/** `after`초 뒤에 신호가 오는 그래픽 연결. 한 장에 1초가 지난다. */
function lateGpu(t, after) {
  let time = 0;
  t.mock.method(performance, 'now', () => time * 1000);
  const gl = {
    CONDITION_SATISFIED: 1, ALREADY_SIGNALED: 2, TIMEOUT_EXPIRED: 3, WAIT_FAILED: 4, open: 0, lost: false,
    fenceSync() { this.open++; return {}; }, flush() {}, deleteSync() { this.open--; },
    isContextLost() { return this.lost; },
    clientWaitSync() { return time < after ? this.TIMEOUT_EXPIRED : this.CONDITION_SATISFIED; },
  };
  return { gl, second() { time++; }, get time() { return time; } };
}

test('그래픽 연결이 살아 있으면 신호가 늦어도 끝까지 기다린다', async t => {
  const late = lateGpu(t, 200);
  await waitForUploads(late.gl, undefined, next => { late.second(); next(); });
  assert.equal(late.time, 200);
  assert.equal(late.gl.open, 0);
});

test('새 결과가 없으면 끝내는 준비도 늦은 신호를 기다리는 동안은 끝내지 않는다', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const late = lateGpu(t, 200), page = Object.assign(new EventTarget(), { hidden: false });
  const frame = next => { late.second(); t.mock.timers.tick(1000); next(); };
  let told = 0;
  await whileLoading(progress => waitForUploads(late.gl, undefined, frame, () => { told++; progress(); }), undefined, page);
  assert.equal(late.time, 200);
  assert.equal(told, 200);
});

test('늦은 신호를 기다리는 동안에도 연결이 끊기거나 취소하면 바로 실패한다', async t => {
  for (const how of ['lost', 'aborted']) {
    const late = lateGpu(t, Infinity), stop = new AbortController();
    const frame = next => { late.second(); if (late.time === 60) how === 'lost' ? late.gl.lost = true : stop.abort(); next(); };
    await assert.rejects(waitForUploads(late.gl, stop.signal, frame), how === 'lost' ? /끊겼/ : { name: 'AbortError' });
    assert.equal(late.time, 60);
    assert.equal(late.gl.open, 0);
  }
});

test('미리 엮은 셰이더의 오류를 호출자와 기존 검사에 알리고 검사 함수를 복원한다', async () => {
  let errors = 0;
  const original = () => { errors++; };
  const renderer = { debug: { onShaderError: original } };
  const gl = { getProgramInfoLog: () => '실패', getShaderInfoLog: () => '' };
  await assert.rejects(checkedPreparation(renderer, async () => {
    renderer.debug.onShaderError(gl);
  }), /컴파일/);
  assert.equal(errors, 1);
  assert.equal(renderer.debug.onShaderError, original);
  await assert.rejects(checkedPreparation(renderer, async () => { throw new Error('디코드'); }), /디코드/);
  assert.equal(renderer.debug.onShaderError, original);
  assert.equal(await checkedPreparation(renderer, async () => 1), 1);
});

test('화면이 보일 때만 준비 중단을 검사하고 새 결과가 오면 시간을 다시 센다', async t => {
  const page = Object.assign(new EventTarget(), { hidden: false });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const blocked = new Promise(() => {});
  let notify;
  const loading = whileLoading(progress => { notify = progress; return blocked; }, undefined, page, 30);
  t.mock.timers.tick(29);
  notify();
  t.mock.timers.tick(29);
  page.hidden = true;
  page.dispatchEvent(new Event('visibilitychange'));
  t.mock.timers.tick(500);
  page.hidden = false;
  page.dispatchEvent(new Event('visibilitychange'));
  t.mock.timers.tick(29);
  const waiting = {};
  assert.equal(await Promise.race([loading, waiting]), waiting);
  t.mock.timers.tick(1);
  await assert.rejects(loading, /자료 준비/);
});

test('전투를 닫으면 응답이 없는 작업도 기다림을 끝낸다', async () => {
  const controller = new AbortController(), page = new EventTarget();
  const loading = whileLoading(() => new Promise(() => {}), controller.signal, page);
  controller.abort();
  await assert.rejects(loading, { name: 'AbortError' });
  await assert.rejects(whileLoading(() => 1, controller.signal, page), { name: 'AbortError' });
  assert.equal(await whileLoading(() => 1, undefined, page), 1);
});
