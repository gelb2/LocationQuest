import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { fitOf, nearestArt, sheet } from './ads/art.js';
import { boardField, falling, gone, reachOf, standing } from './ads/boards.js';
import { airshipPanel, bannerPanel, groundArt, groundSlot, testCreative } from './ads/catalog.js';
import { skyAdsEnabled } from './ads/enabled.js';
import { exposureGate, limits, meets } from './ads/exposure.js';
import { boardPieces, canonical, lift } from './ads/ground-parts.js';
import { bodyGeometry, bodyOf, farthestCounted, glow, lampOf, most, panelMaterial } from './ads/ground.js';
import { readSkyModels } from './ads/models.js';
import { planOrbit, planRacetrack, stepOrbit, stepRoute } from './ads/routes.js';
import { bases, flat, poseOf, readSites } from './ads/sites.js';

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
const sites = readSites(groundFile), { grid: { size: tileSize } } = seoulIndex;
/** 조각 번호의 앞은 동쪽, 뒤는 남쪽 칸이다. 서울 전체를 한 평면에 놓는다. */
const middle = tile => tile.split('_').map(value => Number(value) * tileSize);
const plane = site => { const [x, z] = middle(site.tile); return [x + site.at[0], z + site.at[2]]; };

test('지상 광고판 자리: 서울 조각 전체에 있고 근거 값과 소재 칸이 있으며 보는 자리는 판 앞쪽이다', () => {
  assert.equal(groundFile.city, 'seoul');
  const ids = new Set(), kinds = new Set(), count = {};
  for (const site of sites) {
    assert.ok(seoulIndex.tiles[site.tile], site.id + ' 조각');
    assert.ok(groundSlot[site.kind] && canonical[site.kind], site.id + ' 종류');
    assert.ok(bases[site.basis], site.id + ' 근거');
    assert.ok(site.source, site.id + ' 출처');
    assert.ok(Math.max(Math.abs(site.at[0]), Math.abs(site.at[2])) <= tileSize / 2 + 15, site.id + ' 조각 안(경계의 정류장과 건물 15m)');
    assert.ok(!ids.has(site.id));
    ids.add(site.id); kinds.add(site.kind); count[site.basis] = (count[site.basis] ?? 0) + 1;
    const pose = poseOf(site), up = pose[9];
    if (flat(site.kind)) { assert.equal(up, 1, site.id); continue; }
    assert.equal(up, 0, site.id + ' 판이 서 있다');
    assert.ok(Math.abs(site.slope) < .3 && (site.kind === 'shelter' || !site.slope), site.id + ' 기울기');
    assert.ok((site.view[0] - pose[12]) * pose[8] + (site.view[1] - pose[14]) * pose[10] > 0, site.id + ' 보는 자리');
  }
  assert.deepEqual([...kinds].sort(), Object.keys(canonical).sort());
  // 자료에 있는 자리와 규칙으로 정한 자리가 모두 있다.
  for (const basis of Object.keys(bases)) assert.ok(count[basis] > 0, basis);
  // 조각 셋 가운데 둘보다 많은 곳에 자리가 있다.
  assert.ok(new Set(sites.map(site => site.tile)).size > Object.keys(seoulIndex.tiles).length * .6);
  // 가장 붐비는 자리의 판이 한 번에 담는 수 안이다.
  const field = boardField(sites, middle, () => 0), ready = new Uint8Array(field.tileIds.length).fill(1), out = new Int32Array(most);
  for (let i = 0; i < sites.length; i += 5) { field.around(field.pose[i * 16 + 12], field.pose[i * 16 + 14], ready, out); assert.equal(field.over, 0, sites[i].id); }
});

