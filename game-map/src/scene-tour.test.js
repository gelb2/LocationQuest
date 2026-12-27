// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';
import { argosPlans } from './battle/argos-plans.js';
import { readRoads } from './battle/navigation-data.js';
import { cityGraph, roadOrigin, routeLegs } from './battle/navigation-graph.js';
import { defaultOrigin, operationStops, presetsFromStart, stopToRoad } from './battle/operation-plan.js';
import { behindMenu } from './battle/on-map/rest.js';
import { epsg5186, tileFrame } from './mapped/tile-index.js';
import { flightTiles, makeFlyover, openingScenes, overheadCamera, sceneTiles } from './world-real/flyover.js';
import { launchTiles } from './world-real/launch-files.js';
import { mapFrames } from './world-real/map/frames.js';
import { quarters } from './world-real/map/hover-views.js';
import { mapHover } from './world-real/map/hover.js';
import { fadeMs, sceneSeconds, sceneTour } from './world-real/scene-tour.js';
import { makeStaticCache } from './world-real/static-cache.js';
import { tileReach } from './world-real/tile-stream.js';

const city = new URL('../public/cities/seoul/', import.meta.url), seoul = JSON.parse(readFileSync(new URL('tiles/index.json', city)));
const none = () => {}, period = sceneSeconds * 1000;
/** 덮이고 걷힌 시각을 적는 막. */
function cloth() {
  const log = [], own = { log, now: 0, down: false, drop() { own.down = true; log.push(['덮음', own.now]); }, lift(quick) { own.down = false; log.push([quick ? '바로 걷음' : '걷음', own.now]); } };
  return own;
}
/** `seconds` 동안 60Hz로 훑으며 구도가 바뀐 시각과 그때 막이 덮여 있던 시간을 적는다. */
function watch(tour, curtain, from, seconds, each = none) {
  const turns = [];
  let which = tour.which, now = from;
  for (let i = 1; i <= Math.round(seconds * 60); i++) {
    curtain.now = now = from + i * 1000 / 60;
    const shown = tour.step(now);
    each(shown, now);
    if (tour.which !== which) turns.push({ to: which = tour.which, now, covered: curtain.down ? now - curtain.log.at(-1)[1] : -1 });
  }
  return { turns, now };
}

test('구도는 차례로 바뀌고, 막이 다 덮인 뒤에만 옮긴 다음 새 구도를 그리고 걷는다', () => {
  const curtain = cloth(), tour = sceneTour({ curtain, count: 6, whole: () => true });
  tour.start(0);
  const { turns } = watch(tour, curtain, 0, sceneSeconds * 13, seconds => assert.ok(seconds >= 0 && seconds <= sceneSeconds));
  assert.deepEqual(turns.map(({ to }) => to), [1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5, 0, 1].slice(0, turns.length));
  assert.ok(turns.length >= 12);
  for (const [i, { now, covered }] of turns.entries()) {
    assert.ok(covered >= fadeMs, `${i}: ${covered}ms 덮인 뒤에 바뀜`);
    assert.ok(Math.abs(now - (i ? turns[i - 1].now : 0) - period) < 60, '구도마다 같은 시간을 훑는다');
    const lifted = curtain.log.find(([what, when]) => what === '걷음' && when > now)[1];
    assert.ok(lifted - now >= 250 && lifted - now < 400, '새 구도를 막 뒤에서 여러 장 그린 뒤 걷는다');
  }
});

test('조각이 다 서지 않은 구도는 건너뛰고, 하나만 섰으면 막을 덮었다가 그 구도를 처음부터 다시 훑는다', () => {
  const standing = new Set([1, 3]), curtain = cloth(), tour = sceneTour({ curtain, count: 5, whole: which => standing.has(which) });
  tour.start(0);
  assert.equal(tour.which, 1);
  const { turns, now } = watch(tour, curtain, 0, sceneSeconds * 3.5);
  assert.deepEqual(turns.map(({ to }) => to), [3, 1, 3]);
  standing.delete(3);
  const next = watch(tour, curtain, now, 3);
  assert.deepEqual(next.turns.map(({ to }) => to), [1], '보던 구도의 조각이 칸을 내주면 바로 넘어간다');
  assert.ok(next.turns[0].covered >= fadeMs);
  let least = Infinity;
  watch(tour, curtain, next.now, sceneSeconds * 1.5, seconds => { least = Math.min(least, seconds); });
  assert.ok(tour.which === 1 && least < .1);
});

