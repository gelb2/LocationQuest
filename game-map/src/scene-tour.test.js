// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';
import { argosPlans } from './battle/argos-plans.js';
import { readRoads } from './battle/navigation-data.js';
import { cityGraph, roadOrigin, routeLegs } from './battle/navigation-graph.js';
import { defaultOrigin, operationStops, presetsFromStart, stopToRoad } from './battle/operation-plan.js';
import { epsg5186, tileFrame } from './mapped/tile-index.js';
import { cutAhead, flightTiles, makeFlyover, openingStops, overheadCamera, sceneTiles, standing } from './world-real/flyover.js';
import { launchTiles } from './world-real/launch-files.js';
import { mapFrames } from './world-real/map/frames.js';
import { quarters } from './world-real/map/hover-views.js';
import { mapHover } from './world-real/map/hover.js';
import { glidePath, glideTour, pace } from './world-real/scene-tour.js';
import { makeStaticCache } from './world-real/static-cache.js';
import { tileReach } from './world-real/tile-stream.js';

const city = new URL('../public/cities/seoul/', import.meta.url), seoul = JSON.parse(readFileSync(new URL('tiles/index.json', city)));
const none = () => {}, straight = glidePath([0, 400, 800, 1200].map(x => ({ x, y: 0, z: 0, yaw: 0, pitch: 60, reach: 100 })));
/** `seconds` 동안 60Hz로 난 자리들. */
function watch(tour, from, seconds) {
  const places = [];
  for (let i = 1; i <= Math.round(seconds * 60); i++) places.push(tour.step(from + i * 1000 / 60));
  return places;
}

test('첫 화면은 여섯 동네를 건너뛰지 않고 한 바퀴 이어 날며, 어디서도 화면이 갑자기 움직이지 않는다', () => {
  const flight = makeFlyover(tileFrame(seoul, 'yongsan')), { camera, target, path } = flight, last = { eye: new Vector3(), look: new Vector3() }, passed = new Set();
  assert.equal(openingStops.length, 6);
  const spots = openingStops.map(({ at: [lon, lat] }) => tileFrame(seoul, 'yongsan').point(lon, lat)), round = path.length / pace;
  assert.ok(round > 300 && round < 900, round + '초');
  flight.at(0);
  const first = camera.position.clone();
  for (let seconds = 0; seconds <= round; seconds += .5) {
    last.eye.copy(camera.position); last.look.copy(target);
    flight.at(seconds);
    const reach = camera.position.distanceTo(target), moved = Math.max(last.eye.distanceTo(camera.position), last.look.distanceTo(target)) / reach / .5;
    if (seconds) assert.ok(moved > pace * .9 && moved < pace * 1.1, `${seconds}초: 1초에 보는 거리의 ${(moved * 100).toFixed(2)}%`);
    spots.forEach(([x, z], i) => { if (Math.hypot(target.x - x, target.z - z) < 30) passed.add(openingStops[i].name); });
  }
  assert.equal(passed.size, 6, [...passed].join(', '));
  flight.at(round);
  assert.ok(camera.position.distanceTo(first) < .01, '한 바퀴 돌면 처음 자리로 이어진다');
});

test('빠르기는 부드럽게 바뀌고, 길이 끝나거나 앞길의 조각이 서지 않았으면 천천히 돌아선다', () => {
  let whole = 12;
  const pieces = 120, each = straight.length / pieces, tour = glideTour(straight, pieces, which => which < whole);
  tour.start(0);
  const places = watch(tour, 0, 200), speeds = places.map((place, i) => (place - (places[i - 1] ?? 0)) * 60);
  assert.ok(Math.max(...places) <= whole * each && Math.max(...places) > whole * each * .6, '다 선 데까지만 간다');
  assert.ok(Math.min(...speeds) < -pace * .9 && Math.max(...speeds) > pace * .9, '갔다가 돌아온다');
  for (let i = 1; i < speeds.length; i++) assert.ok(Math.abs(speeds[i] - speeds[i - 1]) < pace / 60, `${i}장에서 갑자기 빨라짐`);
  whole = pieces;
  assert.ok(Math.max(...watch(tour, 200_000, 200)) > 13 * each, '조각이 서면 더 나아간다');
});

test('짧은 길에서도 멈춰 서지 않고 오간다', () => {
  const short = glidePath([-14, 0, 14].map(yaw => ({ x: 0, y: 0, z: 0, yaw, pitch: 58, reach: 200 }))), tour = glideTour(short, 3, () => true);
  tour.start(0);
  const places = watch(tour, 0, 120);
  let turns = 0;
  for (let i = 2; i < places.length; i++) if ((places[i] - places[i - 1]) * (places[i - 1] - places[i - 2]) < 0) turns++;
  assert.ok(turns >= 4, turns + '번 돌아섬');
});

