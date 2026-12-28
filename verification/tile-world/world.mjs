// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// GPU 와 통신 없이 이어진 지도를 연다. 조각을 요청하고 붙이고 놓는 일을 일어난 차례로 적는다.
import * as THREE from 'three';
import { anything, standIn } from './stand-in.mjs';
import { name, quiet, startTrace, stopTrace } from './trace.mjs';

const size = 640, half = size / 2, side = 13;
export const at = (column, row) => new THREE.Vector3((column + .5) * size, 0, (row + .5) * size);

const index = { schemaVersion: 1, grid: { projection: 'EPSG:5186', west: 0, north: 0, size }, regions: { here: [0, 0] },
  tiles: Object.fromEntries(Array.from({ length: side * side }, (_, i) => [(i % side) + '_' + Math.floor(i / side), { center: [127, 37], waterY: 0, level: 0, layers: {} }])) };

/** 오가는 동안 화면에 드는 조각. 건물이 선 높이 160m까지 본다. flyover.js 를 여기서 부르면 흉내 낸 모듈보다 먼저 읽혀 지도까지 진짜 모듈을 쓴다. */
function inPicture(camera, pose, period) {
  const ids = new Set(), ray = new THREE.Vector3();
  for (let part = 0; part < 1; part += 1 / 24) {
    pose(part * period);
    for (const right of [-1, -.5, 0, .5, 1]) for (const up of [-1, -.5, 0, .5, 1]) for (const height of [0, 160]) {
      ray.set(right, up, .5).unproject(camera).sub(camera.position).multiplyScalar((height - camera.position.y) / ray.y).add(camera.position);
      ids.add(Math.floor(ray.x / size) + '_' + Math.floor(ray.z / size));
    }
  }
  return ids;
}
/** 첫 화면의 카메라. 한 곳을 비스듬히 내려다보며 30초마다 다른 자리를 본다. */
export function flyOver(center = at(6, 6)) {
  const camera = new THREE.PerspectiveCamera(30, 1.6, 2, 24000), target = new THREE.Vector3(), period = 120;
  Object.assign(camera.userData, { seoulFlight: true, mapAerial: true });
  function pose(seconds) {
    target.set(center.x + 260 * Math.sin(seconds / period * 2 * Math.PI), 0, center.z);
    camera.position.set(target.x, 700, target.z + 900);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  }
  pose(0);
  return { camera, target, at: pose, count: 1, tilesOf: () => inPicture(camera, pose, period) };
}

const log = [], asks = new Map(), made = { slots: 0, grounds: 0, pictures: 0, lost: 0 };
/** 옥상 물건, 벽 물건, 나무, 전투의 건물 목록에 지금 든 조각의 수. */
const held = { roofs: [], props: [], trees: [], planted: [], battle: [] };
const put = (list, tile) => { list.push(tile); }, take = (list, tile) => { const at = list.indexOf(tile); if (at >= 0) list.splice(at, 1); };
let now = 1000, frame = 0, noted = 0, step = 0;
/** 일어난 일을 적는다. 화면이 바뀐 뒤의 첫 일 앞에는 몇 번째 장인지 적는다. */
const say = (...words) => { if (frame !== noted) log.push('장 ' + (noted = frame)); log.push(words.join(' ')); };
/** 통신·작업자가 답할 때까지 밀린 약속을 모두 돌린다. */
export async function settle() { for (let i = 0; i < 60; i++) await Promise.resolve(); await new Promise(setImmediate); for (let i = 0; i < 20; i++) await Promise.resolve(); }

/** 형상이 든 조각. 붙지 못한 묶음은 조각을 모른다. */
function home(object) {
  for (let each = object.parent; each; each = each.parent) if (each.position.x || each.position.z) return Math.floor(each.position.x / size) + '_' + Math.floor(each.position.z / size);
  return '붙지 않은';
}
function solid(name, bytes = 3e5) {
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(Math.ceil(bytes / 12) * 3), 3));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
  geometry.addEventListener('dispose', () => say('놓기', home(mesh), name));
  mesh.name = name;
  mesh.userData.part = { 벽: 'facade', 기초: 'foundation' }[name];
  return mesh;
}
const texture = name => Object.assign(new THREE.DataTexture(new Uint8Array(4), 1, 1), { name });
const material = () => new THREE.MeshBasicMaterial();
/** 해는 두 층의 물체로 그림자를 만든다. */
function sunLight() { const sun = new THREE.DirectionalLight(); sun.shadow.camera.layers.enable(3); return sun; }
export const mats = () => ({ facades: [material()], roofs: [material()], roofTiles: [material()], roof: material(), roofTile: material(), bridge: material(), foundation: material(), deck: material(),
  laneWhite: material(), laneYellow: material(), lanes: material(), gardenWall: material(), detail: undefined, finishes: undefined, riverbed: undefined, groundOptions: {} });

