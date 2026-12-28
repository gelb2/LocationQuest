// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 조각 하나를 짓는 장면. 제작기를 부른 차례와 건넨 값, 한 장에 한 걸음씩 멈춘 자리를 적는다.
import * as THREE from 'three';
import { at, mats, openWorld } from './world.mjs';
import { askFunctions, describe, name, quiet, shape, tell } from './trace.mjs';

const box = (id, x, z, more = {}) => ({ id, sourceId: 'gis/' + id, name: id, point: [x, z], ring: [[x, z], [x + 9, z], [x + 9, z + 9], [x, z + 9]], holes: [], year: 1990, use: '주거', heightM: 12, floors: 4, baseY: 2, ...more });
const lists = {
  buildings: () => [box('보통집', 4, 4), box('모형집', -40, 10, { settings: { parts: '가' } }), box('받는집', 60, 10, { settings: { parts: '나' } }), box('못받는집', 90, 10, { settings: { parts: '다' } }), box('명소', -90, -90, { settings: { parts: '라' } }),
    box('한옥', 120, 30, { roof: 'hanok' }), box('온실', 150, 30, { role: 'greenhouse' }), box('길위', 180, 30), box('무너진집', 210, 30, { settings: { parts: '마' } }), box('병원', 240, 30), box('터미널', -240, 30), box('가동', -200, 80), box('탑', -150, 80), box('중계소', -140, 80), box('기록집', 20, 90), box('정자', -130, -130)],
  water: () => [{ role: 'river', sourceId: '강', ring: [[-300, -300], [-200, -300], [-200, -200]], holes: [] }, { role: 'stream', sourceId: '개울', ring: [[0, 200], [9, 200], [9, 220]], holes: [] }],
};
/** 짓는 데 읽는 것이 모두 든 조각. `bare` 면 물도 특별한 건물도 없다. */
function tileOf(id, bare) {
  const buildings = bare ? [box('보통집', 4, 4)] : lists.buildings();
  for (const each of buildings) name(each, each.id);
  return name({ id, manifest: { anchor: [7, 9], bounds: [-320, -320, 320, 320], shots: bare ? [] : [{ kind: '역' }, { kind: '성당' }] }, elevation: { waterY: -1 }, surface: { water: bare ? [] : lists.water(), green: [{ role: 'park' }] },
  structures: { buildings }, vegetation: { trees: [{ x: 1, z: 2 }] },
  mobility: { bridges: [{ id: '다리' }], roads: [{ id: '차도', role: 'primary' }, { id: '보도', role: 'footway' }], bikePaths: [{ id: '자전거길' }] },
  street: { lamps: [{ point: [3, 4], id: '등' }, { point: [250, -250], id: '먼 등' }], signals: [{ point: [3, 4] }, { point: [30, 40], role: 'utility_pole' }, { point: [31, 41], role: 'signal' }], fences: [{ role: 'city_wall', path: [[0, 0], [9, 9]], point: [4, 4] }, { role: 'fence', path: [[1, 1], [2, 2]], point: [-200, -200] }],
    footbridges: [{ id: '육교' }], roadSurfaces: [{ id: '경사로' }], crosswalks: [{ point: [5, 5] }], humps: [{ point: [6, 6] }], parkingLots: [{ point: [8, 8] }], records: [{ role: 'site', ring: [[40, 40], [80, 40], [80, 80], [40, 80]], holes: [] }, { role: 'line', ring: [[5, 5], [12, 5], [12, 12], [5, 12]], holes: [] }] } }, '자료');
}

/** 묶음에 형상 하나를 넣고 한 번 쉬는 제작기. */
const makes = (label, result) => function* (group) { group.add(shape(label)); yield; return result?.(); };
const puts = (label, result) => group => { group.add(shape(label)); return result?.(); };
const lit = (...more) => () => Object.fromEntries(['light', ...more].map(key => [key, () => {}]));
const plan = (id, more) => () => ({ item: { id }, views: { [id]: { eye: [0, 1, 2], target: [3, 4, 5] } }, ...more });
const ground = y => () => y;

