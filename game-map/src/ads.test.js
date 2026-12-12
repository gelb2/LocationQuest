import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { airshipPanel, bannerPanel, groundSlot, testCreative } from './ads/catalog.js';
import { skyAdsEnabled } from './ads/enabled.js';
import { exposureGate, limits, meets } from './ads/exposure.js';
import { boardPieces, ledPitch, lift } from './ads/ground-parts.js';
import { farthestCounted, glow } from './ads/ground.js';
import { readSkyModels } from './ads/models.js';
import { planOrbit, planRacetrack, stepOrbit, stepRoute } from './ads/routes.js';

const query = text => new URLSearchParams(text);

test('하늘 광고는 서울에서 ads=1이거나 도시 설정이 켜졌을 때만 켠다', () => {
  assert.equal(skyAdsEnabled({ id: 'gwangju' }, query('ads=1')), false);
  assert.equal(skyAdsEnabled({ id: 'gwangju', ads: true }, query('')), false);
  assert.equal(skyAdsEnabled({ id: 'seoul' }, query('')), false);
  assert.equal(skyAdsEnabled({ id: 'seoul' }, query('ads=0')), false);
  assert.equal(skyAdsEnabled({ id: 'seoul' }, query('ads=1')), true);
  assert.equal(skyAdsEnabled({ id: 'seoul', ads: true }, query('')), true);
  assert.equal(skyAdsEnabled(undefined, query('ads=1')), false);
});

test('업체별 비행선 판과 플래카드 크기, 시험 소재와 토큰', () => {
  assert.deepEqual(airshipPanel.metamoa, [39, 15]);
  assert.deepEqual(airshipPanel.targetpick, [64, 10]);
  assert.deepEqual(bannerPanel, [27.4, 9.1]);
  const a = testCreative('/game-map/', 'airship', 'metamoa'), b = testCreative('/game-map/', 'airship', 'targetpick'), c = testCreative('/game-map/', 'banner');
  assert.equal(a.src, '/game-map/ads/test-metamoa-2.6x1.svg');
  assert.deepEqual(a.panel, [39, 15]);
  assert.deepEqual(b.panel, [64, 10]);
  assert.deepEqual(c.panel, [27.4, 9.1]);
  assert.equal(new Set([a.token, b.token, c.token]).size, 3);
  assert.throws(() => testCreative('/', 'airship', 'unknown'));
  // 시험 소재 파일이 저장소에 있다.
  for (const creative of [a, b, c]) assert.match(readFileSync(new URL('../public/' + creative.src.slice('/game-map/'.length), import.meta.url), 'utf8'), /^<svg /u);
});

test('정한 거리에서 광고 면을 정면으로 보면 화면 1.5%를 넘는다(세로 390×574, 세로 시야각 57°)', () => {
  const share = ([w, h], d) => w * h / ((2 * d * Math.tan(28.5 * Math.PI / 180)) ** 2 * 390 / 574);
  assert(share(airshipPanel.metamoa, 180) > limits.screen);
  assert(share(airshipPanel.targetpick, 180) > limits.screen);
  assert(share(bannerPanel, 120) > limits.screen);
  // 그림 한 장이 판의 41%인 배치(26.1×10m)는 180m에서 모자란다.
  assert(share([26.1, 10], 180) < limits.screen);
});

test('경기장형 길: 가까운 다리는 카메라 앞을 곧게 가로지르고 일정 속도로 경유점을 돈다', () => {
  const frame = { anchor: [100, 300, -50], flat: [0, -1], rightward: [1, 0] };
  const route = planRacetrack(frame, { reach: 188, depth: 200, speed: 15 });
  assert.deepEqual([route.x, route.z], [-88, -50]);
  assert.deepEqual(route.waypoints, [[288, -50], [288, -250], [-88, -250], [-88, -50]]);
  let travelled = 0, previous = [route.x, route.z];
  // 가까운 다리 376m를 15m/s로 약 25초에 지난다. 닿은 다음 걸음에 다음 경유점으로 바꾼다(DuskSortie와 같다).
  for (let i = 0; i < 26 * 60 && route.x < 288; i++) {
    const at = stepRoute(route, 1 / 60);
    assert.equal(at.z, -50);
    travelled += Math.hypot(at.x - previous[0], at.z - previous[1]);
    previous = [at.x, at.z];
  }
  assert(Math.abs(travelled - 376) < .01);
  assert.equal(route.next, 0);
  stepRoute(route, 1 / 60);
  assert.equal(route.next, 1);
  // DuskSortie 방향각: 전방 = (−sin yaw, −cos yaw). 가까운 다리에서는 +x(화면 오른쪽).
  const near = planRacetrack(frame, { reach: 188, depth: 200, speed: 15 });
  assert(Math.abs(-Math.sin(near.yaw) - 1) < 1e-9);
});