test('그리지 않은 동안은 세지 않아 멈춘 자리에서 잇고, 그사이 조각이 내려갔으면 다 선 가까운 자리에서 잇는다', () => {
  let from = 0;
  const pieces = 120, each = straight.length / pieces, tour = glideTour(straight, pieces, which => which >= from);
  tour.start(0);
  watch(tour, 0, 60);
  const before = tour.at;
  assert.equal(tour.step(60_000 + 90_000), before);
  assert.ok(Math.abs(tour.step(150_016) - before - pace * .016) < 1e-3);
  from = 40;
  assert.ok(Math.abs(tour.step(300_000) - 40.5 * each) < 1e-9);
});

/** 24비트 깊이 버퍼에서 `depth` m 앞의 깊이 한 칸의 두께(m). */
const depthStep = ({ near, far }, depth) => depth * depth * (far - near) / (far * near) / 2 ** 24;

test('한 바퀴 나는 동안 near 는 30~40m라 화면에서 가장 먼 땅의 깊이 한 칸이 5mm보다 얇고, 건물 꼭대기는 잘리지 않는다', () => {
  const frame = tileFrame(seoul, 'yongsan'), ray = new Vector3(), ahead = new Vector3();
  for (const [width, height] of [[1920, 1080], [844, 390], [2560, 1080]]) {
    const flight = makeFlyover(frame), { camera, path } = flight;
    flight.resize(width, height);
    for (let seconds = 0; seconds <= path.length / pace; seconds += 2) {
      flight.at(seconds);
      assert.ok(camera.near >= 30 && camera.near <= 40 && camera.far === 9500, `${width}×${height} ${seconds}초: near ${camera.near}`);
      camera.getWorldDirection(ahead);
      for (const right of [-1, 0, 1]) for (const up of [-1, 1]) {
        ray.set(right, up, .5).unproject(camera).sub(camera.position).normalize();
        const along = ray.dot(ahead), ground = -camera.position.y / ray.y * along, roof = (standing - camera.position.y) / ray.y * along;
        assert.ok(depthStep(camera, ground) < .005, `${width}×${height} ${seconds}초: ${ground.toFixed(0)}m 에서 ${(depthStep(camera, ground) * 1000).toFixed(1)}mm`);
        assert.ok(roof > camera.near, `${width}×${height} ${seconds}초: 지붕이 ${roof.toFixed(0)}m, near ${camera.near}`);
      }
    }
  }
  // 예전의 near 2m 로는 첫 자리의 850m 앞에서 한 칸이 유리판의 간격(20mm)보다 두꺼웠다.
  assert.ok(depthStep({ near: 2, far: 24000 }, 850) > .02 && depthStep({ near: 2, far: 9500 }, 850) > .02);
  assert.equal(cutAhead(100), 2);
  assert.equal(cutAhead(2000), 40);
  const overhead = overheadCamera();
  overhead.pose({ ...quarters[0], reach: 900 }, .5, { x: 0, y: 12, z: 0 });
  assert.equal(overhead.camera.near, 40);
  overhead.pose({ ...quarters[0], reach: 200 }, .5, { x: 0, y: 12, z: 0 });
  assert.equal(overhead.camera.near, 2, '200m 구도는 전과 같다');
  const expected = overhead.camera.clone();
  expected.updateProjectionMatrix();
  assert.deepEqual(overhead.camera.projectionMatrix.elements, expected.projectionMatrix.elements, '투영은 near 를 따라간다');
});

test('첫 자리는 시작 그림을 찍은 자세다', () => {
  // 시작 그림은 2026-12-27의 첫 화면 0초에 찍었다: 시청 앞(126.9775, 37.5658) 35m를 북에서 동으로 30도, 36도 아래로 850m 밖에서 본다.
  const frame = tileFrame(seoul, 'yongsan'), { camera, target } = makeFlyover(frame), [x, z] = frame.point(126.9775, 37.5658), back = 850 * Math.cos(Math.PI / 5);
  assert.ok(target.distanceTo(new Vector3(x, 35, z)) < .1);
  assert.ok(camera.position.distanceTo(new Vector3(x - back / 2, 35 + 850 * Math.sin(Math.PI / 5), z + back * Math.cos(Math.PI / 6))) < .1);
});