test('그리지 않은 동안은 세지 않아, 가렸다가 다시 보이면 멈춘 자리에서 잇는다', () => {
  const curtain = cloth(), tour = sceneTour({ curtain, count: 6, whole: () => true });
  tour.start(0);
  watch(tour, curtain, 0, 10);
  const before = tour.step(10_016), after = tour.step(10_016 + 90_000);
  assert.equal(after, before);
  assert.equal(tour.which, 0);
  assert.ok(Math.abs(tour.step(100_032) - before - .016) < 1e-9);
});

test('여섯 구도는 초속 6m보다 느리고 한 장에 움직임이 고르며, 이웃한 구도의 가운데는 500m 넘게 떨어진다', () => {
  const flight = makeFlyover(tileFrame(seoul, 'yongsan')), { camera, target } = flight, last = new Vector3(), centers = [];
  assert.equal(openingScenes.length, 6);
  for (let which = 0; which < flight.count; which++) {
    const { name, reach } = openingScenes[which], speeds = [];
    for (let seconds = 0; seconds <= sceneSeconds; seconds += .5) {
      flight.show(which, seconds);
      if (seconds) speeds.push(camera.position.distanceTo(last) / .5);
      last.copy(camera.position);
      assert.ok(Math.abs(camera.position.distanceTo(target) - reach) < 1e-6);
      if (seconds === sceneSeconds / 2) centers.push(target.clone());
    }
    assert.ok(Math.max(...speeds) < 6 && Math.max(...speeds) - Math.min(...speeds) < .2, `${name}: ${Math.min(...speeds).toFixed(2)}~${Math.max(...speeds).toFixed(2)}m/s`);
  }
  for (const [i, center] of centers.entries()) assert.ok(center.distanceTo(centers[(i + 1) % centers.length]) > 500, openingScenes[i].name);
  flight.at(sceneSeconds * 2.5);
  last.copy(camera.position);
  flight.show(2, sceneSeconds / 2);
  assert.ok(last.distanceTo(camera.position) < 1e-9, '측정하는 시각은 구도를 이어 센다');
});

test('첫 구도는 시작 그림을 찍은 자세에서 출발한다', () => {
  // 시작 그림은 2026-12-27의 첫 화면 0초에 찍었다: 시청 앞(126.9775, 37.5658) 35m를 북에서 동으로 30도, 36도 아래로 850m 밖에서 본다.
  const frame = tileFrame(seoul, 'yongsan'), { camera, target } = makeFlyover(frame), [x, z] = frame.point(126.9775, 37.5658), back = 850 * Math.cos(Math.PI / 5);
  assert.ok(target.distanceTo(new Vector3(x, 35, z)) < .1);
  assert.ok(camera.position.distanceTo(new Vector3(x - back / 2, 35 + 850 * Math.sin(Math.PI / 5), z + back * Math.cos(Math.PI / 6))) < .1);
});

test('여섯 구도에 드는 조각은 휴대폰의 첫 로딩이 짓는 일곱 안에 있다', async () => {
  const region = 'yongsan', frame = tileFrame(seoul, region), { west, north } = seoul.grid;
  const plans = argosPlans({ point(lon, lat) { const [east, up] = epsg5186(lon, lat); return [east - west, north - up]; } }), first = defaultOrigin(plans);
  const net = cityGraph(await readRoads(new Response(readFileSync(new URL('navigation/roads.bin.gz', city))))), snapped = roadOrigin(net, first.at) || first.at;
  const routes = [...presetsFromStart(plans, first), { stops: operationStops([], first, plans) }].map(({ stops }) => routeLegs(net, snapped, stops.map(stopToRoad)));
  const launch = launchTiles(seoul, region, { origin: first.at, defaults: { snapped, routes } }, tileReach(true, { battle: true }).open);
  // 시청 둘레 여섯은 구도가 하나이던 2026-12-27에도 첫 화면이 짓던 조각이다. 나머지 하나(경복궁 북쪽)는 출발지의 앞길이다.
  const loading = new Set([...launch, '-13_-1', '-13_-2', '-14_-1', '-14_-2', '-12_-1', '-12_-2']);
  assert.equal(loading.size, 7, [...loading].join(' '));
  for (const [width, height] of [[1920, 1080], [2560, 1080], [1024, 768], [1180, 820], [844, 390], [956, 440]]) {
    const flight = makeFlyover(frame);
    flight.resize(width, height);
    assert.deepEqual(flightTiles(flight, frame).filter(id => !loading.has(id)), [], `${width}×${height}`);
  }
});

