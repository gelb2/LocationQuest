import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { tileFrame } from './mapped/tile-index.js';
import { argosAdvertiser, groundArt, wholeAspect } from './ads/ground-art.js';
import { argosKindOf, argosKinds, argosVariants, argosTextureUrl } from './ads/argos-ci.js';
import { argosPictureOf, fitOf, nearestFormat, pictureOf, pictureUniforms, sheetFiles } from './ads/art.js';
import { boardField, falling, gone, reachOf, standing } from './ads/boards.js';
import { adTurns, advertisers, airshipPanel, apart, bannerPanel, sheetAdvertisers } from './ads/catalog.js';
import { skyAdsEnabled } from './ads/enabled.js';
import { exposureGate, limits, meets } from './ads/exposure.js';
import { backGap, boardPieces, canonical, lift } from './ads/ground-parts.js';
import { bodyGeometry, bodyOf, most, mostCloths } from './ads/board-sheaves.js';
import { farthestCounted, glow, lampOf, panelMaterial, prepareGroundAds } from './ads/ground.js';
import { readSkyModels, skyShapes } from './ads/models.js';
import { clothGeometry, pathPoints, towedBanner } from './ads/cloth.js';
import { forms } from './ads/face-paint.js';
import { adFlightAltitude, adFlightClearance, adFlightFloor, adTowGeometry, aimAgain, craft, hasAdFlightRoom, heightMemory, launchAcross, makeFlight, tow, turnRadius } from './ads/flight.js';
import { hub, pawnee, pawneeBody, pawneePropeller } from './ads/pawnee.js';
import { transportParts } from './ads/propeller-model.js';
import { adPropellerAngle, adPropellers } from './ads/propellers.js';
import { skyStages } from './ads/sky-stages.js';
import { cardRenderer, filmOf } from './cards.fixture.mjs';
import { cells, formatNames, formats, page } from './ads/sheet.js';
import { bases, flat, isCloth, isFace, poseOf, readSites, tether } from './ads/sites.js';
import { adStages, adTints } from './ads/board-view.js';
import { adBus, adTruck, movingAds, riderOf, truckBox, truckScreens } from './ads/trucks.js';
import { streetBoxes } from './world-real/detail-range/boxes.js';
import { measurePixels } from './world-real/thin-parts.js';
import { busSize } from './world-real/bus-model.js';
import { pictureSizes } from './world-real/picture-size.js';
import { busName, truckName } from './world-real/traffic.js';
import { billboards } from './world-real/map/billboards.js';
import { orbit } from './battle/camera-motion.js';

const query = text => new URLSearchParams(text);

test('광고는 주소 없이 서울과 광주에서 열고, 서울의 자리와 버스는 서울에서만 쓴다', () => {
  for (const text of ['', 'ads=0', 'ads=1', 'battle=1']) {
    assert.equal(skyAdsEnabled({ id: 'seoul' }, query(text)), true);
    assert.equal(skyAdsEnabled({ id: 'gwangju' }, query(text)), false);
  }
  assert.equal(skyAdsEnabled(undefined), false);
  const wanted = (tiles, world = {}) => billboards({ world, tiles }).wanted;
  assert.equal(wanted({ city: { id: 'seoul' } }), true);
  assert.equal(wanted({ city: { id: 'gwangju' } }), true);
  assert.equal(wanted({ city: { id: 'seoul' } }, { board: {} }), false);
  assert.equal(wanted(undefined), false);
});

test('광고 준비가 실패하거나 멈춰도 지도는 열리고, 지도를 닫을 때만 함께 멈춘다', async t => {
  const errors = t.mock.method(console, 'error', () => {}), closers = [], asked = [];
  const open = (load, more) => billboards({ world: { scene: {} }, tiles: { city: { id: 'gwangju' } }, lifetime: { defer: run => closers.push(run) }, load, ...more });
  const broken = open(async () => { throw new Error('받지 못함'); });
  await broken.open();
  assert.equal(broken.opened, undefined);
  let given;
  const stuck = open(options => { given = options.signal; return new Promise(() => {}); }, { limitMs: 5 });
  await stuck.open();
  assert.equal(stuck.opened, undefined);
  assert.equal(given.aborted, true);
  // Node도 모듈을 읽은 경고를 여기에 적는다. 광고가 보낸 오류의 내용과 차례를 확인한다.
  const faults = () => errors.mock.calls.map(call => call.arguments[0]).filter(value => value instanceof Error);
  assert.deepEqual(faults().map(error => error.message), ['받지 못함', '광고 준비가 늦어 광고 없이 지도를 엽니다.']);
  assert.equal(faults()[1], given.reason);
  for (const call of ['changeMode', 'rest']) stuck[call]();
  const leaving = new AbortController(), closed = open(() => new Promise(() => {}), { signal: leaving.signal }).open();
  leaving.abort();
  await assert.rejects(closed, { name: 'AbortError' });
  // 광주에는 서울 자리를 쓰지 말라고 알리고, 준비가 끝나면 앞서 받은 빛을 넘긴다.
  const field = {}, ready = [], made = { ground: { field }, light: level => asked.push(level), dispose() {} };
  const fine = open(async ({ places }) => { asked.push(places); return made; });
  fine.light(.5);
  await fine.open(value => ready.push(value));
  assert.deepEqual(asked, [false, .5]);
  assert.equal(ready[0], field);
  assert.equal(closers.length, 1);
  assert.equal(faults().length, 2, '화면을 스스로 닫은 경우와 성공한 경우는 광고 실패가 아니다');
});

test('일반 광고 21면과 아르고스 원본 48면이 서로 겹치지 않고 기기마다 네 파일을 쓴다', () => {
  assert.deepEqual(advertisers.map(({ id }) => id), ['sass', 'dusk', 'shura', 'argos']);
  assert.deepEqual([airshipPanel, bannerPanel], [[39, 15], [39.6, 13.2]]);
  assert.deepEqual(Object.keys(cells).sort(), formatNames.toSorted());
  assert.equal(formatNames.length, 7);
  const boxes = Object.values(cells);
  for (const [x, y, w, h] of boxes) {
    assert.ok(x >= 0 && y >= 0 && x + w <= page[0] && y + h <= page[1]);
    // 밉맵 다섯 단계까지 칸의 경계가 픽셀 경계에 놓인다.
    for (const edge of [x, y, w, h]) assert.equal(edge % 32, 0);
  }
  boxes.forEach(([ax, ay, aw, ah], i) => boxes.slice(i + 1).forEach(([bx, by, bw, bh]) => assert.ok(ax + aw <= bx || bx + bw <= ax || ay + ah <= by || by + bh <= ay)));
  // 정류장 그림은 0.98m 판에 가로 512픽셀이다. 휴대폰은 절반이다.
  assert.equal(cells.shelter[2], 512);
  // 셰이더가 읽는 칸은 아래에서 위로 잰다. 맨 아랫줄의 버스 그림은 0에서 시작한다.
  const { value } = pictureUniforms(null).adCells;
  assert.deepEqual(value[formatNames.indexOf('side')].toArray(), [0, 0, 1, 256 / 1408]);
  assert.deepEqual(value[formatNames.indexOf('shelter')].toArray(), [0, 1 - 800 / 1408, 512 / 1152, 800 / 1408]);
  const common = sheetAdvertisers.flatMap((_, who) => formatNames.map((_, format) => pictureOf(who, format)));
  const ci = argosKinds.flatMap(kind => argosVariants.map((_, i) => argosPictureOf(kind, i)));
  assert.equal(new Set([...common, ...ci]).size, 69);
  assert.deepEqual(sheetFiles('/game-map/'), ['sass', 'dusk', 'shura'].map(id => `/game-map/ads/${id}-desktop.webp`));
  const files = readdirSync(new URL('../public/ads/', import.meta.url));
  assert.deepEqual(files.filter(name => name.startsWith('argos-')).sort(), ['argos-ci-phone.webp', 'argos-ci.webp']);
  // 파일의 크기는 등급의 비율이고, 모두 합쳐 3MB 안이다.
  let total = 0;
  for (const { id } of sheetAdvertisers) for (const [tier, { print }] of Object.entries(pictureSizes)) {
    const bytes = readFileSync(new URL(`../public/ads/${id}-${tier}.webp`, import.meta.url));
    total += bytes.length;
    assert.equal(bytes.toString('latin1', 8, 15), 'WEBPVP8');
    const at = bytes.indexOf(Buffer.from([0x9d, 0x01, 0x2a])) + 3;
    assert.deepEqual([bytes.readUInt16LE(at) & 0x3fff, bytes.readUInt16LE(at + 2) & 0x3fff], page.map(side => side * print), id + ' ' + tier);
  }
  for (const small of [false, true]) {
    const bytes = readFileSync(new URL(argosTextureUrl('../public/', small), import.meta.url));
    total += bytes.length;
    const at = bytes.indexOf(Buffer.from([0x9d, 0x01, 0x2a])) + 3;
    assert.deepEqual([bytes.readUInt16LE(at) & 0x3fff, bytes.readUInt16LE(at + 2) & 0x3fff], small ? [768, 768] : [1536, 1536]);
  }
  assert.ok(total < 3e6, `${total}바이트`);
  assert.deepEqual(readdirSync(new URL('../public/ads/', import.meta.url)).filter(name => /svg|test-|metamoa|targetpick/u.test(name)), []);
});

