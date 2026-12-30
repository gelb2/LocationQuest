// 정본: [공용 지도와 두 모드](../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
// 지도 화면(game-map/src/world-real/map.js)을 구역 지도, 서울 탐색, 첫 비행, 바로 연 전투로 열어 투입·돌아오기·재출격·무장고를 돌리고, 부른 차례를 적는다.
// 다시 적기: node verification/map-page/record.mjs   모두 보기: MAP_PAGE_ALL=1 node verification/map-page/record.mjs /dev/stdout
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { clock, faults, lost, openPage, page, plain, said, say, spy, tick, until, wait } from './stage.mjs';

const { index } = await import('../../game-map/tools/battle-starts.mjs');
const { tileFrame } = await import('../../game-map/src/mapped/tile-index.js');
const { stopSubjects } = await import('../../game-map/src/world-real/bus-stops.js');
const { makeMappedWorld } = await import('../../game-map/src/world-real/map.js');
const rule = await import('../../game-map/src/world-real/camera/explore-zoom.js');
const { billboards } = await import('../../game-map/src/world-real/map/billboards.js');
const { mapMarks, tourEditor, exploreView } = await import('../../game-map/src/world-real/map/explore-tools.js');
// 게임모드를 지도에서 뗀 뒤에는 이 묶음이 지도의 창구에 들어간다.
const guest = await import('../../game-map/src/battle/on-map/index.js').catch(() => undefined);

const roller = seed => { let a = seed * 0x9E3779B1 | 0; return () => { a = a + 0x6D2B79F5 | 0; let v = Math.imul(a ^ a >>> 15, 1 | a); v = v + Math.imul(v ^ v >>> 7, 61 | v) ^ v; return ((v ^ v >>> 14) >>> 0) / 4294967296; }; };
const hash = lines => createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 12);
const { kit } = page, region = 'jung', all = Boolean(process.env.MAP_PAGE_ALL);
const ground = (x, z) => Math.sin(x / 90) * 4 + z / 400, roof = (x, z) => Math.abs(x % 60) < 14 && Math.abs(z % 60) < 14 ? 12 + Math.abs(Math.round(x / 60) * 7 + Math.round(z / 60) * 5) % 90 : -Infinity;