test('확인된 전광판은 자료의 크기로, 백화점은 자리마다 하나, 규칙 전광판은 띄워 세운다', () => {
  const real = JSON.parse(readFileSync(new URL('../tools/ads/seoul-real-screens.json', import.meta.url), 'utf8'));
  for (const { basis, sources } of [...real.screens, ...real.stores.map(store => ({ basis: 'store', ...store }))]) { assert.ok(bases[basis]); assert.ok(sources.every(source => source.startsWith('http'))); }
  // 매체 소개 글은 옮기지 않는다. 위치·크기·출처 주소만 있다.
  for (const screen of real.screens) assert.deepEqual(Object.keys(screen).filter(key => !['id', 'address', 'point', 'type', 'size', 'basis', 'sources', 'wrap', 'bottom', 'faces', 'count', ...(screen.basis === 'place' ? ['name'] : [])].includes(key)), [], screen.id);
  // 동아일보 원통 벽을 감싼 전광판: 조각의 가로 합과 그림의 몫이 이어진다.
  const wrapped = Object.groupBy(sites.filter(site => site.share), site => site.source);
  assert.ok(Object.keys(wrapped).length > 0);
  for (const [source, parts] of Object.entries(wrapped)) {
    parts.sort((a, b) => a.share[0] - b.share[0]);
    assert.ok(Math.abs(parts[0].share[0]) < .001 && Math.abs(parts.at(-1).share[1] - 1) < .001, source);
    for (let i = 1; i < parts.length; i++) assert.ok(Math.abs(parts[i].share[0] - parts[i - 1].share[1]) < .001, source);
  }
  assert.equal(new Set(sites.filter(site => site.basis === 'store').map(site => site.source)).size, sites.filter(site => site.basis === 'store').length);
  for (const [kind, reach] of [['wall-screen', groundFile.rule.wallSpacing], ['roof-screen', groundFile.rule.roofSpacing]]) {
    const list = sites.filter(site => site.kind === kind && site.basis === 'rule').map(site => ({ site, at: plane(site) }));
    assert.ok(list.length > 100, kind);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (Math.abs(list[i].at[0] - list[j].at[0]) < reach) assert.ok(Math.hypot(list[i].at[0] - list[j].at[0], list[i].at[1] - list[j].at[1]) >= reach - .1, `${list[i].site.id} ${list[j].site.id}`);
    for (const { site } of list) assert.ok(Math.abs(site.size[0] / site.size[1] - 16 / 9) < .02, site.id);
  }
});

test('지상 광고판 조각: 테두리·함체·기둥/브래킷/트러스·판, 쉘터는 판만, 옥상 바닥은 가장자리 각목만', () => {
  const names = (kind, size) => boardPieces(kind, size).map(item => item.piece);
  assert.deepEqual(names('shelter', [.98, 1.6]), ['panel']);
  assert.deepEqual([...new Set(names('roof-floor', [12, 6]))], ['panel', 'frame']);
  for (const [kind, must] of [['wall-screen', ['bracket']], ['roof-screen', ['truss', 'bracket']], ['roof-board', ['truss', 'bracket']], ['pole-board', ['pole', 'truss', 'bracket', 'walk']], ['pole-screen', ['pole', 'walk']], ['column', ['plinth']]]) {
    const list = names(kind, canonical[kind]);
    for (const piece of ['panel', 'frame', 'cabinet', ...must]) assert.ok(list.includes(piece), kind + ' ' + piece);
  }
  const pieces = boardPieces('pole-screen', [8, 4.5]);
  // 테두리와 함체는 판 앞으로 나오지 않는다(판을 가리지 않는다). 기둥은 땅(판 아랫변 아래 lift)까지 내려간다.
  const bounds = piece => { const box = new THREE.Box3(); for (const item of pieces.filter(each => each.piece === piece)) box.union(new THREE.Box3().setFromBufferAttribute(item.geometry.attributes.position)); return box; };
  assert.ok(bounds('cabinet').max.z <= 0);
  assert.ok(Math.abs(bounds('pole').min.y - (-4.5 / 2 - lift['pole-screen'])) < 1e-6);
  const frame = bounds('frame');
  assert.ok(frame.min.x < -4 && frame.max.x > 4 && frame.min.y < -2.25 && frame.max.y > 2.25);
});