function kitchen({ worker, bare, broken, until = () => {} }, kept) {
  const buildings = {
    hospitalPlan: plan('병원', { upperRoof: 21, view: { eye: [1, 1, 1], target: [2, 2, 2] } }), gaTowerPlan: plan('가동', { roof: 31 }),
    bridgeSites: () => [],
    namsanTowerFrom: () => ({ x: 1, z: 2 }), namsanTowerPlan: () => ({ item: { id: '탑', ring: [[-150, 80], [-120, 80], [-120, 110], [-150, 110]], holes: [] }, relay: { id: '중계소' } }), recordedWorks: () => ['기록집'],
    shotsIn: ({ shots }) => shots, namsanExhibit: ({ kind }) => kind === '성당',
    civicPlanSteps: function* () { yield; return [{ kind: '역', id: '역 정문' }, { kind: '학교', id: '학교 정문' }]; }, stopSiteSteps: function* () { yield; return [{ id: '정류장', point: [11, 12] }]; },
    groundsPlanSteps: function* () { yield; return [{ id: '절터' }, { id: '동네 공원', localPark: true }]; }, pocketPlanSteps: function* () { yield; return [{ id: '쌈지' }]; }, namsanFields: () => [{ id: '풀밭' }], undersides: () => x => ({ 61: 5, 8: 500 })[x], shoreDetailSteps: function* () { return [{ x: 1, z: 1 }, { x: 900, z: 1 }]; },
    treeRows: (trees, woods) => [...trees, ...woods].map(({ x, z }) => ({ x, z, y: 1, height: 10, spread: 4 })), shadeTrees: () => [{ x: 5, z: 6 }], viaductSteps: makes('고가'), loadViaducts: () => ({ id: '고가 자료' }), loadTunnelPaving: () => ({ id: '터널 포장' }), loadTunnelRecords: () => ({ id: '터널 기록' }),
    loadBridges: () => ({ id: '다리 자료' }), loadRoadPaving: () => ({ id: '도로 포장' }), lanePavingOf: () => ({ id: '차로 포장' }),
  };
  const town = {
    hanokPlans: () => [{ id: '한옥' }, { id: '행랑' }, {}], villagePlan: () => ({ yard: { ring: [[100, 100], [120, 100], [120, 120], [100, 120]], holes: [] }, subject: { id: '마을' } }), townRequest: () => ({ id: '한옥 요청' }), hanokPrints: () => ({ id: '한옥 간판' }),
    drawVillageSteps: function* (group) { const mesh = shape('마을'); group.add(mesh); yield; return mesh.material; }, timberMaterial: () => new THREE.MeshBasicMaterial({ name: '목재' }), townSteps: makes('한옥 동네'), assembleHanok: puts('한옥 소품'), hanokSubjects: () => [{ id: '한옥 주인공' }],
    rockPlans: () => [{ id: '바위' }], aroundRock: () => () => false, assembleGonjiam: puts('곤지암'), gonjiamPrints: () => ({ id: '곤지암 간판' }), gonjiamSubjects: () => [{ id: '바위 주인공' }],
    seoulPlans: () => [{ id: '팔각', kind: '팔각정', point: [-128, -128], floor: 40 }], standsIn: () => ['명소', '정자'], civicLandmarks: () => [{ id: '시청', shells: [{ id: '명소', baseY: 2, heightM: 40 }] }], onSummitPlaza: () => false,
    seoulBuildingSteps: makes('명소 건물'), seoulPrints: () => ({ id: '명소 간판' }), assembleSeoul: puts('명소 소품'), seoulSubjects: () => [{ id: '명소 주인공' }], pavedFloors: () => [{ id: '명소 바닥' }],
  };
  const shells = () => ({ shells: [{ key: 'facade 0' }, { key: 'roof 0' }], ground: { id: '땅 배열' }, groundSpans: [], cars: [{ id: '필로티 차' }], relief: { id: '음영 배열' }, town: bare ? undefined : [{ key: 'hallTimber' }, { key: 'roof' }] });
  const steps = Object.fromEntries(['buildingSteps', 'foundationSteps', 'pilotisSteps', 'bridgeSteps', 'supportSteps', 'namsanTowerSteps', 'bankJoinSteps', 'buildingDetailSteps', 'busStopSteps', 'fixtureSteps', 'wallSteps', 'railSteps', 'parkingSteps', 'railBedSteps', 'siteSteps', 'recordSteps', 'roadCoverSteps'].map(label => [label, makes(label)]));
  const detail = { id: '결' }, ripples = name(new THREE.Texture(), '물결');
  ripples.addEventListener('dispose', () => tell('물결 그림 놓기'));
  return {
    ...steps, ...bare ? {} : buildings, ...town,
    tileMaterials: async () => Object.assign(mats(), { detail, riverbed: new THREE.Color() }), tileScene: (_, id) => tileOf(id, bare),
    // 땅과 길의 높이를 정하고 길 위의 시설을 건물 목록에서 뗀다.
    groundsUnderCoverSteps: function* (tile, data, seoul) {
      const { structures } = data;
      if (seoul) { tile.unbuilt = ['길위']; structures.buildings = structures.buildings.filter(({ id }) => id !== '길위'); structures.covers = [{ id: '덮개' }, { id: '무너진집' }]; }
      return { ...{ plain: ground(1), roadAt: ground(2), terrainAt: ground(3), uncut: ground(4), approach: { cut: x => x > 400 }, terminal: bare ? undefined : plan('터미널', { floor: 1, eave: 6 })() }, recorded: () => seoul ? { ...data, structures: { ...structures, buildings: [...structures.buildings, ...structures.covers] } } : data };
    },
    railPlanSteps: function* () { yield; return { id: '선로 계획' }; },
    roadHeight: () => Object.assign(() => 5, { levels: () => [5] }), hanWaterY: x => x / 100, lowestWaterSteps: function* () { yield; return -2; },
    partsHash: settings => settings?.parts, signOf: (hash, { year }) => hash + year,
    loadBuildingSettings: async () => ({ has: true, release() {}, tileSettings: async () => (bare ? {} : { 보통집: {} }), meshes: async () => { await until('모형 묶음'); return [{}]; }, model: async hash => { await until('모형'); if (hash === '다') throw new Error('모형 없음'); return { hash }; } }),
    withEdits: entries => entries,
    openTileModels: () => Object.assign((id, sign) => id === '모형집' || id === '명소' ? () => ({ parts: shape('받은 부품').geometry, wall: shape('받은 벽').geometry, trees: [{ x: 2, z: 3, y: 9, height: 3, spread: 2 }], triangles: 12, sign }) : undefined, { close: () => tell('남은 모형 돌려주기') }),
    partsModel: ({ hash }) => ({ parts: shape('푼 부품').geometry, triangles: 9, hash }), smallParts() {}, facadeLibrary: () => ({ material: name(new THREE.MeshBasicMaterial(), '벽 재질') }), useFinishes() {},
    makeBuildingUse: () => ({ model() {}, drawn() {}, fallback() {}, fallbackAll() {}, list: () => [{ id: '쓴 건물' }] }),
    // 숲의 나무는 빈 땅, 정상 마당, 터널 위, 기록한 터, 마을 마당, 탑 둘레, 고가 아래에 하나씩 선다.
    sendSettingsSteps: function* (entries) { return entries; },
    drawTilePlan: async () => { await until('평면도'); if (broken) throw new Error('평면도 없음'); return kept.plan = { woods: [[8, 9], [-120, -120], [500, 0], [60, 60], [110, 105], [-135, 95], [61, 9]].map(([x, z]) => ({ x, z })), shapes: worker ? shells() : undefined, roadWords: [{ id: '길바닥 글자' }] }; },
    meshFromShell: ({ key }, material) => Object.assign(shape('껍데기 ' + key), { material }), groundIn: () => shape('작업자 땅'), fieldMesh: () => shape('풀밭'), terrainSteps: function* () { yield; return shape('땅'); },
    pilotisCars: (group) => { group.add(shape('필로티 차')); return () => {}; }, pilotisSteps: makes('필로티', () => () => {}), pilotisItems: list => list.slice(0, 2),
    partsMaterial: label => { const made = new THREE.MeshBasicMaterial({ name: label }); made.userData.dusk = { value: 0 }; return made; },
    assembleRoadPaint: puts('차선'), assembleGreenhouses: puts('온실'), ownModels: () => bare ? [] : [{ draw: puts('전용 모형', lit()) }, { draw: puts('빛 없는 모형') }],
    namsanTowerSteps: function* (group) { const mesh = shape('탑'); group.add(mesh); yield; return { material: mesh.material }; }, namsanTowerSubject: () => ({ id: '탑 주인공' }),
    mappedWaterSteps: function* () { yield; const still = shape('강'), mirrored = shape('비치는 강'); mirrored.userData.readsMirror = true; for (const mesh of [still, mirrored]) mesh.material.uniforms = { channel: { value: 0 }, detailNormals: { value: ripples } }; return { meshes: [still, mirrored], light() {}, tick() {}, dispose() {} }; },
    waterCells: () => [[1, 2, 3, 4]], sharedMirror: () => ({ dispose() {}, take() {} }), riverSight: () => ({ watch() {}, away() {}, seen: () => false, dispose() {} }),
    assembleShoreDetails: puts('물가'), shoreHighlightSteps: function* () { return { mesh: shape('물빛'), light() {}, tick() {} }; },
    plantSteps: function* (group) { group.add(shape('나무')); yield; return { dispose() {}, update() {}, keepClear() {} }; }, crownSteps: function* () { yield; return () => 8; }, plantBeds: puts('화단'), shadeRows() {},
    PrintSheet: class { *materialSteps() { yield; return { map: name(new THREE.Texture(), '인쇄 그림') }; } }, tactilePrints: () => ({ id: '점자' }), stopPrints: () => ({ id: '정류장 그림' }), civicPrints: () => ({ id: '정문 간판' }), groundsPrints: () => ({ id: '터 간판' }), crossingPrints: () => ({ id: '다리 이름' }), pocketPrints: () => ({ id: '쌈지 간판' }),
    streetMaterials: () => kept.signs = ({ prints: Object.assign(shape('인쇄').material, { name: '인쇄' }), solid: Object.assign(shape('단색').material, { name: '단색' }) }), letGo() {},
    assembleCivicFronts: puts('정문'), civicWallSteps: makes('정문 벽', () => ({ userData: { dusk: { value: 0 } } })), assembleGrounds: puts('절터'), assemblePocketParks: puts('쌈지'), assembleCrossings: puts('다리 이름판'), footbridgeSteps: makes('육교'),
    stopSubjects: () => [{ id: '정류장 주인공' }], civicSubjects: () => [{ id: '정문 주인공' }], groundsSubjects: () => [{ id: '터 주인공' }], pocketSubjects: () => [{ id: '쌈지 주인공' }], crossingSubjects: () => [{ id: '다리 주인공' }],
    roadTexts: makes('도로 글자'), trafficSteps: function* (group, data, travel, rides) { group.add(shape('차')); yield; rides?.meet({ id: '차들' }); return { light() {}, update() {}, hide() {}, leave() {}, keepClear() {} }; },
    makeObjectReflections: () => ({ mesh: shape('비침'), light() {}, tick() {} }), groundCoverSteps: function* () { yield; return { meshes: [shape('풀')], update() {}, hide() {} }; }, pocketFloors: () => [{ id: '쌈지 바닥' }],
    roofSkylineSteps: function* () { yield; return bare ? undefined : shape('옥상 상자'); }, roadEdges: () => group => { group.add(shape('경계석')); }, roofLists: () => ({ 실외기: [1, 2, 3] }), streetIndex: () => ({ id: '길 목록' }),
    groundFloorSteps: makes('1층', () => () => {}), facadePropSteps: function* () { yield; return { 간판: [1] }; }, streetObjectSteps: makes('거리 물건', lit()),
    indoors: ({ glow }, share = 2) => glow * share, markMoving: object => { object.userData.moving = true; return object; }, makeRoofProps: () => ({ group: new THREE.Group(), material: new THREE.MeshBasicMaterial(), dispose() {}, update() {}, add: (tile, at, lists) => tell('옥상 목록', ...Object.entries(lists).map(([kind, list]) => kind + ' ' + list.constructor.name + ' ' + list.length)), remove() {} }), makeFacadeProps: () => ({ group: new THREE.Group(), dispose() {}, update() {}, add() {}, remove() {}, counts: () => 0, bytes: () => 0 }),
    makeDetailRange: () => ({ leave() {}, *addSteps() {}, update() {}, keepClear() {} }), reliefOf: () => ({ id: '그늘' }), reliefFromArrays: () => ({ id: '받은 그늘' }), useRelief() {}, dropRelief() {},
  };
}
const guest = seen => ({ fallen: new Map([['6_6', new Set(['무너진집'])]]), lostCars: new Map([['6_6', new Set([1])]]), landmark() {}, *readySteps() {}, opened(tile) { seen.tile = tile; }, closed() {}, planted() {}, joined() {}, keep: () => true, ahead: () => [], keepTile: () => false, drive() {}, avoid: () => [0, 0, 0], cutOff: (tile, x) => +x === 200 });
/** 전투 손잡이를 부른 것도 적는다. */
async function watchedGuest(seen) { const { watched } = await import('./trace.mjs'), hooks = guest(seen); for (const key of ['landmark', 'opened', 'planted', 'keep', 'drive', 'avoid', 'cutOff']) hooks[key] = watched('전투.' + key, hooks[key]); return hooks; }