const data = id => ({ id, manifest: { anchor: [0, 0], shots: [] }, elevation: { waterY: 0 }, surface: { water: stands.stream === id ? [{ role: 'stream', sourceId: '개울', ring: [[0, 0], [9, 0], [9, 9], [0, 9]], rings: [] }] : [], green: [] }, structures: { buildings: stands.house === id ? [{ id: '집', sourceId: '집', point: [4, 4], ring: [[0, 0], [9, 0], [9, 9]] }] : [] }, vegetation: { trees: [] },
  mobility: { bridges: [], roads: [], bikePaths: [] }, street: { lamps: [], signals: [], fences: [], footbridges: [], roadSurfaces: [], crosswalks: [], humps: [], parkingLots: [], records: [] } });
const drawn = new Map();
/** 만드는 단계 하나가 `ms` 를 쓰고 형상 하나를 낸다. */
const part = (name, ms = 1) => function* (group) { now += ms; group.add(solid(name)); yield; now += ms; };

const stands = {
  /** 켜면 통신이 곧바로 답한다. */
  prompt: false,
  /** 건물 하나를 둘 조각. 편집기 장면만 쓴다. */
  house: undefined,
  /** 개울이 흐르는 조각. 자리를 세는 시험만 쓴다. */
  stream: undefined,
  /** 작업자가 만든 땅. `shapes(조각)` 이 모양을, `groundIn` 이 메시를 준다. 땅을 붙이고 떼는 시험만 쓴다. */
  land: undefined,
  groundIn: (...given) => stands.land.groundIn(...given),
  withEdits: (entries, draft) => { if (draft) say('시험 설정', JSON.stringify(draft)); return entries; },
  loadTile(base, { tiles }, id, { signal }) {
    say('요청', id);
    return new Promise((resolve, reject) => {
      const turn = { answer() { asks.delete(id); resolve({ bytes: {}, entry: tiles[id] }); }, refuse() { asks.delete(id); reject(new Error('통신 끊김')); } };
      asks.set(id, turn);
      if (stands.prompt) queueMicrotask(turn.answer);
      signal.addEventListener('abort', () => { if (asks.get(id) !== turn) return; asks.delete(id); say('요청 취소', id); reject(signal.reason); });
    });
  },
  tileNames: (base, { tiles }) => (id, take) => take(tiles[id]),
  tileLayers: ['elevation', 'structures'],
  layerSteps: function* () { now += .5; return {}; },
  tileScene: (_, id) => data(id),
  beforeMapRetry: async () => { say('다시 받기 기다림'); },
  loadBuildingSettings: async () => ({ has: false, release: id => say('설정 놓기', id), tileSettings: async () => ({}), meshes: async () => null, model: async () => ({}) }),
  emptySettings: () => ({ has: false, release: id => say('설정 놓기', id), tileSettings: async () => ({}), meshes: async () => null, model: async () => ({}) }),
  tileMaterials: async () => mats(),
  slotTextures: () => { const n = made.slots++; made.pictures += 3; const all = { texture: texture('mask' + n), paved: texture('paved' + n), plan: texture('plan' + n), n }; return all; },
  releasePlanBuffers: ({ n }) => say('평면도 버퍼 놓기', n),
  planPictures: ({ texture: a, paved, plan }) => [a, paved, plan],
  sendSettingsSteps: function* (entries) { return entries; },
  drawTilePlan: async (textures, { id }) => { say('평면도', id, textures.n); drawn.set(textures, id); return { woods: [], shapes: stands.land?.shapes(id), roadWords: [] }; },
  groundOf: () => {
    made.grounds++;
    const land = () => Object.assign(material(), { userData: { extraTextures: [] } }), ground = { terrain: land(), terrainSolid: land(), terrainPlain: land(), terrainSolidPlain: land(), wetBank: material() };
    for (const each of Object.values(ground)) each.addEventListener('dispose', () => made.lost++);
    return ground;
  },
  earthMaterial: material, letterShaders: () => { const group = new THREE.Group(); group.userData.dispose = () => {}; return group; },
  planWorkers: () => 2, retainTilePlanWorker: () => () => say('작업자 닫기'), closePlanWorker: () => say('작업자 닫기'),
  treeKit: () => ({ pictures: {}, twigs: {}, barks: [], leaves: [], dispose() {} }),
  riverSky: () => ({ mesh: new THREE.Group(), follow() {}, dispose() {} }),
  limitReach: () => ({ add() {}, aim() {}, intersects: () => true }),
  streetBoxes: () => ({ group: new THREE.Group(), material: material(), send() {}, light() {}, dispose() {} }),
  makeRoofProps: () => ({ group: new THREE.Group(), material: material(), dispose() {}, update() {}, add: tile => { put(held.roofs, tile); say('옥상', tile.id); }, remove: tile => { take(held.roofs, tile); say('옥상 빼기', tile.id); } }),
  makeFacadeProps: () => ({ group: new THREE.Group(), dispose() {}, update() {}, add: tile => { put(held.props, tile); say('소품', tile.id); }, remove: tile => { take(held.props, tile); say('소품 빼기', tile.id); }, counts: () => 0, bytes: () => 0 }),
  unitLayer: 7,
  mappedLighting: () => ({ sun: sunLight(), dispose() {}, follow() {}, apply() {} }),
  makeFilm: () => ({ picture: { height: 720 }, dispose() {}, settle() {}, light() {}, river() {}, reach() {}, far() {}, warmTarget: () => null }),
  signPool: () => ({ fill() {} }), roadWordSheet: () => ({ material: material() }),
  makeDetailRange: () => ({ leave() {}, *addSteps() {}, update() {}, *prepareBattle() {}, *prepareExplore() {}, keepClear() {} }),
  makeBuildingUse: id => ({ model() {}, drawn() {}, fallback() {}, fallbackAll() {}, list: () => stands.house === id ? [{ key: '집' }] : [] }),
  tileGrounds: () => { const flat = () => 0; return { plain: flat, roadAt: flat, terrainAt: flat, uncut: flat, approach: {} }; },
  roadHeight: () => () => 0, wideLevels: () => () => 0, hanWaterY: () => 0, lowestWaterSteps: function* () { return 0; }, prepareNamsanBuildings() {},
  hospitalPlan() {}, gaTowerPlan() {}, namsanTowerPlan() {}, recordedWorks: () => [], shotsIn: () => [], namsanFields: () => [], namsanBoard() {},
  modelledIds: () => [], pilotisItems: list => list, undersides: () => () => undefined, shoreDetailSteps: function* () { return []; }, ownRail: () => false, inStop: () => () => false, inForecourt: () => () => false,
  besideBridge: () => () => false, onGrounds: () => () => false, inPocket: () => () => false, groundsPlanSteps: function* () { return []; }, pocketPlanSteps: function* () { return []; }, civicPlanSteps: function* () { return []; }, civicWallSteps: function* () {}, stopSiteSteps: function* () { return []; },
  roadEdges: () => function* () {}, reliefOf: () => ({}), useRelief() {}, dropRelief: () => say('그늘 놓기'), reliefSun: { value: new THREE.Vector2() }, reliefLamps: { value: [] }, skylineEye: { value: new THREE.Vector3() }, skylineFrom: { value: new THREE.Vector2() }, skylineClear: () => [0, 0],
  mappedWaterSteps: function* () { return { meshes: [new THREE.Mesh(new THREE.BoxGeometry(), Object.assign(material(), { uniforms: { channel: { value: 0 }, detailNormals: { value: texture('물결') } } }))], light() {}, tick() {}, dispose() {} }; },
  shoreHighlightSteps: function* () { return { mesh: new THREE.Group(), light() {}, tick() {} }; }, assembleShoreDetails() {},
  // 물가의 땅은 자리의 재질을 그대로 쓴다.
  bankJoinSteps: function* (group, _, terrainAt, wetBank) { group.add(new THREE.Mesh(new THREE.BoxGeometry(), wetBank)); },
  terrainSteps: function* () { now += 2; const mesh = solid('땅', 22e5); yield; return mesh; },
  buildingSteps: part('벽'), foundationSteps: part('기초', .5), pilotisSteps: function* () {}, bridgeSteps: part('다리'), supportSteps: function* () {}, viaductSteps: part('고가'), roofSkylineSteps: function* () {},
  buildingDetailSteps: part('외벽 장식', 2), busStopSteps: part('정류장', 2), fixtureSteps: part('시설', 2), wallSteps: function* () {}, railSteps: function* () {},
  recordSteps: function* () { return {}; }, streetObjectSteps: function* () { return { light() {} }; }, groundFloorSteps: function* () { return () => {}; }, facadePropSteps: function* () { return []; },
  trafficSteps: function* () { return { light() {}, update() {}, hide() {}, leave() {}, keepClear() {} }; }, groundCoverSteps: function* () { return { meshes: [new THREE.Group()], update() {}, hide() {} }; },
  makeObjectReflections: () => ({ mesh: new THREE.Group(), light() {}, tick() {} }), plantSteps: function* (group) { put(held.trees, group); return { dispose: () => take(held.trees, group), update() {}, keepClear() {} }; }, crownSteps: function* () { return () => 0; }, treeRows: () => [], shadeTrees: () => [],
  roofLists: () => ({}), streetIndex: () => ({}), markMoving: object => object, tactilePrints() {}, stopPrints() {}, civicPrints() {}, crossingPrints() {}, groundsPrints() {}, pocketPrints() {},
  streetMaterials: () => ({ prints: material(), solid: { userData: { dusk: { value: 0 } } } }), stopSubjects: () => [], civicSubjects: () => [], groundsSubjects: () => [], pocketSubjects: () => [], crossingSubjects: () => [],
  pocketFloors: () => [], facedBy: () => () => false, indoors: () => 0, fieldMesh: () => new THREE.Group(), boundSteps: function* () {}, packGroupSteps: function* () {},
  PrintSheet: class { *materialSteps() { return { map: texture('인쇄') }; } }, letGo() {},
  rehearseStreet: (detail, shapes, { kept, packed }) => { say('거리 대역', shapes.length, kept, packed); return { group: Object.assign(new THREE.Group(), { name: '거리 대역' }), dispose: () => say('거리 대역 놓기') }; },
  rehearseBridge: () => { say('다리 대역'); return { group: Object.assign(new THREE.Group(), { name: '다리 대역' }), dispose: () => say('다리 대역 놓기') }; },
  rehearseSites: () => { say('공사장과 터널 대역'); return { group: Object.assign(new THREE.Group(), { name: '공사장과 터널 대역' }), dispose: () => say('공사장과 터널 대역 놓기') }; },
  rehearseWaterside: () => { say('물가와 선로 대역'); return { group: Object.assign(new THREE.Group(), { name: '물가와 선로 대역' }), dispose: () => say('물가와 선로 대역 놓기') }; },
  rehearseLandmarks: () => { say('명소 대역'); return { group: Object.assign(new THREE.Group(), { name: '명소 대역' }), dispose: () => say('명소 대역 놓기') }; },
  rehearseShadows: () => { say('그림자 대역'); return { group: Object.assign(new THREE.Group(), { name: '그림자 대역' }), dispose: () => say('그림자 대역 놓기') }; },
  rehearseBlock: (_, { kept, packed }) => { say('거리 구획 대역', kept, packed); return { group: Object.assign(new THREE.Group(), { name: '거리 구획 대역' }), dispose: () => say('거리 구획 대역 놓기') }; },
  stopShapes: [['빈 모형', () => new THREE.BoxGeometry()]], busStopModels: [{ prepare: () => say('정류장 모형 준비') }],
  withSolid: (mesh, run) => mesh.userData.solid ? run() : undefined,
  samePaint: () => () => {}, cameraOcclusion: () => ({ dispose() {}, prepare() {}, *ownSteps() {}, add() {}, split() {}, release: tile => say('가림 놓기', tile.id), frame() {}, owner: () => 0 }),
  sheetUploader: () => ({ dispose() {}, each() {}, picture(picture, add, sent) { add({ texture: picture, bytes: 4 }); if (sent) add({ bytes: 1, run: sent }); } }),
  indoors: () => 0,
  regionLight: () => ({ glow: 0, sun: { position: [0, 1, 0] }, pools: [] }),
  loadFarGround: async () => { say('먼 땅 요청'); return { mesh: new THREE.Group(), dispose: () => say('먼 땅 놓기'), light() {}, update() {}, marks() {}, reach: 9000, ridgeReach: 9000 }; },
  loadFarHan: async () => ({ group: new THREE.Group(), uniforms: { hanCover: { value: null }, hanArea: { value: new THREE.Vector4() } }, dispose: () => say('먼 한강 놓기'), light() {}, update() {} }),
  farLandmarks: () => ({ group: new THREE.Group(), dispose: () => say('먼 명소 놓기'), light() {}, update() {} }),
  towerSite: [1e7, 1e7],
  loadViaducts() {}, loadTunnelPaving() {}, loadTunnelRecords() {}, loadBridges() {}, loadRoadPaving() {}, lanePavingOf() {}, markRidges() {}, publishedBuildingTiles() {},
  hooks: { fallen: new Map(), landmark() {}, *readySteps() {}, opened: tile => { put(held.battle, tile); say('전투에 알림', tile.id); }, closed: tile => { take(held.battle, tile); take(held.planted, tile); say('전투에서 뺌', tile.id); }, planted: tile => put(held.planted, tile), joined: (tile, group) => say('붙이기', tile.id, ...group.children.map(({ name }) => name).filter(Boolean)), keep() {}, ahead: () => battle.route, keepTile: tile => battle.held.has(tile.id) },
};
export const battle = { route: [], held: new Set() };
const plainHooks = { ...stands.hooks };