test('지상 광고판 그리기: 종류마다 몸체 묶음 하나, 가장 붐비는 자리의 삼각형, 그림은 비율을 지켜 넣는다', () => {
  const triangles = {};
  for (const kind of new Set(Object.keys(canonical).map(bodyOf))) triangles[kind] = (bodyGeometry(kind)?.attributes.position.count ?? 0) / 3;
  assert.equal(triangles.shelter, 0);
  assert.ok(Object.values(triangles).filter(Boolean).length <= 7);
  assert.ok(Math.max(...Object.values(triangles)) <= 270, JSON.stringify(triangles));
  // 광고 면 재질은 표준 재질의 네 곳을 바꾼다. 셰이더에 그 자리가 없으면 그림이 나오지 않는다.
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  panelMaterial(null).onBeforeCompile(shader);
  assert.match(shader.vertexShader, /vArt = vec3/u);
  for (const line of [/texture\(adSheets, vArt\)/u, /roughnessFactor = mix/u, /totalEmissiveRadiance \*= adArt/u]) assert.match(shader.fragmentShader, line);
  const arts = groundArt('/');
  assert.equal(arts.length <= sheet.most, true);
  assert.equal(arts[nearestArt(16 / 9, arts)].name, 'screen');
  assert.equal(arts[nearestArt(.6, arts)].name, 'shelter');
  assert.equal(arts[nearestArt(77 / 21, arts)].name, 'banner');
  // 넓은 판에서는 그림 높이가 판에 맞고 양옆이 남는다. 세로 판에서는 위아래가 남는다.
  assert.deepEqual(fitOf(4, 2), [2, 1]);
  assert.deepEqual(fitOf(1, 2), [1, 2]);
  for (const kind of Object.keys(canonical)) assert.ok(lampOf(kind) >= 0 && lampOf(kind) < 4);
});

test('광고판 묶음: 가까운 판만 담고, 부서지면 화면 밖의 판으로 광고를 옮기고, 되돌리면 처음과 같다', () => {
  const at = (tile, x, z, more) => ({ id: `${tile}/${x}/${z}`, tile, kind: 'wall-screen', basis: 'rule', source: 's' + x + z, at: [x, 9, z], facing: 0, slope: 0, size: [12, 6.75], building: 'b' + x, view: [x, z + 20], ...more });
  const list = [at('0_0', 0, 0), at('0_0', 100, 0), at('0_0', -100, 0), at('0_0', 0, 1200, { kind: 'shelter', size: [.98, 1.6] }), at('0_0', 0, 5, { kind: 'shelter', size: [.98, 1.6], at: [0, 1.5, 5] }), at('0_0', 880, 0, { size: [30, 20] })];
  const field = boardField(list, () => [0, 0], () => 0), ready = new Uint8Array([1]), out = new Int32Array(8);
  assert.equal(field.around(0, 0, ready, out), 5);
  assert.equal(field.around(0, 0, new Uint8Array([0]), out), 0);
  assert.equal(reachOf([.98, 1.6]), 250);
  // 포탄이 판을 지나는 선분만 맞는다. 옆으로 벗어나거나 닿기 전이면 맞지 않는다.
  assert.equal(field.hit(0, 9, 10, 0, 9, -2), 0);
  assert.equal(field.hit(0, 9, 10, 0, 9, 5), -1);
  assert.equal(field.hit(8, 9, 10, 8, 9, -2), -1);
  // 보는 사람은 원점에서 오른쪽(+x)을 본다. 화면 앞의 판(x=100)이 아니라 뒤의 판(x=−100)으로 옮긴다.
  Object.assign(field.eye, { x: 0, z: 30, aheadX: 1, aheadZ: 0 });
  assert.equal(field.damage(0, 100, () => 0), false);
  assert.equal(field.damage(0, 60, () => 0), true);
  assert.equal(field.state[0], falling);
  assert.equal(field.moved(0), 2);
  assert.equal(field.token(2).startsWith('test-0-'), false);
  let landed;
  for (let i = 0; i < 180; i++) field.step(1 / 60, 0, 0, board => { landed = board; });
  assert.equal(landed, 0);
  assert.equal(field.state[0], gone);
  // 60초가 지나도 가까이 있으면 비워 두고, 80m 넘게 멀어지면 다시 건다.
  for (let i = 0; i < 70; i++) field.step(1, 0, 0);
  assert.equal(field.state[0], gone);
  // 멀어졌어도 카메라 앞에 보이는 동안에는 걸지 않는다.
  Object.assign(field.eye, { x: -200, z: 0, aheadX: 1, aheadZ: 0 });
  field.step(1, -200, 0);
  assert.equal(field.state[0], gone);
  field.eye.aheadX = -1;
  field.step(1, -200, 0);
  assert.equal(field.state[0], standing);
  assert.equal(field.moved(0), -1);
  // 건물이 무너진 판은 전투를 되돌릴 때까지 비운다.
  assert.equal(field.collapse('0_0', 'b100', () => 0), 1);
  for (let i = 0; i < 200; i++) field.step(1, 2000, 0);
  assert.equal(field.state[1], gone);
  field.restore();
  assert.ok(field.state.every(state => state === standing) && field.hp.every(hp => hp === 155));
});