test('광고 텍스처가 GPU에서 차지하는 자리: 데스크톱 40MB, 휴대폰 12MB 안', () => {
  const mip = (w, h, bytes) => {
    let sum = bytes(w, h);
    while (w > 1 || h > 1) { w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); sum += bytes(w, h); }
    return sum;
  };
  const whole = (print, bytes) => mip(page[0] * print, page[1] * print, bytes) * sheetAdvertisers.length;
  const plain = (w, h) => w * h * 4, packed = (w, h) => Math.ceil(w / 4) * Math.ceil(h / 4) * 16;
  assert.ok(whole(1, plain) + mip(1536, 1536, plain) < 40e6);
  assert.ok(whole(pictureSizes.phone.print, plain) + mip(768, 768, plain) < 12e6);
  assert.ok(whole(pictureSizes.phone.print, plain) < 12e6 && whole(pictureSizes.phone.print, packed) < 3e6);
});

test('광고주 나누기: 늘 같은 답이고, 가장 가까운 이웃은 다른 광고주이며, 넷이 고르게 건다', () => {
  const wide = site => site.size[0] / (site.share ? site.share[1] - site.share[0] : 1) / site.size[1];
  const deal = list => { const turn = adTurns(); return list.map(site => turn(site, nearestFormat(wide(site)))); };
  const who = deal(sites), spots = sites.map(plane), blocks = new Map();
  assert.deepEqual(deal(sites), who);
  spots.forEach(([x, z], i) => { const key = Math.floor(x / apart) + ' ' + Math.floor(z / apart); if (!blocks.has(key)) blocks.set(key, []); blocks.get(key).push(i); });
  let near = 0, same = 0;
  spots.forEach(([x, z], i) => {
    let best = -1, least = apart * apart;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of blocks.get((Math.floor(x / apart) + a) + ' ' + (Math.floor(z / apart) + b)) ?? []) {
      // 여러 벽을 감싼 전광판은 조각이 모두 한 광고다.
      if (j === i || sites[i].share && sites[j].source === sites[i].source) continue;
      const away = (spots[j][0] - x) ** 2 + (spots[j][1] - z) ** 2;
      if (away < least) { least = away; best = j; }
    }
    if (best >= 0) { near++; if (who[best] === who[i]) same++; }
  });
  assert.ok(near > 25000);
  assert.equal(same, 0);
  for (const [i, site] of sites.entries()) if (isFace(site.kind)) assert.notEqual(who[i], who[i - 1], site.id);
  for (const site of sites) if (site.share) assert.equal(new Set(sites.flatMap((other, i) => other.share && other.source === site.source ? [who[i]] : [])).size, 1);
  for (const format of ['screen', 'board', 'column', 'pole', 'shelter']) {
    const count = [0, 0, 0, 0];
    sites.forEach((site, i) => { if (formatNames[nearestFormat(wide(site))] === format) count[who[i]]++; });
    assert.ok(Math.max(...count) - Math.min(...count) < count.reduce((sum, n) => sum + n) * .02, format + ' ' + count);
  }
});

test('정한 거리에서 하늘 광고는 가로 화면 셋 모두에서 화면 1.5%를 넘는다(지도 47°, 비스듬히 봐도)', () => {
  const tan = Math.tan(23.5 * Math.PI / 180);
  // 카메라가 `pitch`만큼 고개를 돌리고 광고가 화면 가운데에서 위로 절반에 있을 때의 몫. 광고 면은 서 있고 카메라 앞을 가로지른다.
  const share = ([w, h], d, [sw, sh], pitch) => { const at = pitch + Math.atan(.5 * tan), depth = Math.cos(Math.atan(.5 * tan)) / Math.cos(at) * d; return w * h * d / depth ** 3 / (4 * tan * tan * sw / sh); };
  for (const screen of [[1190, 710], [755, 297], [746, 420]]) for (const degrees of [-28, -8, 0, 8]) {
    const pitch = degrees * Math.PI / 180, name = `${screen} ${degrees}°`;
    assert(share(bannerPanel, craft.transport.range, screen, pitch) > limits.screen, name + ' 수송기');
    assert(share(bannerPanel, craft.duster.range, screen, pitch) > limits.screen, name + ' 농업기');
    assert(share(airshipPanel, craft.airship.range, screen, pitch) > limits.screen, name + ' 비행선');
  }
  // 예전 현수막(27.4×9.1m, 130m)은 가로 화면에서 모자랐다.
  assert(share([27.4, 9.1], 130, [755, 297], 0) < limits.screen);
  // 현수막 무게와 항력은 크기를 따른다.
  assert(Math.abs(tow.area - bannerPanel[0] * bannerPanel[1]) < 1);
});

test('광고비행기: 기울인 만큼만 돌고, 한 번에 기울지 않으며, 카메라 앞의 선으로 돌아온다', () => {
  assert.ok(Math.abs(turnRadius(craft.transport) - 298) < 1);
  assert.ok(Math.abs(turnRadius(craft.airship) - 150) < 1e-6);
  const flight = makeFlight(craft.transport), line = { px: 0, pz: -130, dx: 1, dz: 0, fx: 0, fz: -1, reach: 260 };
  flight.launch(line, 80);
  const passes = [];
  let turned = 0, tightest = Infinity, farthest = 0;
  for (let i = 0; i < 60 * 240 && flight.phase !== 'leave'; i++) {
    const { x, z, yaw, bank, run, phase } = flight;
    flight.step(1 / 60 + 1e-9);
    const moved = Math.hypot(flight.x - x, flight.z - z), change = Math.abs(Math.atan2(Math.sin(flight.yaw - yaw), Math.cos(flight.yaw - yaw)));
    assert.ok(moved < 28 / 60 * 2 + 1e-6);
    assert.ok(Math.abs(flight.bank) <= craft.transport.bank + 1e-9);
    assert.ok(Math.abs(flight.bank - bank) <= craft.transport.roll / 60 * 2 + 1e-9);
    if (change > 1e-6) tightest = Math.min(tightest, moved / change);
    turned += change; farthest = Math.min(farthest, flight.z);
    if (phase === 'run' && x < 0 && flight.x >= 0) passes.push({ run, z: flight.z, yaw: flight.yaw });
  }
  assert.equal(passes.length, craft.transport.runs);
  // 두 번째도 카메라 앞 130m의 선에서 20m 안을 같은 쪽으로 지난다.
  for (const pass of passes) { assert.ok(Math.abs(pass.z + 130) < 20, 'z ' + pass.z); assert.ok(Math.abs(-Math.sin(pass.yaw) - 1) < .02); }
  assert.ok(tightest > 297, String(tightest));
  // 돌아가는 길은 카메라에서 먼 쪽이다.
  assert.ok(farthest < -600);
});