let current;
const setup = () => {
  globalThis.window ??= globalThis; globalThis.location ??= { search: '' };
  performance.now = () => { const at = now; now += step; return at; };
  // 기다리는 시간은 시계만 앞으로 돌린다. 차례는 부른 순서다.
  globalThis.setTimeout = (work, ms = 0, ...rest) => setImmediate(() => { now += ms; work(...rest); });
  globalThis.requestAnimationFrame = work => setTimeout(() => work(now), 16);
  console.error = error => say('오류', error?.message ?? error);
};
standIn(stands);
setup();

/** 셰이더를 준비하며 엮고 그린 물체와 그때의 상태를 적는 렌더러. `tells` 가 거짓이면 엮기가 끝난 때를 알려 주지 않는 GPU다. */
function drawingRenderer(tells) {
  let target = null;
  const programs = [], sun = new Set(), looks = ({ name, geometry, children, visible, frustumCulled, count }) => [name || '이름 없음', geometry.attributes.position?.count ?? 0, geometry.drawRange.count, count ?? '-', children.length, visible, frustumCulled].join('/');
  const lit = view => view.children.filter(({ isLight }) => isLight).length;
  const compile = (kind, mesh, camera, view) => { let asks = 0; programs.push({ id: programs.length, isReady: () => asks++ > 0 }); say(kind, looks(mesh), '빛', lit(view), '그림', target?.name, camera.userData.flightPreparation ?? '-'); };
  const renderer = { info: { programs }, sortObjects: true, extensions: { has: () => tells },
    getRenderTarget: () => target, setRenderTarget(next) { target = next; },
    compile: (mesh, camera, view) => compile('엮기(기다리지 않음)', mesh, camera, view), compileAsync: async (mesh, camera, view) => mesh.isMesh ? compile('엮기', mesh, camera, view) : mesh.traverse(() => {}),
    shadowMap: { needsUpdate: false, render: ([light], mesh) => { if (!light) return; sun.add(light); say('그림자', mesh.name, sun.size, light.shadow.mapSize.x, light.shadow.camera.layers.mask, renderer.shadowMap.needsUpdate); } },
    render(view, camera) { if (!camera.userData.flightPreparation) return; const mesh = view.children.at(-1); say('그리기', looks(mesh), '빛', lit(view), '그림', target?.name, '차례', renderer.sortObjects, '그림자', renderer.shadowMap.needsUpdate); renderer.shadowMap.render([], view, camera); } };
  return renderer;
}