test('노출: 기준을 2초 연속 채운 판만 한 건, 놓치면 처음부터', () => {
  const site = { id: 'a', tile: '0_0', kind: 'wall-screen', basis: 'rule', source: 's', at: [0, 9, 0], facing: 0, size: [12, 6.75], view: [0, 20] };
  const field = boardField([site], () => [0, 0], () => 0), good = { screenShare: .02, creativeShare: .8, angleDegrees: 20 };
  let counted = 0;
  for (let t = 0; t <= 1800; t += 200) counted += field.expose(0, t, good, true);
  field.expose(0, 2000, { ...good, creativeShare: .3 }, true);
  for (let t = 2200; t < 4200; t += 200) counted += field.expose(0, t, good, true);
  assert.equal(counted, 0);
  for (let t = 4200; t < 9000; t += 200) counted += field.expose(0, t, good, true);
  assert.equal(counted, 1);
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

test('강남대로 미디어폴: 세 면 기둥의 인도 쪽 두 면에 9:16 광고, 18기·36면이 120° 벌어져 선다', () => {
  const names = kind => boardPieces(kind, [1.35, 2.4]).map(item => item.piece);
  for (const piece of ['panel', 'frame', 'cabinet', 'plinth']) assert.ok(names('media-pole').includes(piece), piece);
  assert.deepEqual(names('media-pole-face').sort(), ['frame', 'frame', 'frame', 'frame', 'panel'].sort());
  assert.equal(groundSlot['media-pole'], 'pole');
  assert.equal(testCreative('/', 'pole').src, '/ads/test-pole-9x16.svg');
  const real = JSON.parse(readFileSync(new URL('../tools/ads/seoul-real-ads.json', import.meta.url), 'utf8')).lines.find(line => line.id === 'g-light');
  assert.equal(real.count, 18);
  const faces = sites.filter(site => site.source.startsWith('g-light/'));
  assert.equal(new Set(faces.map(site => site.source)).size, 18);
  assert.equal(faces.length, 36);
  for (const pole of new Set(faces.map(site => site.source))) {
    const [a, b] = faces.filter(site => site.source === pole).map(site => new THREE.Vector3(Math.sin(site.facing), 0, Math.cos(site.facing)));
    assert.ok(Math.abs(a.dot(b) + .5) < .01, pole);
  }
});

test('광고판은 적이 아니다: 광고 모듈은 적·조준·웨이브 코드를 읽지 않고, 부서진 판은 격파로 세지 않는다', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
  for (const file of readdirSync(new URL('./ads/', import.meta.url))) assert.doesNotMatch(read('./ads/' + file), /import[^;]+(enemies|weapons|battle|field)\//u, file);
  const link = read('./battle/boards.js');
  assert.doesNotMatch(link, /import[^;]+enemies\//u);
  assert.doesNotMatch(link, /onKill|damageEnemy|enemies\.push|earnScrap|waves/u);
  // 표적은 적 목록에서만 고른다. 광고판을 읽는 조준·레이더·웨이브 코드가 없다.
  for (const folder of ['./battle/', '../../game-mode/src/enemies/', '../../game-mode/src/weapons/', '../../game-mode/src/tank/']) for (const file of readdirSync(new URL(folder, import.meta.url))) {
    if (!file.endsWith('.js') || ['boards.js', 'index.js', 'field.js', 'tally.js'].includes(file)) continue;
    assert.doesNotMatch(read(folder + file), /field\.boards|\/ads\//u, folder + file);
  }
});