test('견인 현수막: 76m 줄 끝에서 지나온 길을 따라오고, 꼭짓점은 셰이더가 움직이며, 두 면의 글자가 모두 바로 읽힌다', () => {
  // 느린 농업기의 현수막이 더 처진다.
  assert.ok(Math.abs(adTowGeometry(craft.transport).drop - 9.975) < .01);
  assert.ok(Math.abs(adTowGeometry(craft.duster).drop - 16.157) < .01);
  for (const kind of ['transport', 'duster']) {
    const flight = makeFlight(craft[kind]), tail = 5, banner = towedBanner({ sheets: null, size: bannerPanel }), { towPath: { value: path }, towShape: { value: shape }, towAir: { value: air } } = banner.uniforms;
    const at = new Float32Array(3), ends = new Float32Array(6), cloth = banner.group.children[0], before = cloth.geometry.attributes.position.version;
    flight.launch({ px: 0, pz: 0, dx: 1, dz: 0, fx: 0, fz: -1, reach: 400 }, 100);
    banner.lay(flight, tail, 7); banner.ends(flight, tail, ends); flight.shown(at);
    assert.equal(path.length, pathPoints * 3);
    assert.ok(Math.abs(at[0] - path[0] - tail) < .01 && Math.abs(at[0] - ends[0] - tail - flight.tow.span) < .01);
    assert.ok(Math.abs(ends[0] - ends[3] - bannerPanel[0]) < .1 && at[1] > ends[1]);
    assert.deepEqual([shape.x, shape.y, shape.z, air.x, air.y], [flight.tow.span, ...bannerPanel, 7, craft[kind].speed]);
    // 넘기는 길이 현수막 끝까지 닿는다.
    assert.ok(air.z * (pathPoints - 1) >= flight.tow.span + bannerPanel[0]);
    // 도는 동안 길의 점은 비행기가 지나온 원 위에 있어 현수막이 따라 휜다.
    flight.yaw = -Math.PI / 2;
    for (let i = 0; i < 60 * 20; i++) { flight.bank = craft[kind].bank; flight.phase = 'run'; flight.line.px = flight.x + 1e5; flight.step(1 / 60 + 1e-9); }
    banner.lay(flight, tail, 8);
    const point = i => new THREE.Vector2(path[i * 3], path[i * 3 + 2]), bend = i => { const a = point(i - 2), b = point(i), c = point(i + 2), ab = a.distanceTo(b), bc = b.distanceTo(c), ca = c.distanceTo(a); return ab * bc * ca / (2 * Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x))); };
    for (let i = 4; i < pathPoints - 4; i += 3) assert.ok(Math.abs(bend(i) / turnRadius(craft[kind]) - 1) < .15, `${kind} ${i} ${bend(i)}`);
    assert.equal(cloth.geometry.attributes.position.version, before, '꼭짓점 배열은 처음 그대로다');
    const hook = new THREE.Vector3(4, 61, -3);
    banner.lay(flight, tail, 8, hook);
    assert.deepEqual([...path.subarray(0, 3)], hook.toArray());
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    cloth.material.onBeforeCompile(shader);
    for (const line of [/uniform vec3 towPath\[26\]/u, /adHere = towCloth\(position\.xy\)/u, /vec3 transformed = adHere/u, /objectNormal = normalize\(cross/u]) assert.match(shader.vertexShader, line);
    // 뒷면에서 좌우를 바꾸는 값은 곱 1과 더하기 0에서 1이다. 스스로 내는 빛은 .25다.
    const { aPanel, aFit } = cloth.geometry.attributes;
    assert.deepEqual([[...aPanel.array], [...aFit.array]], [[0, 0, 1, 0], [1, 0, 1, 0]]);
    assert.deepEqual([shader.uniforms.adForm.value, shader.uniforms.adGlow.value.x, cloth.material.emissiveIntensity, cloth.material.roughness], [forms.towed, .25, 1, .7]);
    banner.number.value = 7; assert.equal(shader.uniforms.adNumber.value, 7);
    assert.equal(cloth.material.side, THREE.DoubleSide);
    // 줄은 테두리만 그리는 납작한 삼각형이다. 도막 열하나의 두 끝이 모두 다르다.
    const { geometry: rope, material: cord } = banner.group.children[1], corners = [...rope.index.array];
    assert.equal(cord.wireframe, true); assert.equal('#' + cord.emissive.getHexString(), '#30353b');
    assert.equal(corners.length, 33);
    for (let i = 0; i < 33; i += 3) assert.ok(corners[i] !== corners[i + 1] && corners[i + 1] === corners[i + 2]);
    let triangles = 0; for (const { geometry, isMesh } of banner.group.children) if (isMesh) triangles += geometry.index.count / 3;
    assert.ok(triangles <= 500 && banner.group.children.length === 2);
    banner.dispose();
  }
});

test('농업기 PA-25: 실물 길이·날개폭·높이, 겉면이 모두 바깥을 본다', () => {
  const body = pawneeBody(), propeller = pawneePropeller(), size = new THREE.Vector3();
  body.computeBoundingBox(); body.boundingBox.getSize(size);
  assert.ok(Math.abs(size.x - 11.02) < .03 && Math.abs(size.z - 7.55) < .05 && Math.abs(size.y - 2.18) < .05, size.toArray().join());
  assert.ok(Math.abs(body.boundingBox.max.z - pawnee.tail) < .05 && hub[2] < 0);
  const triangles = geometry => (geometry.index?.count ?? geometry.attributes.position.count) / 3;
  assert.ok(triangles(body) + triangles(propeller) <= 1500);
});