test('원 선회: 가장 가까운 호가 기준점을 지나고 일정 속도로 화면 오른쪽으로 돈다', () => {
  const frame = { anchor: [0, 250, -180], flat: [0, -1], rightward: [1, 0] };
  const orbit = planOrbit(frame, { radius: 150, speed: 12, reach: 205 });
  assert.deepEqual(orbit.centre, [0, -330]);
  const a0 = Math.atan2(-180 + 330, 0);
  assert(Math.abs(orbit.angle - (a0 - orbit.sense * 205 / 150)) < 1e-9);
  const xs = [];
  let previous = stepOrbit(orbit, 0);
  for (let i = 0; i < 60; i++) {
    const at = stepOrbit(orbit, .1);
    assert(Math.abs(Math.hypot(at.x - previous.x, at.z - previous.z) - 1.2) < .01);
    xs.push(at.x);
    previous = at;
  }
  assert(xs.every((x, i) => !i || x > xs[i - 1]));
  // 지나가는 호의 가운데에서 원은 기준점을 지난다.
  const probe = planOrbit(frame, { radius: 150, speed: 12, reach: 0 });
  const at = stepOrbit(probe, 0);
  assert(Math.abs(at.x) < 1e-9 && Math.abs(at.z + 180) < 1e-9);
});

test('노출: 기준을 2초 연속 채우면 한 건, 놓치면 처음부터, 토큰 하나에 한 건', () => {
  const good = { screenShare: .02, creativeShare: .8, angleDegrees: 20 }, recorded = [];
  assert(meets(good));
  assert(!meets({ ...good, screenShare: .014 }));
  assert(!meets({ ...good, creativeShare: .49 }));
  assert(!meets({ ...good, angleDegrees: 56 }));
  const gate = exposureGate({ token: 't1', provider: 'metamoa', slot: 'airship' }, entry => recorded.push(entry));
  for (let t = 0; t <= 1800; t += 200) gate.update(t, good, true);
  gate.update(2000, { ...good, creativeShare: .3 }, true);
  assert.equal(recorded.length, 0);
  for (let t = 2200; t <= 4200; t += 200) gate.update(t, good, true);
  assert.equal(recorded.length, 1);
  assert.equal(recorded[0].continuousMs, 2000);
  for (let t = 4400; t <= 9000; t += 200) gate.update(t, good, true);
  assert.equal(recorded.length, 1);
  const hidden = exposureGate({ token: 't2' }, entry => recorded.push(entry));
  for (let t = 0; t <= 4000; t += 200) hidden.update(t, good, false);
  assert.equal(recorded.length, 1);
});