function world(tiled, sight) {
  const frame = tileFrame(index, region), tiles = new Map(), scene = new THREE.Scene(), near = (x, z, n = 3) => frame.around(x, z, 900).map(tile => tile.id).filter(id => index.tiles[id]).slice(0, n);
  const tileFor = id => { if (!tiles.has(id)) tiles.set(id, { id, offset: frame.middle(id), flightWarmed: false, since: clock.now }); return tiles.get(id); };
  let grown = 0;
  // 시선을 재는 도구가 맞힐 것: 판 하나, 그냥 잴 수 없는 묶음 하나, 유리 하나.
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial()), glass = new THREE.Mesh(wall.geometry, new THREE.MeshBasicMaterial({ transparent: true })), batch = new THREE.BatchedMesh(3, 100, 200, new THREE.MeshBasicMaterial());
  wall.name = '벽'; wall.position.set(200, 200, 0); glass.position.set(200, 200, 30); const part = batch.addGeometry(new THREE.BoxGeometry(4, 4, 4));
  for (const x of [300, 340]) batch.setMatrixAt(batch.addInstance(part), new THREE.Matrix4().makeTranslation(x, 200, 0));
  batch.raycast = () => { throw new Error('잴 수 없음'); }; batch.name = '묶음'; scene.add(wall, glass, batch); scene.updateMatrixWorld(true);
  const stop = { id: 'stop', name: '정류장', number: '21', point: [-140, -90], toRoad: [1, 0], roofed: true, seed: 3 };
  const subjects = stopSubjects([stop]);
  const film = spy('필름', { picture: { depthTexture: '깊이' }, render() { say('그림자', sight.renderer?.shadowMap.needsUpdate); clock.now += clock.renderMs; }, warmTarget: () => spy('밑그림') });
  let spot;
  return spy('지도', {
    // 비행 중에 내려앉을 자리. 네 조각이 늘 준비돼 있다.
    openTiles: () => near(...(sight.battleAt ?? [0, 0]), 4), standsWhole: id => Boolean(index.tiles[id]),
    aimLanding: point => { const ids = near(point.x, point.z, 4), [x, z] = frame.middle(ids[0] ?? frame.at(point.x, point.z)); return spot = { x, z, ids }; }, get landingSpot() { return spot; }, nextLandingTile: () => spot?.ids.find(id => !tiles.get(id)?.flightWarmed),
    receiveFlight: () => wait(25), growBattle: async (at, until) => { await wait(30); say('첫 시야 조각 멈춤', until.aborted); }, releaseBattleView: () => {}, prepareBattlePlans: () => wait(10),
    frame, scene, film, ground, sun: '해', roadPending: false, board: sight.board ? { center: new THREE.Vector3(3, 5, 8), base: { w: 620 } } : undefined, posts: [[4, 5]], walls: [[[0, 0], [9, 9]]], tops: new Map([['b1', 22]]), streetViews: { corner: { eye: [9, 8, 7], target: [1, 2, 3] } },
    roadAt: ground, travelAt: ground, wet: () => false, leafAt: () => -Infinity, topAt: (x, z) => sight.town ? 21 : roof(x, z), ownModels: () => [], subjects,
    subjectsAt: (x, z) => ({ subjects: tiled ? subjects.map(one => ({ ...one, point: [one.point[0] - frame.middle(frame.at(x, z))[0], one.point[1] - frame.middle(frame.at(x, z))[1]] })) : subjects, offset: frame.middle(frame.at(x, z)) }), compile: () => wait(5),
    update: () => { sight.steps = (sight.steps ?? 0) + 1; return sight.steps % 7 === 0; }, grow: () => { clock.now += clock.growMs; return ++grown % 9 !== 0; },
    opening: () => wait(20), receiveFar: () => wait(20), approach: focus => focus && frame.at(focus.x, focus.z), warmFlight: () => wait(30), launchReady: () => wait(40), settleMemory: () => wait(5),
    flightReady: id => { if (!id || !index.tiles[id]) return undefined; const tile = tileFor(id); return clock.now - tile.since > 60 ? tile : undefined; },
    nextFlightTile: () => [...tiles.values()].find(tile => !tile.flightWarmed)?.id, warmFlightTile: tile => wait(20).then(() => { tile.flightWarmed = true; }),
    nextFlightPart: () => clock.now % 5 < 1 ? wait(12) : undefined, reserveLandingView: focus => focus ? near(focus.x, focus.z) : undefined, reserveFlightView: points => points ? near(points[0].x, points[0].z, 2) : undefined,
    prepareBattle: async (at, reached) => { await wait(20); reached(.3); await wait(20); reached(.6); }, prepareBattleView: async (camera, target, prepare, next) => { await prepare(() => say('보는 곳 준비')); next?.(); return sight.miniMap ? tileFor(near(0, 0)[0]) : undefined; },
    warmBattleScene: async (camera, output, prepare, flight, next) => { await prepare(() => say('전투 장면 데움')); next?.(); }, prepareBattleDetails: () => wait(10), prepareExploreDetails: async (at, prepare) => { await prepare(() => say('탐색 세부')); return ['세부']; }, warmExplore: () => wait(10),
    redraw: key => key !== '없는 건물', buildingPoint: () => [12, 3, 40], buildingAt: () => 'b1', tileOf: () => near(0, 0)[0], buildings: () => ['b1'], timings: () => ({ ms: 3 }), count: () => ({ tiles: tiles.size }),
  });
}
function battle(sight, options) {
  const camera = new THREE.PerspectiveCamera(40, 1.7, .5, 4000), target = new THREE.Vector3(...[options.start.at[0], 3, options.start.at[1]]), tank = target.clone();
  camera.position.copy(target).add({ x: 9, y: 7, z: -12 }); camera.lookAt(target); camera.updateMatrixWorld();
  // 싸우는 동안 세 채까지 무너진다. 첫 화면으로 나가면 지도가 거두고, 이어서 투입하면 되살린다.
  let ruins = []; sight.ruins = () => ruins.length;
  const it = spy('전투', { camera, target, view: { tank }, redraw: false, held: false, trace: sight.trace ? spy('재기') : undefined, drawn: spy('그린 수'), armory: spy('무장고', { open: () => wait(80) }),
    get point() { return [target.x, target.z]; }, get recoveryStart() { return { at: [target.x, target.z] }; },
    position(start) { target.set(start.at[0], 3, start.at[1]); tank.copy(target); camera.position.copy(target).add({ x: -11, y: 6, z: 14 }); camera.lookAt(target); camera.updateMatrixWorld(); },
    step() { target.x += .2; tank.copy(target); camera.position.x += .2; camera.updateMatrixWorld(); if (ruins.length < 3) ruins.push('집' + ruins.length); },
    mend() { const left = ruins; ruins = []; return { ruins: left, rebuilt: left.length > 0 }; }, recall(left) { ruins = [...left]; }, prepareGpu: () => wait(20), prepareEntry: async seen => { await wait(10); seen?.('models', { done: 1 }); await wait(10); seen?.('effects', { done: 2 }); }, prepareMiniMap: () => wait(8), abortSortie: () => '중단' });
  return it;
}