test('한 바퀴 나는 동안 드는 조각은 휴대폰의 첫 로딩이 짓는 일곱 안에 있다', async () => {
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
  const calls = [], size = 960, relights = [], poses = [], heights = [];
  const frame = { size, at: (x, z) => Math.floor(x / size) + '_' + Math.floor(z / size), middle: id => id.split('_').map(each => (Number(each) + .5) * size) };
  const world = { frame, scene: {}, ground: () => 12, openTiles: () => ['5_5', '6_5', '7_5', '5_6', '6_6', '7_6', '5_7', '6_7', '7_7'], standsWhole: standing, topAt: () => 30, wet: () => undefined, ownModels: () => [],
    hover(camera) { calls.push('훑음'); poses.push(camera.position.clone()); heights.push(camera.userData.mapHeight); }, beforePicture() { calls.push('거울'); }, film: { render() { calls.push('그림'); } } };
  const gate = { behindMenu: true, veiled: true, marked: 0, mark() { this.marked++; }, drawn: none };
  const boards = { update: (now, camera, reduced) => calls.push('광고 ' + reduced) };
  const hover = mapHover({ world, gate, light: { relight: () => relights.push(1) }, boards, marks: { rest: none }, cameras: { target: new Vector3(6.4 * size, 0, 6.5 * size), camera: left } });
  hover.resize(1920, 1080);
  return { calls, frame, world, gate, hover, relights, poses, heights };
}

test('돌아온 메뉴 뒤에서는 다 선 조각만 전투를 끝낸 자리에서 가까운 것부터 이어 날고, 그림자까지 선 뒤에 배경 그림을 걷으라고 알린다', async () => {
  const { hover, poses, heights, frame, calls } = returned();
  let told;
  const start = hover.start().then(value => { told = value; });
  assert.ok(hover.now);
  const looked = [];
  for (let i = 1; i <= 60 * 420; i++) {
    hover.draw(i * 1000 / 60);
    if (i === 6) { await Promise.resolve(); assert.equal(told, undefined); }
    if (i === 7) { await start; assert.equal(told, true); }
    const id = frame.at(hover.now.target.x, hover.now.target.z);
    if (looked.at(-1) !== id) looked.push(id);
  }
  assert.equal(looked[0], '5_6', '끝낸 자리의 조각(6_6)은 아직 덜 서서, 다 선 것 가운데 가장 가까운 곳부터 난다');
  assert.ok(new Set(looked).size >= 4 && !looked.includes('6_6'), looked.join(' '));
  for (let i = 1; i < poses.length; i++) assert.ok(poses[i].distanceTo(poses[i - 1]) < .5, `${i}장에서 건너뜀`);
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
  const { gate, calls, world, hover } = returned();
  const mode = {}, off = { now: undefined }, camera = { flying: false, update: none };
  const frames = mapFrames({ world: { ...world, grow: () => false, nextFlightTile: none }, cameras: camera, flight: off, hover, warm: { busy: false }, gate, reduced: false, marks: {}, light: {}, picture: { draw: () => calls.push('탐색'), settle: none }, mode: () => mode });
  hover.start();
  let now = 0;
  const drawn = () => { calls.length = 0; frames.frame(now += 16); return calls.includes('그림'); };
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

test('전투 문서를 닫은 뒤 홈은 비행을 자기 지도에 연다', () => {
  const home = readFileSync(new URL('./mapped/home-flight.js', import.meta.url), 'utf8');
  const leave = readFileSync(new URL('./battle/on-page/navigation.js', import.meta.url), 'utf8');
  assert.match(home, /flyover: true/);
  assert.match(home, /scene\.prepareFlightEntry\(boot.phase\)/);
  assert.doesNotMatch(home, /stageExplore|prepareBattle|battleOnMap/);
  assert.match(leave, /field\.drop\(\);[\s\S]*?close\(\);\s*void goHome\(\);/);
});

test('첫 비행의 한 장과 돌아온 화면의 한 장은 벡터나 배열을 새로 만들지 않는다', () => {
  const read = name => readFileSync(new URL('./world-real/' + name, import.meta.url), 'utf8');
  const body = (source, head) => { const from = source.indexOf(head); assert.ok(from >= 0, head); return source.slice(from, source.indexOf('\n' + source.slice(source.lastIndexOf('\n', from) + 1).match(/^ */)[0] + '}', from)); };
  const each = [[read('scene-tour.js'), '    step(now) {'], [read('scene-tour.js'), '  function settle() {'], [read('scene-tour.js'), '    sample(at, out) {'], [read('scene-tour.js'), 'export function overlook('], [read('flyover.js'), '    look(pose) {'], [read('flyover.js'), 'function fitCut('], [read('flyover.js'), '  function settle() {'],
    [read('map/hover.js'), '    draw(now) {'], [read('map/flight.js'), '  function advance(now) {'], [read('map/flight.js'), '  function draw(now) {'], [read('tile-world.js'), '    hover(camera, target, seconds) {'], [read('tile-world.js'), '  function overlook(']];
  for (const [source, head] of each) assert.doesNotMatch(body(source, head), /\bnew \w|\.clone\(|\.map\(|\.filter\(|\[\.\.\.|Array\.from|=> \{/, head);
});