/** 지도를 열고 다루는 손잡이를 준다. `map` 과 `region` 을 주면 만든 격자 대신 그 도시의 조각 목록으로 연다. */
export async function openWorld(module, { battle: roams = false, start = at(6, 6), flight, drawing, city = { id: 'seoul', far: { spanM: 1 } }, guest = plainHooks, reflection = false, only, trace, land, map: own, region = 'here' } = {}) {
  const { buildTileWorld } = await import(module);
  log.length = 0; asks.clear(); made.slots = made.grounds = made.pictures = made.lost = 0; for (const list of Object.values(held)) list.length = 0; now = 1000; frame = noted = step = 0; stopTrace(); stands.prompt = false; stands.house = stands.stream = undefined; stands.land = land; battle.route = []; battle.held.clear();
  for (const key of Object.keys(stands.hooks)) delete stands.hooks[key];
  Object.assign(stands.hooks, guest);
  const cleanup = [], leaving = new AbortController();
  const lifetime = { defer: work => cleanup.push(work) };
  const renderer = Object.assign(anything('renderer'), { capabilities: { getMaxAnisotropy: () => 1 }, shadowMap: { needsUpdate: false }, getContext: () => anything('gl'), getPixelRatio: () => 1,
    initTexture: ({ name }) => say('그림 올리기', name), getRenderTarget: () => null, setRenderTarget() {}, render() {}, compile() {}, compileAsync: async group => { group.traverse(() => {}); }, extensions: { has: () => true } }, drawing && drawingRenderer(drawing.tells));
  if (trace) { startTrace(say, trace); name(index, '지도 목록'); }
  const world = await buildTileWorld(renderer, { index: own ?? (only ? name({ ...index, tiles: { [only]: index.tiles[only] } }, '한 조각 목록') : index), region, base: '/', start: start.toArray(), city, battle: roams, battleReady: Boolean(guest), flyover: flight }, { reflection, lifetime, signal: leaving.signal, guest: Promise.resolve(guest ? stands.hooks : undefined), time: 'day' });
  const camera = new THREE.PerspectiveCamera(60, 1.6, .1, 5000);
  let seconds = 1;
  current = {
    world, log, asks, camera, renderer, /** 열린 조각의 차례와 칸 수. */
    note(name) { const { tiles, built, slots, made } = world.count(); say('#', name + ':', `열림 ${tiles} 완성 ${built} 칸 ${slots} |`, Object.keys(made).join(' ')); },
    say, settle, leaving,
    /** 만든 자리(바닥 재질 한 벌), 평면도 그림, 지도를 쓰는 중에 버린 바닥 재질의 수. */
    get made() { const { grounds, pictures, lost } = made; return { grounds, pictures, lost }; },
    /** 지도 전체가 함께 쓰는 묶음에 같은 조각이 두 번 들어간 것. */
    twice: () => Object.entries({ 전투: held.battle }).filter(([, list]) => new Set(list.map(({ id }) => id)).size < list.length).map(([name]) => name),
    held: () => ['옥상 ' + held.roofs.length, '벽 물건 ' + held.props.length, '나무 ' + held.trees.length, '심은 조각 ' + held.planted.length, '전투 ' + held.battle.length].join(' '),
    look(target, from = [0, 40, 60]) { camera.position.set(target.x + from[0], from[1], target.z + from[2]); camera.lookAt(target); camera.updateMatrixWorld(); },
    /** 화면 한 장. 통신이 답할 차례를 주고 만들기에 `ms` 를 쓴다. */
    async frame(target, { ms = 6, fighting = false } = {}) {
      frame++; seconds += 1 / 60; now += 16;
      world.update(seconds, camera, false, target, false, fighting ? { steady: camera, tank: target } : undefined);
      world.grow(now + ms);
      await settle();
    },
    /** 화면 한 장. 만들기를 한 걸음만 하고, 화면을 고르는 일은 적지 않는다. */
    async pace(target, tank) {
      frame++; seconds += 1 / 60; now += 16;
      quiet(() => world.update(seconds, camera, false, target, false, tank && { steady: camera, tank }));
      step = 6;
      world.grow(now + 6);
      step = 0;
      await settle();
    },
    /** 첫 화면 한 장. */
    async fly(flight, at) {
      frame++; flight.at(at); now += 16;
      world.fly(flight.camera, flight.target, at);
      world.prepareFlight(now + 6);
      await settle();
    },
    /** 메뉴 뒤에 세워 둔 지도 한 장. 조각 하나의 가운데를 내려다본다. */
    async hover(id) {
      frame++; seconds += 1 / 60; now += 16;
      world.hover(camera, at(...id.split('_').map(Number)), seconds);
      world.grow(now + 6);
      for (const turn of [...asks.values()]) turn.answer();
      await settle();
    },
    /** 준비 일을 차례대로 돌린다. */
    async turn(work) { const value = await work(); now += 1; return value; },
    async answerAll() { for (const turn of [...asks.values()]) turn.answer(); await settle(); },
    wait(ms) { now += ms; },
    /** 이 조각에 건물 하나를 둔다. */
    house(id) { stands.house = id; },
    /** 이 조각에 개울을 둔다. */
    stream(id) { stands.stream = id; },
    /** 이제부터 통신이 곧바로 답한다. */
    prompt() { stands.prompt = true; },
    async close({ note = true } = {}) { if (note) this.note('닫기 전'); leaving.abort(); for (const work of cleanup.reverse()) await work(); await settle(); },
    /** 지금까지 적은 것을 꺼내고 비운다. */
    take() { return log.splice(0); },
  };
  return current;
}