const day = { day: 200, minute: 700 };
const kinds = {
  구역: { ring: true }, '구역 좁음': { ring: true, narrow: true, reduced: true, noRing: true }, 측정: { search: '?measure=1&still=1&street=corner', measure: true }, '측정 눈': { tiles: { battleReady: false }, search: '?measure=1&eye=1,2,3,40,5,6', measure: true },
  탐색: { tiles: { battleReady: true }, miniMap: true }, '탐색 광고': { tiles: { battleReady: true }, ads: true, trace: true }, '탐색 이어 봄': { tiles: { battleReady: true, view: { close: true, target: [30, 4, 50], offset: [20, 14, 30], zoom: 1 } }, reduced: true }, '탐색 핀': { tiles: { battleReady: true, at: [420, -300] }, mission: true }, '탐색 느림': { tiles: { battleReady: true }, slow: true }, '전투 없는 지도': { tiles: {} },
  편집: { tiles: { battleReady: true }, search: '?editor=1' }, 디오라마: { tiles: { battleReady: false }, board: true, search: '?azimuth=40' },
  비행: { tiles: { battleReady: true, flyover: true }, ads: true }, '비행 측정': { tiles: { battleReady: true, flyover: true }, search: '?measure=1&flight-minute=900', measure: true }, '비행만': { tiles: { battleReady: false, flyover: true } },
  '전투로 엶': { tiles: { battle: true, battleReady: true }, ads: true, trace: true }, '작전으로 엶': { tiles: { battle: true, battleReady: true, operation: true } }, '이어 엶': { tiles: { battle: true, battleReady: true, recovery: { region: 'mapo', start: { at: [40, 80], yaw: 1 } }, at: [90, 90] } }, '이어 봄': { tiles: { battleReady: true, recovery: { region }, at: [90, 90] } }, '부품 없이': { tiles: { battle: true, battleReady: true }, search: '?debug&parts=1' },
};
const operationAt = (x, z) => ({ origin: { id: 'o', name: '출발', at: [x + 900, z + 700] }, yaw: 1.2, plan: 'short', stops: [] });