test('수송기는 원본 두 거리 단계에서 네 축의 날만 차체와 나눈다', () => {
  const bytes = readFileSync(new URL('../public/ads/sky-models.bin', import.meta.url));
  const { models } = readSkyModels(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const shapes = skyShapes(THREE, models.transport);
  for (const [i, geometry] of shapes.entries()) {
    const { body, blades } = transportParts(geometry), perEngine = i ? 60 : 156;
    assert.deepEqual(blades.map(each => each.index.count / 3), [perEngine, perEngine]);
    assert.equal(body.index.count / 3 + 4 * perEngine, models.transport.lods[i].triangles);
    for (const blade of blades) {
      blade.computeBoundingBox();
      assert.ok(blade.boundingBox.min.z > -.08 && blade.boundingBox.max.z < .08);
      blade.dispose();
    }
    body.dispose(); geometry.dispose();
  }
});

test('두 기종의 날은 기체와 함께 그리며 그림판도 비행 시간으로 움직인다', async () => {
  const group = new THREE.Group(), material = new THREE.MeshStandardMaterial(), renderer = cardRenderer();
  const stages = skyStages({ renderer, world: { film: { picture: { height: 663 } } }, group, material });
  const room = Math.ceil(stages.cards.rule.cell * 1.6 / 8) * 8;
  renderer.readRenderTargetPixelsAsync = async ({ width, height }, x, y, w, h, out) => {
    const across = width / room, count = across * height / (room * 2.5);
    const { pixels } = filmOf(count, room, () => [8, 8, 20, 20, [90, 90, 60]], across);
    out.set(pixels);
  };
  const bytes = readFileSync(new URL('../public/ads/sky-models.bin', import.meta.url));
  const { models } = readSkyModels(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const transport = skyShapes(THREE, models.transport).map(shape => {
    const parts = transportParts(shape);
    shape.dispose();
    return parts;
  });
  const aircraft = [
    ['transport', transport.map(p => p.body), transport.map(p => p.blades), [40, 145, 310, 960]],
    ['duster', [pawneeBody(), pawneeBody(true)], [[pawneePropeller()]], [16, 42, 85, 340]],
  ];
  const camera = new THREE.PerspectiveCamera(44, 1.8, .8, 9500), aim = new THREE.Matrix4(), lens = new THREE.Frustum();
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  stages.cards.mesh.material.onBeforeCompile(shader);
  const { adRotor, adRotorCount, adRotorBlades } = shader.uniforms;
  const angles = (geometry, hubs) => {
    const { groups, index, attributes: { position } } = geometry;
    return groups.slice(1).map(({ start, count }, i) => {
      assert.ok(count > 0);
      const point = index ? index.getX(start) : start, [x, y] = hubs[i];
      return Math.atan2(position.getY(point) - y, position.getX(point) - x);
    });
  };
  function look(x, z) {
    camera.lookAt(x, 0, z);
    camera.updateMatrixWorld();
    lens.setFromProjectionMatrix(aim.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  }
  try {
    for (const [kind, forms, blades, distances] of aircraft) {
      const { hubs, blades: bladeCount } = adPropellers[kind];
      const made = stages.craft(kind, forms, { kind, blades });
      group.add(made.body);
      stages.guard(made);
      await stages.shoot(made);
      assert.notEqual(made.piece, undefined, kind);
      assert.equal(made.body.children.length, 3, kind);
      for (const [level, metres] of distances.entries()) {
        camera.position.set(0, 0, metres);
        look(0, 0);
        const carded = level === distances.length - 1, active = made.forms[level];
        stages.stand(made, camera, 20, 1, 0);
        group.updateMatrixWorld(true);
        assert.deepEqual(made.forms.filter(mesh => mesh.visible), carded ? [] : [active], kind);
        assert.equal(stages.cards.mesh.visible, carded, kind);
        if (carded) {
          assert.equal(stages.cards.mesh.geometry.instanceCount, 1);
          assert.equal(stages.cards.mesh.geometry.index.count, 6);
          assert.equal(adRotorCount.value, hubs.length);
          assert.equal(adRotorBlades.value, bladeCount);
        }
        const sent = carded ? stages.cards.mesh : active;
        assert.ok(sent.frustumCulled && sent.intersectsFrustum(lens));
        const read = () => carded ? adRotor.value.slice(0, hubs.length).map(state => state.w) : angles(active.geometry, hubs);
        const before = read();
        assert.equal(before.length, hubs.length);
        for (const fps of [30, 35, 40, 60, 120]) {
          stages.stand(made, camera, 20, 1 / fps, 1 / fps);
          const after = read();
          for (const [i, [x]] of hubs.entries()) {
            const diff = after[i] - before[i], want = adPropellerAngle(kind, 1 / fps, x) - adPropellerAngle(kind, 0, x);
            assert.ok(Math.abs(Math.sin(diff - want)) < 1e-4 && Math.cos(diff - want) > .99, `${kind} ${level} ${fps} ${i}`);
          }
          stages.stand(made, camera, 0, 1, 1 / fps);
          assert.deepEqual(read(), after);
        }
        look(2000, metres);
        stages.stand(made, camera, 20, 1, 1);
        assert.ok(carded ? !sent.visible : !sent.intersectsFrustum(lens), kind);
      }
      camera.position.z = 2000;
      look(0, 0);
      stages.stand(made, camera, 20, 1, 1);
      assert.equal(made.body.visible, false, kind);
      assert.equal(stages.cards.mesh.visible, false, kind);
      stages.clear(made);
    }
  } finally {
    await stages.done();
    stages.dispose();
    group.traverse(mesh => { mesh.geometry?.dispose(); if (mesh.isInstancedMesh) mesh.dispose(); });
    material.dispose();
  }
});

test('달리는 광고: 트럭 셋에 하나와 모든 버스, 부서지거나 먼 차에는 없고, 차의 행렬을 그대로 따른다', () => {
  assert.deepEqual([0, 1, 2, 3].map(i => riderOf([-13, -1], i)), [1, 2, 3, 0]);
  const scene = new THREE.Scene(), map = new THREE.Group(), tile = new THREE.Group(), traffic = new THREE.Group(), paint = new THREE.MeshBasicMaterial();
  const cars = new THREE.InstancedMesh(new THREE.BoxGeometry(), paint, 9), buses = new THREE.InstancedMesh(new THREE.BoxGeometry(), paint, 4);
  scene.add(map.add(tile.add(traffic.add(cars, buses)))); traffic.userData.moving = true; cars.name = truckName; buses.name = busName; cars.userData.tile = buses.userData.tile = [1, 2]; tile.position.set(960, 0, 0); scene.updateMatrixWorld();
  for (let i = 0; i < 9; i++) cars.setMatrixAt(i, i === 3 ? new THREE.Matrix4().makeScale(0, 0, 0) : new THREE.Matrix4().makeRotationY(i).setPosition(i * 10, 2, 5));
  for (let i = 0; i < 4; i++) buses.setMatrixAt(i, i === 1 ? new THREE.Matrix4().makeScale(0, 0, 0) : new THREE.Matrix4().makeRotationY(i).setPosition(i * 40, 1, 90));
  for (const mesh of [cars, buses]) Object.assign(mesh.userData, { places: mesh.instanceMatrix.array.slice(), ads: adStages(mesh.count) });
  const cards = streetBoxes('Impostor movingCar', { moving: true, room: 128 }), camera = new THREE.PerspectiveCamera(44, 1440 / 663, .5, 9500);
  const see = (x, seconds) => { camera.position.set(x, 3, 0); camera.lookAt(x + 10, 3, 0); camera.updateMatrixWorld(); riders.update(camera, seconds); cards.send(); };
  measurePixels(663);
  const riders = movingAds({ scene, cards, material: paint, body: paint, lamps: { truck: 0, bus: 1 } }), [boxes, screens] = riders.group.children, children = scene.children.length;
  riders.look(); see(960, 1);
  assert.deepEqual(riders.drawn, { trucks: 2, buses: 3 }); // 트럭 0번과 6번(3번은 부서진 차), 버스 0·2·3번.
  assert.equal(boxes.count, 2); assert.equal(screens.count, 5);
  const here = new THREE.Matrix4(), face = new THREE.Matrix4(); boxes.getMatrixAt(1, here); screens.getMatrixAt(1, face);
  assert.ok(new THREE.Vector3().setFromMatrixPosition(here).distanceTo(new THREE.Vector3(1020, 2, 5)) < 1e-3);
  assert.ok(new THREE.Vector3().setFromMatrixPosition(face).distanceTo(new THREE.Vector3(adTruck.middle[0], adTruck.middle[1], 0).applyMatrix4(here)) < 1e-3);
  assert.ok(Math.abs(new THREE.Vector3().setFromMatrixScale(face).x - adTruck.panel[0]) < 1e-3);
  screens.getMatrixAt(4, face); here.makeRotationY(3).setPosition(960 + 120, 1, 90);
  assert.ok(new THREE.Vector3().setFromMatrixPosition(face).distanceTo(new THREE.Vector3(adBus.middle[0], adBus.middle[1], 0).applyMatrix4(here)) < 1e-3);
  assert.deepEqual(new THREE.Vector3().setFromMatrixScale(face).toArray().map(value => +value.toFixed(2)), [8, 2, adBus.wide]);
  // 같은 조각의 두 번째 트럭과 두 번째 버스에는 아르고스 문안 전체를 판 가운데에 맞춘다.
  const { aPanel, aFit } = screens.geometry.attributes;
  const picture = (id, shape) => pictureOf(id, formatNames.indexOf(shape));
  assert.deepEqual([0, 2, 4].map(i => aPanel.getX(i)), [picture(1, 'board'), picture(1, 'side'), picture(0, 'side')]);
  for (const [i, kind, ratio] of [[1, 'screen', 2 / (16 / 9)], [3, 'banner', 4 / 3]]) {
    const number = aPanel.getX(i);
    assert.ok(number >= argosPictureOf(kind, 0) && number <= argosPictureOf(kind, 15));
    assert.deepEqual([...aFit.array.slice(i * 4, i * 4 + 4)], [...Float32Array.of(ratio, (1 - ratio) / 2, 1, 0)]);
  }
  assert.deepEqual([aPanel.getY(0), aPanel.getW(0), aPanel.getY(2), aPanel.getW(2), aFit.getX(2), aFit.getZ(2)], [0, 1, 1, 0, 1, 1]);
  // 같은 차가 그대로 있으면 그림 번호를 다시 올리지 않는다.
  const { version } = aPanel; see(960, 2); assert.equal(aPanel.version, version); assert.equal(cards.mesh.count, 0);
  for (const mesh of [boxes, screens]) { assert.equal(mesh.frustumCulled, true); assert.ok(mesh.boundingSphere.radius < 120 && mesh.boundingSphere.containsPoint(new THREE.Vector3(1020, 2, 5))); }
  // 19화소보다 작아지면 0.25초 동안 상자가 나타난 뒤에 모형을 뺀다. 2.92m 트럭 화면은 126m, 8m 버스 옆면은 345m에서 바뀐다.
  see(800, 3); assert.deepEqual(riders.drawn, { trucks: 2, buses: 3 }); assert.equal(cards.mesh.count, 2);
  see(800, 3.1); assert.equal(riders.drawn.trucks, 2); assert.ok(cards.mesh.geometry.attributes.lodDither.array.subarray(0, 2).every(value => value > 1.3 && value < 1.5));
  see(800, 3.3); assert.deepEqual(riders.drawn, { trucks: 0, buses: 3 }); assert.equal(boxes.visible, false); assert.equal(cards.mesh.count, 2);
  // 6화소보다 작으면 그리지 않는다. 그리지 않는 차는 자리의 크기가 0이라 광고도 없다.
  see(500, 5); see(500, 6); assert.deepEqual(riders.drawn, { trucks: 0, buses: 0 }); assert.equal(screens.visible, false); assert.equal(cards.mesh.count, 3);
  buses.userData.places.fill(0); see(500, 7); assert.equal(cards.mesh.count, 0);
  assert.equal(scene.children.length, children);
  assert.ok((truckBox().index.count + truckScreens().index.count) / 3 <= 100);
  // 두 화면 모두 바깥을 본다. 버스 옆면의 광고는 차체 안에 있고 앞문을 가리지 않는다.
  const { normal, position } = truckScreens().attributes; for (let i = 0; i < 8; i++) assert.ok(normal.getZ(i) * position.getZ(i) > 0);
  assert.ok(adBus.middle[0] + adBus.panel[0] / 2 < 4.4 && adBus.middle[0] - adBus.panel[0] / 2 > -busSize.half && adBus.middle[1] + adBus.panel[1] / 2 < 3.1);
  assert.equal(riders.group.userData.enemy, undefined);
});

test('공용 높이 규칙은 지표·수면 위 높이를 20% 낮추고, 지붕 위에서는 기체와 천의 간격을 지킨다', () => {
  const hull = { below: 2.18, halfWidth: 5.51, nose: 2.6, tail: 4.95 };
  const water = 9;
  assert.equal(adFlightAltitude(water, 69), 57);
  for (const [kind, spec] of Object.entries(craft)) {
    const expected = kind === 'duster' ? 52 : 48;
    assert.equal(adFlightFloor(spec, 0, -Infinity, 25), expected);
    assert.equal(adFlightFloor(spec, water, -Infinity, 25), water + expected);
  }
  const spec = craft.duster, clearance = adFlightClearance(spec, hull, bannerPanel[1]);
  assert.ok(clearance > 27 && clearance < 29);
  assert.equal(adFlightFloor(spec, water, 70, clearance), 70 + clearance);

  const flight = makeFlight(spec);
  flight.launch({ px: 0, pz: 0, dx: 1, dz: 0, fx: 0, fz: -1, reach: 0 }, 52);
  const at = [flight.x, flight.y, flight.z];
  assert.equal(hasAdFlightRoom(flight, at, hull, () => water, hull.tail, bannerPanel), true);
  // 짧은 기체 가운데와 현수막 양끝에만 걸치는 지붕도 찾는다.
  const underCraft = x => Math.abs(x) < 2 ? 49 : water;
  assert.equal(hasAdFlightRoom(flight, at, hull, underCraft, hull.tail, bannerPanel), false);
  const front = -(hull.tail + flight.tow.span), rear = front - bannerPanel[0];
  const limit = flight.y - flight.tow.drop - bannerPanel[1] / 2 - 5;
  for (const end of [front, rear]) {
    const surface = height => x => Math.abs(x - end) < .25 ? height : water;
    assert.equal(hasAdFlightRoom(flight, at, hull, surface(limit - .01), hull.tail, bannerPanel), true);
    assert.equal(hasAdFlightRoom(flight, at, hull, surface(limit + .01), hull.tail, bannerPanel), false);
  }
});

test('경로 높이를 Float32로 저장해도 30m 지붕과 끄는 현수막 사이에 5m가 남는다', () => {
  const line = { px: 0, pz: 0, dx: 1, dz: 0, fx: 0, fz: -1, reach: 0 };
  const bytes = readFileSync(new URL('../public/ads/sky-models.bin', import.meta.url));
  const { models } = readSkyModels(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const [left, below, nose, right, , tail] = models.transport.lods[0].bounds;
  const hulls = {
    transport: { below: -below, halfWidth: Math.max(-left, right), nose: -nose, tail },
    duster: { below: pawnee.height, halfWidth: pawnee.span / 2, nose: -pawnee.nose, tail: pawnee.tail },
  };
  const roof = 30, at = new Float32Array(3), ends = new Float32Array(6);
  for (const [kind, hull] of Object.entries(hulls)) {
    const spec = craft[kind], clearance = adFlightClearance(spec, hull, bannerPanel[1]);
    const flight = makeFlight(spec), banner = towedBanner({ sheets: null, size: bannerPanel });
    flight.launch(line, adFlightFloor(spec, 0, roof, clearance));
    flight.shown(at);
    assert.ok(hasAdFlightRoom(flight, at, hull, () => roof, hull.tail, bannerPanel), kind);
    banner.ends(flight, hull.tail, ends);
    assert.ok(Math.min(ends[1], ends[4]) - bannerPanel[1] / 2 - roof >= 5, kind);
    assert.equal(adFlightFloor(spec, 0, -Infinity, clearance), .8 * spec.least, kind);
    banner.dispose();
  }
});

test('수평 비행에서 기체와 현수막이 각각 20% 내려가고 견인줄은 76m다', () => {
  const line = { px: 0, pz: 0, dx: 1, dz: 0, fx: 0, fz: -1, reach: 0 };
  const cases = [
    { kind: 'transport', previousHeight: 60, previousBanner: 47.5316769702 },
    { kind: 'duster', previousHeight: 65, previousBanner: 44.8033775715 },
  ];
  for (const { kind, previousHeight, previousBanner } of cases) {
    const flight = makeFlight(craft[kind]), { span, drop } = flight.tow;
    const banner = towedBanner({ sheets: null, size: bannerPanel });
    const tail = 5, centre = new Float32Array(6), hook = new THREE.Vector3(-tail, previousHeight * .8, 0);
    flight.launch(line, adFlightAltitude(0, previousHeight));
    banner.lay(flight, tail, 0, hook);
    banner.ends(flight, tail, centre);
    assert.ok(Math.abs(flight.y - previousHeight * .8) < 1e-8, kind);
    assert.ok(Math.abs(centre[1] - previousBanner * .8) < 1e-5, kind);
    assert.ok(Math.abs(centre[4] - previousBanner * .8) < 1e-5, kind);
    assert.ok(Math.abs(Math.hypot(span, drop) - tow.line) < 1e-8, kind);
    assert.ok(Math.abs(Math.hypot(centre[0] - hook.x, centre[1] - hook.y) - tow.line) < 1e-5, kind);
    banner.dispose();
  }
});

test('광고비행기와 비행선은 길 앞의 높은 건물을 미리 넘고, 새 선이 위험하면 그대로 간다', () => {
  // 300m 탑 여섯이 카메라 둘레에 서 있다.
  const towers = Array.from({ length: 6 }, (_, i) => [Math.cos(i) * (180 + i * 90), Math.sin(i * 1.7) * (180 + i * 90)]);
  const roof = (x, z) => towers.some(([a, b]) => Math.abs(x - a) < 18 && Math.abs(z - b) < 18) ? 300 : -Infinity;
  for (const kind of ['transport', 'airship', 'duster']) for (let n = 0; n < 12; n++) {
    const spec = craft[kind], floor = heightMemory((x, z) => Math.max(spec.least, roof(x, z) + spec.clear)), flight = makeFlight(spec), a = n * .52;
    const from = { x: 0, y: 12, z: 0, fx: Math.cos(a), fz: Math.sin(a) }, heightAt = (range, top) => 12 + range * (top ? .5 : .25), reachAt = range => range * .6 + 140;
    let turn = 0;
    while (!launchAcross(flight, turn++, from, heightAt, reachAt, floor, 118)) assert.ok(turn < 24, '띄우지 못했다');
    for (let i = 0; i < 60 * 400 && flight.phase !== 'leave'; i++) {
      if (i % 30 === 0) { from.fx = Math.cos(a + i / 3600); from.fz = Math.sin(a + i / 3600); flight.goalY = Math.max(aimAgain(flight, from, reachAt, floor, 118), heightAt(flight.range, false)); }
      flight.step(1 / 60 + 1e-9);
      assert.ok(flight.y - 5 > roof(flight.x, flight.z), `${kind} ${n} ${i}: 높이 ${flight.y}`);
    }
    assert.equal(flight.phase, 'leave');
  }
});

test('하늘 광고 조절기: 세 매체를 번갈아 띄우고, 나는 동안 장면에 물체를 더하지 않으며, 표적으로 쓰일 이름이 없다', async t => {
  const saved = { fetch: globalThis.fetch, document: globalThis.document };
  t.after(() => Object.assign(globalThis, saved));
  const file = readFileSync(new URL('../public/ads/sky-models.bin', import.meta.url));
  globalThis.fetch = async () => new Response(file);
  globalThis.document = { visibilityState: 'visible', hasFocus: () => true };
  const { airshipSkin, prepareSkyAds } = await import('./ads/sky.js');
  const measured = [], id = { measure: async (panels, count) => { measured.push([count, ...panels[0].size, panels[0].matrix.determinant()]); return [{ screenShare: .02, creativeShare: 1, angleDegrees: 10 }]; } };
  const scene = new THREE.Scene(), roofs = [];
  const sky = await prepareSkyAds({ renderer: { ...cardRenderer(), capabilities: { getMaxAnisotropy: () => 8 } }, scene, base: '/', sheets: null, id, world: { film: { picture: { height: 1080 } }, roadAt: () => 3, topAt: (x, z) => { roofs.push(x); return -Infinity; } } });
  const camera = new THREE.PerspectiveCamera(57, .46, .8, 9500);
  camera.position.set(0, 14, 0); camera.lookAt(0, 10, -30); camera.updateMatrixWorld();
  const count = () => { let n = 0; scene.traverse(() => n++); return n; }, before = count(), kinds = new Set(), banked = new Set(), passes = [];
  for (let now = 1000, i = 0; i < 60 * 400; i++, now += 1000 / 60) {
    sky.update(now, camera);
    const { flying } = sky;
    if (!flying) continue;
    kinds.add(flying.kind);
    if (passes.at(-1)?.token !== flying.token) {
      passes.push({ token: flying.token, who: flying.advertiser });
      assert.equal(flying.creative !== null, flying.advertiser === 'argos');
      if (flying.kind === 'airship') {
        const panel = scene.getObjectByName('Sky ad airship panel');
        const ratio = flying.creative === null ? formats.banner : 3;
        assert.ok(Math.abs(panel.geometry.attributes.aFit.getZ(0) - ratio / 2.6) < 1e-6);
      }
    }
    if (Math.abs(flying.bank) > .2) banked.add(flying.kind);
    assert.ok(flying.at.every(Number.isFinite) && flying.at[1] >= 3 + .8 * craft[flying.kind].least - 1e-3, flying.kind + ' ' + flying.at);
    if (i === 9000) { const at = flying.at.join(); sky.update(now, camera, true); assert.equal(sky.flying.at.join(), at, '멈춘 동안에는 날지 않는다'); }
    if (i % 120 === 0) { sky.measure(now, camera, {}); await null; await null; }
  }
  assert.deepEqual([...kinds].sort(), ['airship', 'duster', 'transport']);
  assert.deepEqual([...banked].sort(), ['duster', 'transport']);
  assert.equal(count(), before);
  // 한 번 지나갈 때마다 다음 광고주로 바뀐다.
  assert.ok(passes.length >= 5, String(passes.length));
  passes.forEach(({ who }, i) => assert.equal(who, advertisers[i % 4].id));
  assert.ok(measured.length > 5 && measured.every(([n, , , size]) => n === 1 && Math.abs(size - 1) < 1e-6));
  assert.ok(roofs.length > 0);
  scene.traverse(object => { assert.equal(object.userData.enemy, undefined); });
  for (let i = 0, now = 1000 + 60 * 400 * (1000 / 60); i < 60 * 30 && (!sky.flying || sky.flying.kind === 'airship'); i++, now += 1000 / 60) sky.update(now, camera);
  assert.ok(sky.flying && sky.flying.kind !== 'airship');
  const banner = scene.getObjectByName('Sky ad banner').parent, far = camera.clone();
  assert.equal(banner.visible, true);
  far.position.set(6722, 14, 0); far.lookAt(6722, 10, -30); far.updateMatrixWorld();
  sky.update(9e5, far, true);
  assert.equal(banner.visible, false);
  sky.update(9e5, camera, true);
  assert.equal(banner.visible, true);
  sky.hide();
  assert.equal(sky.flying, null);
  sky.dispose();
  assert.equal(scene.children.length, 0);
  // 비행선 판(2.6:1)에는 3:1 그림을 자르지 않고 넣고 남는 위아래는 가장자리 색이 채운다.
  const { face, paint, number } = airshipSkin(null), shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  paint.onBeforeCompile(shader);
  const [fx, ax, fy, ay] = face.attributes.aFit.array, tall = formats.banner / 2.6;
  assert.ok(fx === 1 && ax === 0 && Math.abs(fy - tall) < 1e-6 && Math.abs(ay - (.5 - .5 * tall)) < 1e-6);
  assert.deepEqual([shader.uniforms.adForm.value, shader.uniforms.adGlow.value.x, paint.roughness], [forms.flat, .25, .7]);
  number.value = 3; assert.equal(shader.uniforms.adNumber.value, 3);
});

test('하늘 광고의 투영: 전투와 일반모드 카메라에서 광고가 실제로 화면에 들고, 안전 높이가 화면 밖인 각도에서는 띄우지 않는다', async t => {
  const saved = { fetch: globalThis.fetch, document: globalThis.document };
  t.after(() => Object.assign(globalThis, saved));
  const file = readFileSync(new URL('../public/ads/sky-models.bin', import.meta.url));
  globalThis.fetch = async () => new Response(file);
  globalThis.document = { visibilityState: 'visible', hasFocus: () => true };
  const { prepareSkyAds } = await import('./ads/sky.js');
  let answer;
  const measured = [], log = { entries: measured, record: entry => measured.push(entry) }, id = { measure: () => new Promise(resolve => { answer = resolve; }) };
  // 땅은 0m, 지붕은 모두 30m다.
  const sky = await prepareSkyAds({ renderer: { ...cardRenderer(), capabilities: { getMaxAnisotropy: () => 8 } }, scene: new THREE.Scene(), base: '/', sheets: null, id, log, world: { film: { picture: { height: 663 } }, roadAt: () => 0, topAt: () => 30 } });
  const target = new THREE.Vector3(0, 2, 0), point = new THREE.Vector3();
  const eye = (fov, distance, pitch) => {
    const camera = new THREE.PerspectiveCamera(fov, 1440 / 663, .5, 9500);
    orbit(camera.position, target, .4, pitch, distance, () => 0);
    camera.lookAt(target); camera.updateMatrixWorld();
    return camera;
  };
  let now = 1000;
  /** `seconds` 동안 날리고 광고의 가운데가 화면 안에 든 매체를 모은다. */
  function fly(camera, seconds) {
    const seen = new Set();
    for (let i = 0; i < seconds * 30; i++, now += 1000 / 30) {
      sky.update(now, camera);
      const { flying } = sky;
      if (!flying) continue;
      assert.ok(flying.at[1] >= .8 * craft[flying.kind].least - 1e-3, `${flying.kind} ${flying.at}`);
      point.fromArray(flying.at);
      if (flying.kind !== 'airship') point.y -= adTowGeometry(craft[flying.kind]).drop;
      point.project(camera);
      if (Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && Math.abs(point.z) < 1) seen.add(flying.kind);
    }
    return [...seen].sort();
  }
  const all = ['airship', 'duster', 'transport'];
  // 전투(세로 시야각 44°)는 눕힌 각도와 가장 멀리 물러난 기본 각도에서, 일반모드(47°)는 골목 구도에서 모두 보인다.
  for (const [fov, distance, pitch] of [[44, 34, .06], [44, 34, .12], [44, 34, .2], [44, 185, .12], [44, 185, .36], [47, 34, .2]]) {
    sky.hide();
    assert.deepEqual(fly(eye(fov, distance, pitch), 600), all, `${fov}° ${distance}m ${pitch}`);
  }
  // 전투의 첫 각도(34m, 0.36)에서는 띄우지 않고, 카메라를 눕히면 몇 초 안에 띄운다.
  sky.hide();
  fly(eye(44, 34, .36), 30);
  assert.equal(sky.flying, null);
  const low = eye(44, 34, .12);
  fly(low, 5);
  assert.ok(sky.flying);
  // 판정을 읽는 사이 매체를 거두면 늦게 온 답을 다음 매체에 세지 않는다.
  sky.measure(now, low, {});
  sky.hide();
  fly(low, 5);
  answer([{ screenShare: .5, creativeShare: 1, angleDegrees: 0 }]);
  await null; await null;
  assert.equal(sky.flying.share, 0);
  assert.equal(measured.length, 0);
  sky.dispose();
});

test('자리 자료가 없는 도시: 서울 자리 파일을 받지 않고 달리는 트럭의 광고만 그린다', async t => {
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('자리 파일을 받았다'); });
  const scene = new THREE.Scene(), map = new THREE.Group(), tile = new THREE.Group(), traffic = new THREE.Group(), cars = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 6);
  scene.add(map.add(tile.add(traffic.add(cars)))); traffic.userData.moving = true; cars.name = truckName;
  for (let i = 0; i < 6; i++) cars.setMatrixAt(i, new THREE.Matrix4().makeRotationY(i).setPosition(i * 8, 1, -40));
  Object.assign(cars.userData, { tile: [0, 0], places: cars.instanceMatrix.array, ads: adStages(6) }); scene.updateMatrixWorld();
  const ground = await prepareGroundAds({ renderer: {}, scene, base: '/', world: { frame: { middle: () => [0, 0] }, subjectsAt: () => ({ offset: [0, 0], subjects: [] }) }, sheets: null, places: false, id: { measure: async () => [] }, log: { entries: [] } });
  const camera = new THREE.PerspectiveCamera(47, 1440 / 663, .8, 9500);
  camera.position.set(10, 6, 0); camera.lookAt(10, 1, -40); camera.updateMatrixWorld();
  ground.update(1000, camera);
  assert.equal(ground.sites, 0);
  assert.equal(ground.drawn.panels, 0);
  assert.equal(ground.drawn.trucks, 2);
  ground.changeMode(); ground.update(2000, camera);
  assert.equal(ground.drawn.trucks, 2);
  // 첫 화면의 비행에서는 광고 묶음을 모두 숨기고, 지도로 돌아온 첫 그림에서 다시 보인다.
  const shown = () => ['Ground ads', 'Ad traffic'].map(name => scene.getObjectByName(name).visible);
  ground.rest();
  assert.deepEqual(shown(), [false, false]);
  ground.update(3000, camera);
  assert.deepEqual(shown(), [true, true]);
  assert.equal(ground.drawn.trucks, 2);
  ground.dispose();
});

test('첫 화면의 비행이 시작되면 광고를 거둔 뒤에 첫 그림을 그린다', () => {
  const enter = readFileSync(new URL('./world-real/map/flight-entry.js', import.meta.url), 'utf8').match(/async enter\(\) \{[\s\S]*?\n    \},/)[0];
  assert.ok(enter.indexOf('boards.rest();') > 0 && enter.indexOf('boards.rest();') < enter.indexOf('await firstPicture('));
  assert.match(readFileSync(new URL('./world-real/map.js', import.meta.url), 'utf8'), /flightEntry\(\{[^}]*\bboards\b/);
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

test('서울 전체와 을지로3가 출발지의 아르고스 판은 원본 규격과 문안을 갖는다', t => {
  const places = JSON.parse(readFileSync(new URL('./battle/argos-places.json', import.meta.url), 'utf8'));
  const { coords, radiusM } = places.find(place => place.id === 'euljiro_3ga');
  const frame = tileFrame(seoulIndex, Object.keys(seoulIndex.regions)[0]), [x, z] = frame.point(coords.lng, coords.lat);
  const pick = groundArt(), around = new Set(), kinds = new Set(), wraps = new Map();
  let total = 0, near = 0, outsideStops = 0;
  for (const site of sites) {
    const { layer, variant } = pick(site);
    if (layer !== argosAdvertiser) continue;
    const kind = argosKindOf(wholeAspect(site)), art = argosVariants[variant];
    assert.ok(art && argosKinds.includes(kind), site.id);
    if (site.share) {
      const prior = wraps.get(site.source);
      if (prior) assert.deepEqual([kind, variant], prior);
      wraps.set(site.source, [kind, variant]);
    }
    kinds.add(site.kind);
    total++;
    const [mx, mz] = frame.middle(site.tile);
    if (Math.hypot(mx + site.at[0] - x, mz + site.at[2] - z) <= radiusM) {
      near++;
      around.add(art.id);
      if (site.kind !== 'shelter') outsideStops++;
    }
  }
  t.diagnostic(`서울 ${total}면, ${kinds.size}종, 감싼 전광판 ${wraps.size}개. 출발지 반경 ${radiusM}m에 ${near}면, 정류장 제외 ${outsideStops}면, 문안 ${around.size}종`);
  assert.ok(outsideStops > 0 && wraps.size > 0);
});

test('지상 광고판 자리: 서울 조각 전체에 있고 근거 값과 소재 칸이 있으며 보는 자리는 판 앞쪽이다', () => {
  assert.equal(groundFile.city, 'seoul');
  const ids = new Set(), kinds = new Set(), count = {};
  for (const site of sites) {
    assert.ok(seoulIndex.tiles[site.tile], site.id + ' 조각');
    assert.ok(canonical[site.kind], site.id + ' 종류');
    assert.ok(bases[site.basis], site.id + ' 근거');
    assert.ok(site.source, site.id + ' 출처');
    assert.ok(Math.max(Math.abs(site.at[0]), Math.abs(site.at[2])) <= tileSize / 2 + 15, site.id + ' 조각 안(경계의 정류장과 건물 15m)');
    assert.ok(!ids.has(site.id));
    ids.add(site.id); kinds.add(site.kind); count[site.basis] = (count[site.basis] ?? 0) + 1;
    const pose = poseOf(site), up = pose[9];
    assert.equal(Boolean(site.bed), site.kind === 'plaza-cloth', site.id + ' 땅 높이');
    if (flat(site.kind)) { assert.ok(site.bed ? up > .99 && site.bed.length === 9 && Math.max(...site.bed.map(Math.abs)) < 1.5 : up === 1, site.id); continue; }
    assert.equal(up, 0, site.id + ' 판이 서 있다');
    assert.ok(Math.abs(site.slope) < .3 && (site.kind === 'shelter' || !site.slope), site.id + ' 기울기');
    assert.ok((site.view[0] - pose[12]) * pose[8] + (site.view[1] - pose[14]) * pose[10] > 0, site.id + ' 보는 자리');
  }
  assert.deepEqual([...kinds].sort(), Object.keys(canonical).sort());
  // 두 면 판의 뒷면은 앞 판 바로 다음 줄에 있고 같은 크기로 등을 맞댄다.
  for (let i = 0; i < sites.length; i++) {
    const { kind, at, facing, size } = sites[i], gap = backGap[kind];
    if (!gap) { if (isFace(kind)) assert.ok(isFace(sites[i - 1].kind) || kind.startsWith(sites[i - 1].kind), sites[i].id); continue; }
    const back = sites[i + 1];
    assert.equal(back.kind, kind + '-face', sites[i].id);
    assert.deepEqual(back.size, size);
    assert.ok(Math.abs(Math.hypot(back.at[0] - at[0], back.at[2] - at[2]) - gap) < .02 && Math.cos(back.facing - facing) < -.999, sites[i].id);
  }
  // 자료에 있는 자리와 규칙으로 정한 자리가 모두 있다.
  for (const basis of Object.keys(bases)) assert.ok(count[basis] > 0, basis);
  // 조각 셋 가운데 둘보다 많은 곳에 자리가 있다.
  assert.ok(new Set(sites.map(site => site.tile)).size > Object.keys(seoulIndex.tiles).length * .6);
  // 가장 붐비는 자리의 판이 한 번에 담는 수 안이다.
  const field = boardField(sites, middle, () => 0), ready = new Uint8Array(field.tileIds.length).fill(1), out = new Int32Array(most);
  for (let i = 0; i < sites.length; i += 5) { field.around(field.pose[i * 16 + 12], field.pose[i * 16 + 14], ready, out); assert.equal(field.over, 0, sites[i].id); }
  // 천은 64장까지 담는다.
  const spots = [];
  for (let i = 0; i < sites.length; i++) if (isCloth(sites[i].kind)) spots.push([field.pose[i * 16 + 12], field.pose[i * 16 + 14], reachOf(sites[i].size)]);
  for (const [x, z] of spots) assert.ok(spots.filter(([a, b, reach]) => Math.hypot(a - x, b - z) < Math.max(reach, 900)).length <= mostCloths);
});

test('큰 천: 종류마다 크기 범위, 외벽은 땅 위, 광장은 땅을 따라, 애드벌룬은 옥상 위 12m에서 줄을 축으로 기운다', () => {
  const by = Object.groupBy(sites, site => site.kind), { rule } = groundFile;
  for (const { size: [w, h], id } of by['wall-cloth']) assert.ok(w >= rule.clothLeast && w <= rule.cloth[0] && h <= rule.cloth[1] && h >= w * 1.39, id);
  for (const { size, slope, rise, id } of by['plaza-cloth']) assert.ok(rule.plaza.some(([w, h]) => w === size[0] && h === size[1]) && Math.hypot(slope, rise) <= rule.plazaSlope + .001, id);
  assert.ok(by['wall-cloth'].length > 300 && by['plaza-cloth'].length > 30 && by.balloon.length > 20 && by['blade-screen'].length > 200);
  assert.ok(by['roof-floor'].some(site => site.size[0] >= 24));
  const site = by.balloon[0], field = boardField([site], () => [0, 0], () => 0), long = site.size[1] / 2 + tether, foot = () => new THREE.Vector3(0, -long, 0).applyMatrix4(new THREE.Matrix4().fromArray(field.pose)), first = foot();
  let most = 0;
  for (let t = 0; t < 60; t += .1) {
    assert.equal(field.sway(0, t), true);
    const now = foot(); most = Math.max(most, Math.hypot(field.pose[4], field.pose[6]));
    assert.ok(Math.hypot(now.x - first.x, now.z - first.z) < .01 && Math.abs(now.y - first.y) < .01, String(t));
  }
  assert.ok(most > .02 && most < Math.sin(4 * Math.PI / 180));
  field.damage(0, 1000, () => 0);
  assert.equal(field.sway(0, 1), false);
});

test('확인된 전광판은 자료의 크기로, 백화점은 자리마다 하나, 규칙 전광판은 띄워 세운다', () => {
  const real = JSON.parse(readFileSync(new URL('../tools/ads/seoul-real-screens.json', import.meta.url), 'utf8'));
  for (const { basis, sources } of [...real.screens, ...real.stores.map(store => ({ basis: 'store', ...store }))]) { assert.ok(bases[basis]); assert.ok(sources.every(source => source.startsWith('http'))); }
  // 매체 소개 글은 옮기지 않는다. 위치·크기·출처 주소만 있다.
  for (const screen of real.screens) assert.deepEqual(Object.keys(screen).filter(key => !['id', 'address', 'point', 'type', 'size', 'basis', 'sources', 'wrap', 'model', 'bottom', 'faces', 'count', ...(screen.basis === 'place' ? ['name'] : [])].includes(key)), [], screen.id);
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
  // 여러 벽을 감싼 전광판의 조각은 옆 테두리가 없다. 판 폭을 벗어나는 것이 없어 꺾인 모서리에서 옆 조각의 글자를 가리지 않는다.
  const wrapped = new THREE.Box3();
  for (const { geometry } of boardPieces('wall-screen', [12, 6.75], true)) wrapped.union(new THREE.Box3().setFromBufferAttribute(geometry.attributes.position));
  assert.ok(Math.abs(wrapped.min.x + 6) < 1e-6 && Math.abs(wrapped.max.x - 6) < 1e-6 && wrapped.max.y > 3.375);
  assert.equal(bodyGeometry('wall-screen').attributes.position.count - bodyGeometry('wall-screen', true).attributes.position.count, 72);
});

test('지상 광고판 그리기: 종류마다 몸체 묶음 하나, 가장 붐비는 자리의 삼각형, 그림은 비율을 지켜 넣는다', () => {
  const triangles = {};
  for (const kind of new Set(Object.keys(canonical).map(bodyOf))) triangles[kind] = (bodyGeometry(kind)?.attributes.position.count ?? 0) / 3;
  assert.equal(triangles.shelter, 0);
  assert.ok(Object.values(triangles).filter(Boolean).length <= 9, JSON.stringify(triangles));
  // 광고 면 하나에 270개까지다. 두 면 판과 앞뒤로 읽히는 애드벌룬은 두 면이 몸체 하나를 나눠 쓴다.
  for (const [kind, count] of Object.entries(triangles)) assert.ok(count / (backGap[kind] || kind === 'balloon' ? 2 : 1) <= 270, kind + ' ' + count);
  // 광고 면 재질은 표준 재질의 네 곳을 바꾼다. 셰이더에 그 자리가 없으면 그림이 나오지 않는다.
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  panelMaterial(null).onBeforeCompile(shader);
  assert.match(shader.vertexShader, /vArt = vec3/u);
  for (const line of [/adPicture\(vec2\(gl_FrontFacing \? vArt\.x : vTurn - vArt\.x, vArt\.y\), vArt\.z\)/u, /textureGrad\(adSheets/u, /roughnessFactor = mix/u, /totalEmissiveRadiance \*= adArt/u, /directDiffuse \*= mix\(0\.2, 1\., vLamp\.z \* vLamp\.y\)/u]) assert.match(shader.fragmentShader, line);
  // 천의 재질은 같은 셰이더에서 꼭짓점을 휘는 길로 간다. 뒷면에서는 그림의 좌우를 바꾼다.
  const cloth = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }, fabric = panelMaterial(null, true);
  fabric.onBeforeCompile(cloth);
  for (const text of ['adHere.z += hangHere', 'attribute vec3 aBed0', 'vTurn = aFit.x + 2. * aFit.y']) assert.ok(cloth.vertexShader.includes(text), text);
  assert.deepEqual([shader.uniforms.adForm.value, cloth.uniforms.adForm.value], [forms.flat, forms.hung]);
  assert.equal(fabric.side, THREE.DoubleSide);
  // 꼭짓점 셰이더가 쓰는 자리마다의 값이 WebGL 최소 한도(16) 안이다: 위치·법선·그림 좌표, 인스턴스 행렬 4, 천 4, 그림 2, 옅어짐 1.
  assert.equal(clothGeometry().index.count / 3, 384);
  const nearest = aspect => formatNames[nearestFormat(aspect)];
  for (const name of formatNames) assert.equal(nearest(formats[name]), name);
  assert.deepEqual([nearest(.6), nearest(2.6), nearest(77 / 21), nearest(.4)], ['shelter', 'banner', 'side', 'column']);
  // 세로로 긴 판에는 세로 규격만 건다.
  for (let aspect = .1; aspect < 1; aspect += .01) assert.ok(formats[nearest(aspect)] < 1, String(aspect));
  // 그림은 자르지 않는다. 비율이 다르면 다 보이게 넣고 남는 곳을 가장자리 색이 채운다.
  assert.deepEqual([fitOf(2, 2), fitOf(4, 2), fitOf(1, 2), fitOf(2.5, 2)], [[1, 1], [2, 1], [1, 2], [1.25, 1]]);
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

test('지상 광고판 빛·판정 거리: 밤에 더 밝고, 정면 1.5%를 채우는 거리', () => {
  // 밤에도 흰색은 1 아래다. 넘으면 번짐이 바탕을 덮어 글자가 묻힌다.
  for (const [name, [day, night]] of Object.entries(glow)) assert.ok(night > day && night < 1, name);
  assert.deepEqual(['wall-screen', 'blade-screen', 'media-pole', 'pole-board', 'wall-cloth', 'shelter'].map(kind => Object.keys(glow)[lampOf(kind)]), ['screen', 'screen', 'screen', 'board', 'column', 'shelter']);
  const camera = new THREE.PerspectiveCamera(57, 390 / 574, .8, 9500);
  assert.ok(Math.abs(farthestCounted([12, 6.75], camera) - 82) < 2);
  assert.ok(Math.abs(farthestCounted([.98, 1.6], camera) - 11.4) < .5);
});

test('강남대로 미디어폴: 세 면 기둥의 인도 쪽 두 면에 9:16 광고, 18기·36면이 120° 벌어져 선다', () => {
  const names = kind => boardPieces(kind, [1.35, 2.4]).map(item => item.piece);
  for (const piece of ['panel', 'frame', 'cabinet', 'plinth']) assert.ok(names('media-pole').includes(piece), piece);
  assert.deepEqual(names('media-pole-face').sort(), ['frame', 'frame', 'frame', 'frame', 'panel'].sort());
  assert.equal(formatNames[nearestFormat(1.35 / 2.4)], 'pole');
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