/** 조각에 붙은 형상마다 보임, 그림자, 높이와 붙인 표시. */
function shapes(map, world) {
  const flags = object => Object.entries({ ...object.userData, ...object.geometry?.userData }).filter(([, value]) => typeof value !== 'object' && value !== undefined).map(([key, value]) => key + ' ' + value).join(' ');
  for (const tile of world.scene.children.flatMap(each => each.children)) tile.traverse(object => { if (object.isMesh || object.isGroup && flags(object)) map.say('# 형상', object.name || object.type, object.visible ? '보임' : '숨음', object.castShadow ? '그림자' : '-', object.position.y, flags(object)); });
}
/** 조각 하나를 가까이에서 끝까지 짓고, 빛과 시점을 바꿔 보고, 닫는다. */
async function build(module, { battle = false, city = { id: 'seoul', fullName: '서울특별시', far: { spanM: 1 } }, leaveAt, hold, answerAt, apart = false, corner = false, ...kind }) {
  let answer;
  const seen = {}, kept = {}, held = hold && new Promise(resolve => { answer = resolve; }), until = what => what === hold ? held : undefined, map = await openWorld(module, { battle, city, only: '6_6', reflection: true, guest: city.id === 'seoul' && !apart ? await watchedGuest(seen) : null, trace: kitchen({ ...kind, until }, kept) });
  const { world, camera } = map, target = corner ? at(5.55, 5.55) : at(6, 6), tank = battle && target.clone();
  quiet(() => map.look(target));
  const done = () => { const { made } = world.count(); return made['6_6']?.state === 'built'; };
  map.take();
  askFunctions();
  let still = 0, before = '';
  for (let i = 0; i < 900 && (still < 40 || i < answerAt); i++) {
    if (i === leaveAt) break;
    if (i === answerAt) { map.say('#', hold + ': 이제 온다'); answer(); }
    if (i === 30) quiet(() => world.keepClear(new THREE.Vector3(1, 2, 3), target));
    await map.pace(target, tank);
    quiet(() => { for (const turn of map.asks.values()) turn.answer(); });
    await map.settle();
    const now = map.log.length + ' ' + map.log.at(-1);
    still = now === before ? still + 1 : 0;
    before = now;
  }
  map.note(done() ? '다 지음' : '짓는 중');
  if (leaveAt === undefined) {
    map.say('# 빛');
    world.light('night', name({ glow: 1, sun: { position: [1, 2, 3] }, pools: [] }, '밤 빛'), 0);
    map.say('# 시점');
    for (const [part, { emissiveIntensity, userData }] of Object.entries(kept.signs ?? {})) map.say('# 간판', part, emissiveIntensity, userData.dusk.value);
    world.keepClear(new THREE.Vector3(5, 6, 7), target);
    world.keepClear();
    map.say('# 가까이');
    world.update(9, camera, false, target, false, tank && { steady: camera, tank });
    shapes(map, world);
    const above = new THREE.OrthographicCamera(-200, 200, 200, -200, 1, 5000);
    above.position.set(target.x, 900, target.z); above.lookAt(target);
    for (const zoom of [1, 3]) { above.zoom = zoom; above.updateProjectionMatrix(); above.updateMatrixWorld(); map.say('# 위에서', zoom); world.update(9 + zoom, above, true, target, false); shapes(map, world); }
    camera.position.x += 2000;
    camera.updateMatrixWorld();
    map.say('# 멀리');
    world.update(20, camera, false, target, false);
    shapes(map, world);
    map.say('# 평면도에서 남은 것', describe(Object.keys(kept.plan?.shapes ?? {}).filter(key => kept.plan.shapes[key] !== undefined)));
    map.say('# 답', world.leafAt(target.x, target.z), world.topAt(target.x - 128, target.z - 128), describe(world.posts), describe(world.walls), describe(world.streetViews), describe(world.subjectsAt(target.x, target.z)), describe(world.buildings()), describe(world.wet(target.x, target.z)));
    const { tile } = seen;
    if (tile) for (const key of Object.keys(tile).sort()) if (!['slot', 'camera', 'controller', 'data', 'group', 'packedLayers'].includes(key)) map.say('# 조각', key, describe(typeof tile[key] === 'function' || Array.isArray(tile[key]) && typeof tile[key][0] === 'function' ? tile[key].length : tile[key]));
  }
  if (hold && answerAt === undefined) {
    map.say('# 조각만 닫고 다시 연다');
    world.again('6_6');
    map.say('#', hold + ': 떠난 뒤에 온다');
    answer();
    for (let i = 0; i < 12; i++) { await map.pace(target, tank); quiet(() => { for (const turn of map.asks.values()) turn.answer(); }); await map.settle(); }
  }
  map.say('# 닫기');
  await map.close({ note: false });
  return map.take().filter(line => !aside.test(line));
}
// 조각 하나를 짓는 일과 상관없이 지도가 하는 일.
const aside = /^(· (farLandmarks|mappedLighting|makeFilm|riverSky|releasePlanBuffers|sheetUploader#1\.each|make(Facade|Roof)Props#1\.(update|counts|bytes|dispose)|cameraOcclusion#1\.(frame|dispose)|riverSight#1\.dispose|sharedMirror|treeKit|retainTile|readJson|roadIsFootpath)|평면도 버퍼 놓기|먼 |작업자 닫기)/;

const elsewhere = { id: 'gwangju', fullName: '경기도 광주시', far: { spanM: 1 } };
export const recipes = {
  '전투로 여는 서울 조각을 작업자의 배열로 짓는다': module => build(module, { battle: true, worker: true }),
  '탐색으로 여는 서울 조각을 작업자 없이 짓는다': module => build(module, {}),
  '전투 없이 여는 서울 조각을 짓는다': module => build(module, { corner: true, apart: true, worker: true }),
  '다른 도시의 조각을 짓는다': module => build(module, { corner: true, city: elsewhere }),
  '물도 특별한 건물도 없는 조각을 짓는다': module => build(module, { corner: true, bare: true, worker: true }),
  '평면도를 그리지 못한 조각을 다시 짓는다': module => build(module, { corner: true, bare: true, broken: true, leaveAt: 78 }),
  '평면도가 늦게 오는 서울 조각을 짓는다': module => build(module, { battle: true, worker: true, hold: '평면도', answerAt: 60, corner: true }),
  '작업자 없이 평면도가 늦게 오는 서울 조각을 짓는다': module => build(module, { hold: '평면도', answerAt: 60, corner: true }),
  '모형을 푸는 동안 떠난다': module => build(module, { battle: true, worker: true, leaveAt: 6 }),
  '모형 묶음을 기다리다 떠난다': module => build(module, { battle: true, worker: true, leaveAt: 18, hold: '모형 묶음' }),
  '모형 하나를 기다리다 떠난다': module => build(module, { battle: true, worker: true, leaveAt: 18, hold: '모형' }),
  '평면도를 기다리다 떠난다': module => build(module, { battle: true, worker: true, leaveAt: 78, hold: '평면도' }),
  '모형 묶음을 받는 동안 떠난다': module => build(module, { battle: true, worker: true, leaveAt: 12 }),
  '먼 데서 보이는 것을 짓는 동안 떠난다': module => build(module, { battle: true, worker: true, leaveAt: 56 }),
  '가까운 것을 짓는 동안 떠난다': module => build(module, { battle: true, worker: true, leaveAt: 106, corner: true }),
};