async function session(kind, seed, each) {
  const set = kinds[kind], roll = roller(seed * 131 + kind.length), pick = list => list[Math.floor(roll() * list.length)], chance = part => roll() < part, sight = { miniMap: set.miniMap, trace: set.trace, board: set.board };
  clock.now = 1000; clock.id = 0; clock.renderMs = set.slow ? 22 : 3; clock.growMs = 1; clock.timers.clear(); clock.frames.clear(); faults.clear(); said.length = 0; lost.on = false; page.observers.length = 0; page.search = set.search ?? ''; page.reduced = set.reduced; page.window.hidden = false;
  kit.ads = Boolean(set.ads); sight.count = 0;
  kit.buildScene = async (renderer, data, options) => { sight.renderer = renderer; say('구역 장면', options.time, options.reflection); return world(false, sight); };
  kit.buildTileWorld = async (renderer, tiles, options) => { sight.renderer = renderer; say('조각 지도', tiles.region, tiles.start, Boolean(tiles.flyover), options.time, options.reflection); await wait(10); return world(true, sight); };
  kit.openBattle = async options => { say('전투 만듦', options.start, options.flight, options.initialLight?.full, options.models && '모형'); await options.prepare(() => say('전투 조립')); if (faults.get('전투 만듦')) { faults.delete('전투 만듦'); throw new Error('전투 만듦 고장'); } sight.count++; return battle(sight, options); };
  kit.prepareAds = async ({ slice }) => { await slice(() => say('광고 조립')); if (faults.get('광고')) { faults.delete('광고'); throw new Error('광고 고장'); } return spy('광고', { ground: { field: '광고 자리' } }); };
  let hands; kit.editor = ({ handlers }) => { hands = handlers; return spy('편집기'); };
  const stage = new kit.Element(), heard = []; for (const type of ['lq:graphics-lost', 'lq:frame-stalled']) stage.addEventListener(type, event => { heard.push(event.detail); say('알림 ' + type, event.detail?.error); });
  if (set.narrow) { stage.clientWidth = 390; stage.clientHeight = 780; }
  const landmarks = [{ id: 'gate', title: '숭례문', kind: '문화재', point: [40, 60], x: 40, z: 60 }, { id: 'stop', title: '정류장', kind: '버스정류장', point: [-140, -90], x: -140, z: -90, live: true }, { id: 'terminal', title: '터미널', point: [-80, 20], x: -80, z: 20 }, ...set.mission ? [{ id: 'mission', title: '첫 장소', point: [300, -200], x: 300, z: -200, live: true }] : []].map(place => ({ y: 5, baseY: 3, ...place }));
  const grid = { cols: 5, rows: 5, pitch: 150, origin: [-300, -300], heights: Array.from({ length: 25 }, (_, i) => i % 7) };
  const data = { manifest: { originWgs84: [126.99, 37.56], bounds: [-300, -300, 300, 300], origin: [198000, 551000], coordinates: { origin: [198000, 551000] } }, elevation: grid, places: { landmarks }, structures: { buildings: [{ id: 'b1', ring: [[10, 10], [40, 10], [40, 40], [10, 40]], holes: [], baseY: 3, heightM: 15 }] } };
  const halt = new AbortController(), tiles = set.tiles && { index, region, base: '/', city: { id: 'seoul' }, board: set.board, ...set.tiles, ...set.tiles.operation && { operation: operationAt(30, 40) } };
  const time = pick([day, 'day', { day: 200, minute: 1290 }, 'dusk']);
  const mode = tiles && guest?.battleOnMap;
  let map, made = said.length;
  const tell = (name, result = '') => {
    const lines = said.splice(0), counts = {};
    for (const line of lines) { const key = line.slice(0, line.indexOf('(')); counts[key] = (counts[key] ?? 0) + 1; }
    const camera = map && lookAt();
    each(`${kind} ${seed} · ${name} | ${result} | ${camera} | 부름 ${lines.length} ${hash(lines)} ${Object.entries(counts).map(([key, n]) => key + (n > 1 ? '×' + n : '')).join(' ')}`);
    if (all) for (const line of lines) each('    ' + line);
  };
  const call = (name, ...args) => { const own = name in map ? map : map.mode; return typeof own?.[name] === 'function' ? own[name](...args) : own?.[name]; };
  const lookAt = () => `비행 ${call('flyingOver')} 전투 ${Boolean(call('battleReady'))} 이어 ${plain(call('recoveryStart'))} 전차 ${plain(call('tankPoint'))} 봄 ${plain(map.looking())} ${plain(map.view())}`;
  const opening = makeMappedWorld(stage, data, () => {}, halt.signal, time, set.ring ? wait(200, set.noRing ? null : { tiles: 3 }) : undefined, tiles, { mode, rule, billboards, mapMarks, tourEditor, exploreView });
  if (seed === 3 && set.tiles) faults.set(set.ads && kind !== '전투로 엶' ? '광고' : pick(['지도.places', '필름.warmTarget', '지도.light', '전투 만듦']), 1);
  if (kind === '이어 엶' && seed === 2) faults.set('렌더러 놓음', 1);
  const opened = await until(opening, 900);
  map = opened.startsWith('끝') ? await opening : undefined;
  tell('엶', opened.replace(/\{.*(?= \d+장$)/s, '지도'));
  if (!map) { faults.clear(); return; }
  let inBattle = Boolean(set.tiles?.battle), flying = Boolean(set.tiles?.flyover), started = false;
  const ready = Boolean(set.tiles?.battleReady), cover = () => ({ close: () => say('가림막 닫음'), count: chance(.5) ? (...args) => say('가림막', ...args) : undefined, until: chance(.4) ? halt.signal : undefined });
  const run = async (count, gap) => { for (let i = 0; i < count; i++) await tick(gap ?? pick([16, 16, 16, 17, 34])); };
  const tryIt = async (work, most) => { try { return await until(work(), most); } catch (error) { return '바로 실패 ' + error.message; } };
  const drop = names => { if (seed % 2 === 0 && chance(.25)) { const name = pick(names); faults.set(name, 1); return ' 고장 ' + name; } return ''; };
  const wrecks = () => sight.ruins?.() ?? 0;
  /** 첫 화면의 메뉴를 띄운다. 전투 중이면 그 뒤에서 끝낸다. 차례는 mapped/home-screen.js 의 rest 와 change-mode.js 의 endBattle 이다. */
  const toMenu = () => {
    call('rest', true);
    if (inBattle) { inBattle = false; call('mix', false, .3); try { call('setBattle', false); } catch (error) { return '끝내다 실패 ' + error.message + ' '; } }
    Promise.resolve(call('soar')).then(on => say('메뉴 뒤 지도', on), error => say('메뉴 뒤 지도 실패', error));
    return '';
  };
  /** 메뉴에서 둘러보기를 누른다. 준비하지 못하면 덮은 것을 걷고 한 번 더 누른다. */
  const lookAround = async steps => {
    const press = () => tryIt(() => call('stageExplore', part => steps.push(plain(part))));
    let said = await press(); if (!said.startsWith('끝')) { call('hideMap', false); said += ' 다시 ' + await press(); }
    map.snapshot(); call('rest', false); return said;
  };
  const acts = {
    그냥: [() => true, () => run(pick([3, 20, 60]))], 오래: [() => true, () => run(140, 16)], 느려짐: [() => true, async () => { const kept = clock.renderMs; clock.renderMs = 26; await run(90, 30); clock.renderMs = kept; }],
    장소: [() => !flying && !inBattle, async () => { map.focus(pick(landmarks)); await run(2); map.detailView(); await run(pick([3, 90])); }], 처음으로: [() => !flying && !inBattle, async () => { map.reset(); await run(2); }],
    시각: [() => true, async () => { map.light(pick([day, 'night', { day: 20, minute: 400 }])); await run(3); }], 흐름: [() => true, async () => { for (let i = 0; i < 12; i++) { map.flow({ day: 200, minute: 600 + i * 3 }); await run(3); } await run(70); }],
    길: [() => !flying && !inBattle, async () => { map.route([[0, 0], [30, 30]]); map.zoom(1.4); await run(2); }], 동네: [() => Boolean(tiles) && !flying && !inBattle, async () => { map.moveTo(landmarks.slice(0, 1), [200, 150]); await run(4); }],
    '적고 되돌림': [() => !flying && !inBattle, async () => { const kept = map.view(); map.focus(landmarks[0]); map.restore(kept); await run(3); }],
    사진: [() => true, () => { map.snapshot(); }], 멈춤: [() => true, async () => { call('suspend', true); map.snapshot(); await run(6); lost.on = chance(.5); map.light(time); lost.on = false; call('suspend', false); await run(3); }],
    크기: [() => true, async () => { [stage.clientWidth, stage.clientHeight] = pick([[1280, 720], [900, 900], [0, 0], [390, 780]]); for (const each of page.observers) each(); await run(3); }],
    누름: [() => true, async () => { page.window.dispatchEvent(new Event(pick(['pointerdown', 'wheel', 'keydown']))); map.refresh(); await run(2); }], 숨김: [() => true, async () => { page.window.hidden = true; page.window.dispatchEvent(new Event('visibilitychange')); await run(4); page.window.hidden = false; page.window.dispatchEvent(new Event('visibilitychange')); await run(4); }],
    '그리기 고장': [() => chance(.4), async () => { faults.set(pick(['필름.render', '지도.update']), pick([1, 3])); await run(8); faults.clear(); heard.at(-1)?.retry?.(); await run(4); }], '연결 끊김': [() => chance(.2), () => { kit.canvas.dispatchEvent(new Event('webglcontextlost')); }],
    '전투 준비': [() => Boolean(tiles) && !flying, async () => { const bad = drop(['지도.prepareBattle', '전투 만듦', '전투.prepareGpu', '지도.warmBattleScene', '전투.prepareEntry']); return await tryIt(() => call('prepareBattle')) + bad; }],
    투입: [() => ready && !inBattle, async () => {
      // 투입은 첫 화면에서만 한다. 탐색에 있었으면 메뉴를 먼저 띄우고, 비행 중이면 이미 첫 화면이다.
      const resting = !flying && call('battleReady'); if (resting) { toMenu(); await run(3); call('hush'); }
      const operation = chance(.6) ? { ...operationAt(roll() * 300, roll() * 300), fresh: chance(.4) } : undefined, bad = drop(['지도.reserveLandingView', '전투 만듦', '지도.warmBattleScene', '전투.position', '필름.prepareBattle']), steps = [];
      const said = await tryIt(() => call('stageBattle', operation ? undefined : [roll() * 500, roll() * 500], part => steps.push(plain(part)), operation, chance(.4) ? cover() : undefined), 1500); faults.clear();
      if (!said.startsWith('끝')) { call('hideMap', false); const left = wrecks(); if (flying) call('resumeFlight'); else if (resting) await lookAround(steps); return `${said}${bad} 잔해 ${left} ${steps}`; }
      const kept = wrecks(); call('mix', true, 1.2); map.snapshot(); call('setBattle', true); inBattle = true; flying = false; await run(1); call('beginBattle'); await run(5); return `${said}${bad} 이은 잔해 ${kept} ${steps}`;
    }],
    // 전투에서 첫 화면으로 나와 둘러보기를 누른다. 결산 판이 떠 있는 동안 미리 준비할 때도 있다.
    돌아옴: [() => inBattle, async () => {
      const steps = [], bad = drop(['전투.mend', '전투.dispose']), before = wrecks();
      if (chance(.5)) { call('readyExplore'); await run(pick([3, 40])); if (chance(.3)) call('dropExplore'); }
      const failed = toMenu(), menu = wrecks(); await run(pick([1, 12]));
      const said = await lookAround(steps); faults.clear(); await run(5); return `${failed}${said}${bad} 잔해 ${before}→${menu}→${wrecks()} ${steps}`;
    }],
    // 전투 중이 아니면 듣지 않는다.
    재출격: [() => ready, async () => { const before = wrecks(), said = await tryIt(() => call('resortie', operationAt(roll() * 200, roll() * 200)), 1500); await run(5); return `${inBattle ? '' : '전투 밖 '}${said} 잔해 ${before}→${wrecks()}`; }],
    무장고: [() => Boolean(tiles), async () => { const bad = ready ? drop(['무장고.open', '전투 만듦', '지도.prepareBattleDetails']) : '', said = ready ? await tryIt(() => call('openArmory', [900 + roll() * 200, 800], chance(.5) ? cover() : undefined), 1500) : ''; faults.clear(); await run(3); return said + bad; }],
    '진입 준비': [() => flying, async () => { const seen = [], bad = drop(['지도.launchReady', '지도.warmBattleScene', '지도.fly', '전투.prepareEntry']), said = await tryIt(() => call('prepareFlightEntry', (name, counts) => seen.push(name + (counts ? plain(counts) : '')), chance(.6) ? Promise.resolve({ origin: [950, 760], defaults: ['길'] }) : undefined), 1500); faults.clear(); return said + bad + ' ' + seen; }],
    '비행 시작': [() => flying && !started, async () => { call('startFlight'); started = true; await run(30); }], '미리 보기': [() => Boolean(tiles), async () => { Promise.resolve(call('previewOperation', [900 + roll() * 300, 700 + roll() * 300])).then(() => say('자리 다 지음'), error => say('자리 못 지음', error)); await run(pick([4, 40])); }], '미리 보기 끝': [() => Boolean(tiles), async () => { call('clearOperationPreview'); await run(4); }],
    '비행 끝': [() => flying, async () => { const bad = drop(['지도.releaseLaunch', '지도.approach']), said = await tryIt(() => call('leaveFlight'), 1500); faults.clear(); if (said.startsWith('끝')) flying = started = false; else call('resumeFlight'); await run(4); return said + bad; }],
    '비행 다시': [() => Boolean(set.tiles?.flyover) && !flying && !inBattle, async () => { const said = await tryIt(() => call('enterFlight')); flying = call('flyingOver'); started = false; await run(5); return said; }], '비행 이어': [() => chance(.4), async () => { call('resumeFlight'); await run(3); }],
    측정: [() => set.measure, async () => { const out = [window.__point(37.56, 126.98), window.__ground(3, 4), window.__view(), window.__subject(), window.__timings(), window.__buildings(), Boolean(window.__ads())]; window.__clock({ day: 30, minute: 500 }); window.__fov(30); window.__post(false); window.__fov(); if (!flying && !inBattle) { window.__restore({ target: [3, 4, 5], offset: [9, 9, 9] }); await run(2); map.reset(); window.__look({ close: false, target: [0, 5, 0], offset: [500, 600, 500], zoom: 1, width: 300 }); } out.push(window.__blocked([0, 60, 0], [120, 2, 90]), window.__blocked([25, 200, 25], [25, 199, 25]), window.__blocked([200, 200, 60], [200, 200, -60]), window.__blocked([300, 200, 60], [300, 200, -60]), window.__blocked([9, 6, -9], [-3, 4, 12])); if (window.__flightPose) { window.__flightPose(12); await run(3); window.__flightPose(null); } await run(3); return plain(out); }],
    편집: [() => Boolean(hands), async () => { hands.pick(true); hands.draft('없는 건물', {}, 3); hands.draft('b1', {}, 4); hands.look('b1', { bearing: 40, away: 60, eye: 2, aim: 8 }); const event = new Event('pointerdown'); Object.assign(event, { clientX: 640, clientY: 500 }); kit.canvas.dispatchEvent(event); kit.canvas.dispatchEvent(event); await run(3); return kit.canvas.style.cursor; }],
  };
  await run(4); tell('첫 그림');
  // 차례가 정해진 일은 먼저 한 번 지나가고, 나머지는 고른다.
  const early = [...set.measure ? ['측정'] : [], ...set.search?.includes('editor') ? ['편집'] : []];
  const first = flying ? ['진입 준비', '비행 시작', ...pick([['미리 보기', '투입', '돌아옴'], ['무장고', '미리 보기 끝', '투입'], ['비행 끝', '비행 다시', '진입 준비'], ['투입', '재출격']])] : ready && !inBattle ? pick([['전투 준비', '투입', '돌아옴', '투입'], ['투입', '재출격', '돌아옴'], ['무장고', '투입']]) : inBattle ? ['돌아옴', '투입', '재출격'] : ['장소'];
  first.splice(kind === '비행 측정' ? 2 : 0, 0, ...early);
  const names = Object.keys(acts);
  for (let i = 0; i < 26; i++) {
    const name = first[i] ?? pick(names), [may, act] = acts[name];
    if (!may()) continue;
    let result; try { result = await act(); } catch (error) { result = '오류 ' + error.message; }
    tell(name, result);
  }
  if (seed === 2 && ready) { const work = inBattle ? call('resortie', operationAt(3, 4)) : call('openArmory', [900, 800]); await run(3); halt.abort(new Error('그만둠')); tell('도중에 끊음', await until(work, 900)); }
  // 전투를 마치고 첫 화면으로 돌아와 메뉴 뒤에서 지도를 다시 본다. 작전 화면을 열었다 닫고 다시 투입한다.
  if (seed === 1 && ready && set.tiles?.flyover) {
    if (!inBattle) { if (flying) await until(call('leaveFlight'), 1500); await until(call('stageBattle', undefined, () => {}), 1500); call('setBattle', true); call('beginBattle'); await run(5); }
    // 돌아온 메뉴는 건물이 모인 자리만 겨눈다.
    call('rest', true); call('mix', false, .3); call('setBattle', false); inBattle = false; tell('전투 끝', `잔해 ${wrecks()}`);
    call('setBattle', false); tell('또 끝냄', `잔해 ${wrecks()}`); sight.town = true; const soared = call('soar'); await run(12); tell('돌아온 메뉴', await until(soared, 300));
    await run(60, 16); sight.town = false; tell('메뉴 뒤');
    call('hush'); call('hideMap', true); await run(6); call('hideMap', false); await run(6); tell('작전 화면');
    const said = await until(call('stageBattle', undefined, () => {}), 1500); call('setBattle', true); call('beginBattle'); await run(5); tell('메뉴에서 투입', said);
  }
  try { map.destroy(); } catch (error) { say('닫기 오류', error); }
  await run(3); map = undefined; tell('닫음', `남은 그림 ${clock.frames.size} 때 ${clock.timers.size} 듣기 ${page.window.heard} ${kit.canvas.heard}`);
}

export async function sessions() {
  const out = [], close = openPage(), { random } = Math; Math.random = roller(7);
  try { for (const kind of Object.keys(kinds)) for (let seed = 1; seed <= 3; seed++) await session(kind, seed, line => out.push(line)); }
  finally { Math.random = random; close(); }
  return out.map(line => line.trimEnd()).join('\n') + '\n';
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(process.argv[2] ?? new URL('golden.txt', import.meta.url), await sessions());