/** 전투를 끝낸 둘레의 조각 아홉. `calls` 는 지도에 시킨 일이다. */
function returned({ standing = id => id !== '6_6', left = Object.assign(new PerspectiveCamera(), { userData: { mapAerial: true } }) } = {}) {
  const calls = [], curtain = cloth(), size = 960, relights = [], poses = [], heights = [];
  const frame = { size, at: (x, z) => Math.floor(x / size) + '_' + Math.floor(z / size), middle: id => id.split('_').map(each => (Number(each) + .5) * size) };
  const world = { frame, scene: {}, ground: () => 12, openTiles: () => ['5_5', '6_5', '7_5', '5_6', '6_6', '7_6', '5_7', '6_7', '7_7'], standsWhole: standing, topAt: () => 30, wet: () => undefined, ownModels: () => [],
    hover(camera) { calls.push('훑음'); poses.push(camera.position.clone()); heights.push(camera.userData.mapHeight); }, beforePicture() { calls.push('거울'); }, film: { render() { calls.push('그림'); } } };
  const gate = { behindMenu: true, veiled: true, marked: 0, mark() { this.marked++; }, drawn: none };
  const boards = { update: (now, camera, reduced) => calls.push('광고 ' + reduced) };
  const hover = mapHover({ world, gate, light: { relight: () => relights.push(1) }, boards, marks: { rest: none }, cameras: { target: new Vector3(6.4 * size, 0, 6.5 * size), camera: left }, curtain });
  hover.resize(1920, 1080);
  return { calls, curtain, frame, world, gate, hover, relights, poses, heights };
}

test('돌아온 메뉴 뒤에서는 다 선 조각만 전투를 끝낸 자리에서 가까운 것부터 훑고, 그림자까지 선 뒤에 배경 그림을 걷으라고 알린다', async () => {
  const { hover, poses, heights, frame, curtain, calls } = returned();
  let told;
  const start = hover.start().then(value => { told = value; });
  assert.ok(hover.now);
  const looked = [];
  for (let i = 1; i <= 60 * (sceneSeconds * 3 + 5); i++) {
    hover.draw(curtain.now = i * 1000 / 60);
    if (i === 6) { await Promise.resolve(); assert.equal(told, undefined); }
    if (i === 7) { await start; assert.equal(told, true); }
    const id = frame.at(hover.now.target.x, hover.now.target.z);
    if (looked.at(-1) !== id) looked.push(id);
  }
  assert.deepEqual(looked.slice(0, 2), ['5_6', '6_5'], '끝낸 자리의 조각(6_6)은 아직 덜 서서 건너뛴다');
  assert.equal(looked.length, 4);
  assert.ok(poses.every(({ y }) => y > 400));
  assert.ok(heights.every((height, i) => Math.abs(height - (poses[i].y - 12)) < 1e-9), '탐색처럼 눈의 높이를 물에 알린다');
  assert.deepEqual(new Set(calls), new Set(['광고 true', '훑음', '거울', '그림']), '그리는 일만 한다');
});

test('네 방향의 구도는 어느 가로 화면에서도 조각 하나 밖으로 나가지 않는다', () => {
  const { frame } = returned(), overhead = overheadCamera(), [x, z] = frame.middle('6_6');
  for (const [width, height] of [[1920, 1080], [2560, 1080], [1024, 768], [844, 390]]) {
    overhead.resize(width, height);
    for (const scene of quarters) assert.deepEqual([...sceneTiles(overhead, frame, part => overhead.pose(scene, part, { x, y: 12, z }))], ['6_6'], `${width}×${height} ${scene.yaw}도`);
  }
});

test('늘 미끄러지는 첫 화면의 카메라는 정지 그림을 두려고 장면을 훑지 않는다', () => {
  const scene = new Scene(), depthTexture = {}, renderer = { shadowMap: {}, setRenderTarget: none, render: none };
  let walked = 0;
  scene.add(Object.defineProperty(new Object3D(), 'visible', { get() { walked++; return false; } }));
  const cache = makeStaticCache(renderer, { texture: {}, depthTexture, width: 16, height: 9 }), { camera } = overheadCamera(), free = new PerspectiveCamera();
  camera.userData.mapHeight = free.userData.mapHeight = 526;
  cache.render(scene, camera);
  assert.deepEqual([walked, cache.on], [0, false]);
  cache.render(scene, free);
  assert.equal(walked, 1, '탐색을 위에서 볼 때는 훑는다');
  cache.dispose();
});