test('DuskSortie 모형 파일: L 30과 C-130J의 근거리·원거리, m 단위 크기', () => {
  const bytes = readFileSync(new URL('../public/ads/sky-models.bin', import.meta.url));
  const { header, models } = readSkyModels(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  assert.equal(header.source.repository, 'DuskSortie');
  assert.match(header.source.commit, /^[0-9a-f]{7,}$/u);
  assert.deepEqual(models.airship.lods.map(lod => lod.detail), ['near', 'far']);
  const length = lod => lod.bounds[5] - lod.bounds[2];
  assert(Math.abs(length(models.airship.lods[0]) - 198) < 1);
  assert(Math.abs(length(models.transport.lods[0]) - 29.8) < .5);
  for (const model of Object.values(models)) for (const lod of model.lods) {
    assert.equal(lod.position.length, lod.vertices * 3);
    assert(lod.index.every(i => i < lod.vertices));
    assert(lod.triangles > 1000 && lod.triangles < 6000);
  }
});

const groundFile = JSON.parse(readFileSync(new URL('../public/ads/seoul-ground-sites.json', import.meta.url), 'utf8'));
const seoulIndex = JSON.parse(readFileSync(new URL('../public/cities/seoul/tiles/index.json', import.meta.url), 'utf8'));

test('지상 광고판 자리: 남산·종로에 실제 광고물·쉘터 광고 상자·교차로 전광판이 있고 모두 지도 조각 위에 선다', () => {
  assert.equal(groundFile.city, 'seoul');
  const kinds = region => new Set(groundFile.sites.filter(site => site.region === region).map(site => site.kind));
  for (const region of ['namsan', 'jongno']) {
    assert.ok(kinds(region).has('shelter'), region + ' 쉘터');
    assert.ok(kinds(region).has('wall-screen'), region + ' 외벽 전광판');
  }
  assert.ok(kinds('jongno').has('roof-screen'));
  // OpenStreetMap advertising=column(광화문 neo_qled_8k 구조물)이 실제 자리로 들어온다. 지도 건물 안이라 그 건물의 큰 길 쪽 벽 전광판이 된다.
  assert.ok(groundFile.sites.some(site => site.source === 'osm/way/1215689843' && site.kind === 'wall-screen'));
  // 보는 자리가 있고, 판 앞쪽에 있다.
  for (const site of groundFile.sites) {
    assert.equal(site.view?.length, 2, site.id);
    const m = site.matrix;
    assert.ok((site.view[0] - m[12]) * m[8] + (site.view[1] - m[14]) * m[10] > 0, site.id + ' 보는 자리');
  }
  const ids = new Set();
  for (const site of groundFile.sites) {
    assert.ok(seoulIndex.tiles[site.tile], site.id + ' 타일');
    assert.ok(groundSlot[site.kind], site.id + ' 소재 칸');
    assert.equal(site.matrix.length, 16);
    assert.ok(Math.abs(site.matrix[12]) <= seoulIndex.grid.size / 2 + 10 && Math.abs(site.matrix[14]) <= seoulIndex.grid.size / 2 + 10, site.id + ' 타일 안(경계 정류장 10m)');
    assert.ok(!ids.has(site.id));
    ids.add(site.id);
    // 판은 세워져 있다(앞쪽이 수평). 쉘터 광고 판은 비탈에 앉은 정류장 모형을 따라 기운다.
    const tilt = Math.abs(new THREE.Vector3(0, 0, 1).transformDirection(new THREE.Matrix4().fromArray(site.matrix)).y);
    assert.ok(site.kind === 'shelter' ? tilt < .2 : tilt < 1e-6, site.id);
  }
});

test('지상 전광판 간격 규칙: 외벽 전광판 80m, 옥상 전광판 150m 안에 둘이 서지 않고 전광판은 16:9', () => {
  const { grid: { west, north, size } } = groundFile, half = size / 2;
  const plane = site => { const [east, south] = site.tile.split('_').map(Number); return [west + size * east + half + site.matrix[12], north - size * south - half - site.matrix[14]]; };
  for (const [kind, reach] of [['wall-screen', groundFile.rule.wallSpacing], ['roof-screen', groundFile.rule.roofSpacing]]) {
    const list = groundFile.sites.filter(site => site.kind === kind).map(site => ({ site, at: plane(site) }));
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) assert.ok(Math.hypot(list[i].at[0] - list[j].at[0], list[i].at[1] - list[j].at[1]) >= reach, `${list[i].site.id} ${list[j].site.id}`);
    for (const { site } of list) assert.ok(Math.abs(site.size[0] / site.size[1] - 16 / 9) < .01, site.id);
  }
});