test('보일 조각이 없으면 배경 그림을 그대로 두고, 준비하다 그만두면 걷지 않는다', async () => {
  const empty = returned({ standing: () => false });
  assert.equal(await empty.hover.start(), false);
  assert.equal(empty.hover.now, undefined);
  const { hover, relights } = returned({ left: new PerspectiveCamera() });
  const start = hover.start();
  hover.draw(0);
  hover.stop();
  assert.equal(await start, false);
  assert.equal(relights.length, 2, '거리에서 보던 빛을 바꿨다가 되돌린다');
});

test('메뉴만 덮은 동안에만 그리고, 작전 화면이나 나갈 준비가 덮으면 멈춘다', () => {
  const { gate, calls, world, hover, curtain } = returned();
  const mode = {}, off = { now: undefined }, camera = { flying: false, update: none };
  const frames = mapFrames({ world: { ...world, grow: () => false, nextFlightTile: none }, cameras: camera, flight: off, hover, warm: { busy: false }, gate, reduced: false, marks: {}, light: {}, picture: { draw: () => calls.push('탐색'), settle: none }, mode: () => mode });
  hover.start();
  const drawn = () => { calls.length = 0; frames.frame(curtain.now += 16); return calls.includes('그림'); };
  assert.equal(drawn(), true);
  gate.behindMenu = false;
  assert.equal(drawn(), false, '작전 화면이나 로딩 막');
  gate.behindMenu = true;
  mode.leaving = true;
  assert.equal(drawn(), false, '탐색의 첫 그림을 준비하는 중');
  mode.leaving = false;
  assert.equal(drawn(), true);
  assert.ok(!calls.includes('탐색'));
});

test('돌아온 메뉴는 전투의 준비가 끝난 뒤 지도를 다시 보이고, 그사이 다른 화면으로 가면 늦은 준비를 버린다', async () => {
  const log = [];
  let ready;
  const hover = { now: undefined, stop: () => log.push('멈춤'), start: async () => { log.push('보임'); return true; } };
  const back = { stage: () => new Promise((resolve, reject) => { ready = { resolve, reject }; }), drop: () => log.push('준비 버림') };
  const menu = behindMenu({ hover, back, veil: (on, by) => log.push([on, by]) });
  menu.rest(true);
  let shown = menu.soar();
  ready.resolve();
  assert.equal(await shown, true);
  assert.deepEqual(log.splice(0), [[true, 'home'], '보임']);
  shown = menu.soar();
  menu.hush();
  ready.reject(new Error('전투를 이어 감'));
  assert.equal(await shown, false, '그만둔 준비의 실패는 오류가 아니다');
  shown = menu.soar();
  menu.rest(false);
  ready.resolve();
  assert.equal(await shown, false);
  assert.deepEqual(log.splice(0), ['준비 버림', '멈춤', [false, 'home']]);
  hover.now = {};
  menu.hush();
  assert.deepEqual(log, [], '이미 보이는 그림은 버리지 않는다');
  shown = menu.soar();
  ready.reject(new Error('그릴 수 없음'));
  await assert.rejects(shown, /그릴 수 없음/);
});

test('첫 비행의 한 장과 돌아온 화면의 한 장은 벡터나 배열을 새로 만들지 않는다', () => {
  const read = name => readFileSync(new URL('./world-real/' + name, import.meta.url), 'utf8');
  const body = (source, head) => { const from = source.indexOf(head); assert.ok(from >= 0, head); return source.slice(from, source.indexOf('\n' + source.slice(source.lastIndexOf('\n', from) + 1).match(/^ */)[0] + '}', from)); };
  const each = [[read('scene-tour.js'), '    step(now) {'], [read('scene-tour.js'), '  function following() {'], [read('scene-tour.js'), '  function change(now) {'], [read('flyover.js'), 'export function flightPose('], [read('flyover.js'), '    pose(scene, part, spot) {'],
    [read('map/hover.js'), '    draw(now) {'], [read('map/flight.js'), '  function advance(now) {'], [read('map/flight.js'), '  function draw(now) {'], [read('tile-world.js'), '    hover(camera, target, seconds) {'], [read('tile-world.js'), '  function overlook(']];
  for (const [source, head] of each) assert.doesNotMatch(body(source, head), /\bnew \w|\.clone\(|\.map\(|\.filter\(|\[\.\.\.|Array\.from|=> \{/, head);
});