test('지상 광고판 조각: 테두리·함체·기둥/브래킷/트러스·판, 전광판은 픽셀 격자, 쉘터는 판만', () => {
  const names = (kind, size) => boardPieces(kind, size).map(item => item.piece);
  assert.deepEqual(names('shelter', [.98, 1.6]), ['panel']);
  for (const [kind, must] of [['wall-screen', ['bracket']], ['roof-screen', ['truss', 'bracket']], ['pole-board', ['pole', 'truss', 'bracket', 'walk']], ['pole-screen', ['pole', 'walk']], ['column', ['plinth']]]) {
    const list = names(kind, kind === 'column' ? [1.2, 2.4] : [12, 6.75]);
    for (const piece of ['panel', 'frame', 'cabinet', ...must]) assert.ok(list.includes(piece), kind + ' ' + piece);
    assert.equal(list.includes('grid'), kind.endsWith('screen'), kind + ' 격자');
  }
  const pieces = boardPieces('pole-screen', [8, 4.5]);
  const grid = pieces.find(item => item.piece === 'grid').geometry, uv = grid.attributes.uv;
  assert.ok(Math.abs(Math.max(...Array.from({ length: uv.count }, (_, i) => uv.getX(i))) - 8 / ledPitch) < 1e-6);
  // 테두리와 함체는 판 앞으로 나오지 않는다(판을 가리지 않는다). 기둥은 땅(판 아랫변 아래 lift)까지 내려간다.
  const bounds = piece => { const box = new THREE.Box3(); for (const item of pieces.filter(each => each.piece === piece)) box.union(new THREE.Box3().setFromBufferAttribute(item.geometry.attributes.position)); return box; };
  assert.ok(bounds('cabinet').max.z <= 0);
  assert.ok(Math.abs(bounds('pole').min.y - (-4.5 / 2 - lift['pole-screen'])) < 1e-6);
  const frame = bounds('frame');
  assert.ok(frame.min.x < -4 && frame.max.x > 4 && frame.min.y < -2.25 && frame.max.y > 2.25);
});

test('지상 광고판 소재·빛·판정 거리: 칸마다 시험 소재, 밤에 더 밝고, 정면 1.5%를 채우는 거리', () => {
  for (const slot of new Set(Object.values(groundSlot))) {
    const creative = testCreative('/game-map/', slot, 'metamoa', [2, 1]);
    assert.match(creative.src, /^\/game-map\/ads\/test-.+\.svg$/);
    assert.deepEqual(creative.panel, [2, 1]);
    assert.ok(glow[slot][1] > glow[slot][0], slot);
  }
  assert.throws(() => testCreative('/', 'nothing'));
  const camera = new THREE.PerspectiveCamera(57, 390 / 574, .8, 9500);
  assert.ok(Math.abs(farthestCounted([12, 6.75], camera) - 82) < 2);
  assert.ok(Math.abs(farthestCounted([.98, 1.6], camera) - 11.4) < .5);
});

test('강남대로 미디어폴: 세 면 기둥의 인도 쪽 두 면에 9:16 광고, 자리 파일에 강남역 구역이 있으면 18기·36면이 120° 벌어져 선다', () => {
  const names = kind => boardPieces(kind, [1.35, 2.4]).map(item => item.piece);
  for (const piece of ['panel', 'frame', 'grid', 'cabinet', 'plinth']) assert.ok(names('media-pole').includes(piece), piece);
  assert.deepEqual(names('media-pole-face').sort(), ['frame', 'frame', 'frame', 'frame', 'grid', 'panel'].sort());
  assert.equal(groundSlot['media-pole'], 'pole');
  assert.equal(testCreative('/', 'pole').src, '/ads/test-pole-9x16.svg');
  const real = JSON.parse(readFileSync(new URL('../tools/ads/seoul-real-ads.json', import.meta.url), 'utf8')).lines.find(line => line.id === 'g-light');
  assert.equal(real.count, 18);
  const faces = groundFile.sites.filter(site => site.source.startsWith('g-light/'));
  if (!groundFile.sites.some(site => site.region === 'gangnam')) return;
  assert.equal(new Set(faces.map(site => site.source)).size, 18);
  assert.equal(faces.length, 36);
  for (const pole of new Set(faces.map(site => site.source))) {
    const [a, b] = faces.filter(site => site.source === pole).map(site => new THREE.Vector3(0, 0, 1).transformDirection(new THREE.Matrix4().fromArray(site.matrix)));
    assert.ok(Math.abs(a.dot(b) + .5) < .01, pole);
  }
});
