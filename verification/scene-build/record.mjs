// 정본: [렌더링 전략](../../design/RENDERING-STRATEGY-CANON.md)
// 구역 장면의 조립(game-map/src/world-real/scene.js)이 무엇을 어떤 차례로 부르는지 적는다.
// 다시 적기: node verification/scene-build/record.mjs
// 조립 파일이 불러오는 모듈은 모두 부른 차례와 받은 값을 적는 대역이다. three.js 의 장면과 묶음은 그대로 쓴다.
import { readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';

const root = new URL('../../game-map/src/world-real/', import.meta.url).href, own = url => url === root + 'scene.js' || url.startsWith(root + 'scene/');
const exported = text => [...text.matchAll(/^export (?:async )?(?:function\*?|const|let|class) (\w+)/gm)].map(m => m[1]).concat([...text.matchAll(/^export \{([^}]*)\}/gm)].flatMap(m => m[1].split(',').map(name => name.trim().split(/\s+as\s+/).at(-1)).filter(Boolean)), [...text.matchAll(/^export const \{([^}]*)\}/gm)].flatMap(m => m[1].split(',').map(name => name.trim())));
let lines = [], numbers = new Map(), answers = {};
const names = new WeakMap();
const number = (v, kind) => { if (!numbers.has(v)) numbers.set(v, numbers.size + 1); return kind + numbers.get(v); };
/** 받은 값을 한 줄로. 대역은 이름, three.js 물체는 종류와 만난 순서, 나머지는 속까지 적는다. */
function told(v, depth = 0) {
  if (v === null || typeof v !== 'object' && typeof v !== 'function') return typeof v === 'number' ? String(Math.round(v * 1e4) / 1e4) : String(v);
  if (names.has(v)) return names.get(v);
  if (v.isObject3D || v.isMaterial) return number(v, v.type) + (v.name && `'${v.name}'`);
  if (typeof v === 'function') {
    // 땅 높이(x, z)와 자리 판정(점 하나)은 정한 점에서 부른 값으로 구별한다.
    const kept = lines, said = [];
    lines = [];
    if (v.length === 1 || v.length === 2) for (const a of v.length === 2 ? [[100, 200], [3, 4]] : [[[4, 4]], [[77, 0]], [{ x: 1, z: 0 }]]) try { said.push(v(...a)); } catch { said.push('!'); }
    lines = kept;
    return `함수(${said.map(each => typeof each === 'number' || typeof each === 'boolean' ? told(each) : typeof each).join()})`;
  }
  if (v instanceof Set) return `모음{${[...v].map(each => told(each, depth + 1)).join()}}`;
  if (v instanceof Map) return `표{${[...v].map(([a, b]) => told(a) + ':' + told(b, depth + 1)).join()}}`;
  if (depth > 3) return '…';
  if (Array.isArray(v)) return `[${v.map(each => told(each, depth + 1)).join()}]`;
  if (typeof v.next === 'function') return '걸음';
  return `{${Object.entries(v).map(([key, each]) => key + ':' + told(each, depth + 1)).join()}}`;
}
const solid = name => { const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()); mesh.name = name; mesh.material.uniforms = { detailNormals: { value: stand(name + '.법선') } }; return mesh; };
/** 이름을 가진 대역. 부르면 적고, 속성을 읽으면 그 이름의 대역을 준다. */
function stand(name) {
  const kept = { userData: { dusk: {} } };
  const it = new Proxy(function () {}, {
    get(_, key) {
      if (key === Symbol.toPrimitive) return () => 7;
      if (key === Symbol.iterator) return function* () { lines.push(name + ' 한 걸음'); yield; yield; return stand(name + '의 값'); };
      if (key === 'next' || key === 'then' || typeof key === 'symbol' || key === 'isObject3D' || key === 'isMaterial' || key === 'isReflector') return undefined;
      if (/^(mesh|group)$/.test(key)) return kept[key] ??= solid(`${name}.${key}`);
      if (key === 'meshes') return kept[key] ??= [solid(name + '.물'), Object.assign(solid(name + '.거울'), { isReflector: true })];
      return kept[key] ??= stand(`${name}.${key}`);
    },
    set(_, key, value) { lines.push(`${name}.${String(key)} = ${told(value)}`); kept[key] = value; return true; },
    apply(_, self, a) { lines.push(`${name}(${a.map(v => told(v)).join(', ')})`); const said = answers[name]; return said === undefined ? stand(name + '()') : typeof said === 'function' ? said(...a) : said; },
  });
  names.set(it, name);
  return it;
}
globalThis.sceneStand = name => name === 'skywardLayer' ? 3 : name === 'fixtureReach' ? 330 : stand(name);
registerHooks({
  resolve(specifier, context, next) {
    if (!context.parentURL || !own(context.parentURL.split('?')[0]) || !specifier.startsWith('.')) return next(specifier, context);
    const url = new URL(specifier, context.parentURL).href;
    return own(url) ? next(specifier, context) : { url: 'stand:' + url, shortCircuit: true, format: 'module' };
  },
  load(url, context, next) {
    if (!url.startsWith('stand:')) return next(url, context);
    const list = exported(readFileSync(fileURLToPath(url.slice(6)), 'utf8'));
    return { format: 'module', shortCircuit: true, source: [...new Set(list)].map(name => `export const ${name} = globalThis.sceneStand(${JSON.stringify(name)});`).join('\n') };
  },
});

const at = (x, z, more) => ({ point: [x, z], ...more }), field = (x, z) => x / 100 + z / 200;
const region = full => ({
  manifest: { focus: full ? [-100, -80, 100, 80] : undefined, bounds: [-600, -500, 600, 500] },
  elevation: { waterY: -3 }, vegetation: { trees: [at(1, 2, { id: 't1' }), at(5, 6, { id: 't2' })] },
  surface: { water: ['강'], soil: ['흙'] },
  mobility: { roads: [at(0, 0, { id: 'r1', ring: [[0, 1], [2, 9], [3, -4]], role: full ? 'terminal_paving' : 'road' }), at(900, 0, { id: 'r2' }), at(300, 10, { id: 'r3', role: 'foot' })], bridges: full ? [{ sourceId: 'bridges/9', id: 'b9' }] : [{ sourceId: 'x' }], bikePaths: [{ id: 'k1' }] },
  structures: { buildings: [at(10, 10, { id: 'h1', roof: full ? 'hanok' : 'flat' }), at(20, 10, { id: 'g1', role: 'greenhouse' }), at(480, 0, { id: 'far' }), at(-485, 0, { id: 'out' })] },
  street: { roadSurfaces: [at(0, 0), at(999, 9)], parkingLots: [at(400, 400), at(428, 0)], lamps: [at(1, 1)], signals: [at(2, 2), at(3, 3, { role: 'utility_pole' }), at(4, 4, { role: 'signal' }), at(50, 50, { role: 'signal' })], fences: [{ role: 'city_wall', path: ['성벽'] }, { role: 'fence', path: [] }] },
});
const wall = name => ({ length: 40, at: (...a) => `${name}@${a.join()}` });
const plans = {
  terminalPlan: () => ({ item: { id: 'T' }, floor: 4, eave: 9, sides: { west: wall('서') }, views: { 터미널: 1 } }), hospitalPlan: () => ({ item: { id: 'H' }, upperRoof: 33, view: '병원 눈' }), gaTowerPlan: () => ({ item: { id: 'G' }, floor: 5, roof: 88, sides: { east: wall('동') }, views: { 가동: 2 } }),
  civicPlans: () => [{ kind: '역', id: 'c1' }, { kind: '구청', id: 'c2' }],
};
const common = {
  mappedMaterials: async () => { const mats = stand('재질'); return new Proxy({}, { get: (_, key) => key === 'then' ? undefined : key === 'ready' ? Promise.resolve() : key === 'widen' ? async (...a) => { lines.push('재질.widen(' + a.map(v => told(v)).join(', ') + ')'); } : key === 'roofs' || key === 'roofTiles' ? kinds[key] : mats[key], ownKeys: () => ['roofs', 'terrain'], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true, value: kinds.roofs }) }); },
  treeRows: (trees, woods) => trees.map((_, i) => ({ x: i, z: i, height: 10, spread: 5 })).concat(woods?.length ? [{ x: 77, z: 0, height: 8, spread: 4 }] : []), woodland: () => ['숲'], shadeTrees: () => ['그늘'],
  stopSites: () => [at(4, 4, { id: '정류장' })], inStop: () => point => point[0] === 4, inForecourt: () => () => false, besideBridge: () => () => false, inPocket: () => row => row.x === 77, onGrounds: () => row => row.x === 1, roadIsFootpath: road => road.role === 'foot',
  shoreDetails: () => [{ x: 1, z: 1 }, { x: 40, z: 40 }], opensWithRegion: () => (x, z) => Math.abs(x) + Math.abs(z) < 50, indoors: profile => profile.glow * 2, terrainMesh: () => solid('땅'), terrainSteps: function* () { yield; return solid('둘레 땅'); }, roadHeight: (data, base) => (x, z) => base(x, z) + .3, regionLight: () => ({ key: '처음', glow: .2, lamps: 1 }), updateStreetReflections: () => true,
  bridgeGrade: () => ({ boxes: ['경사'], over: base => (x, z) => base(x, z) + .1 }), deckClearance: (deck, water, base) => ({ surface: (x, z) => base(x, z) - .2 }), terminalGrade: (plan, ground) => ({ surface: (x, z) => ground(x, z) + .05, box: '앞마당', treeAt: tree => tree.id === 't1' ? { ...tree, moved: true } : undefined }),
  hanokPlans: () => [{ id: 'h1' }], rockPlans: () => [{ id: '바위' }], aroundRock: () => () => false,
  ...Object.fromEntries(['stopSubjects', 'civicSubjects', 'hanokSubjects', 'groundsSubjects', 'pocketSubjects', 'crossingSubjects', 'gonjiamSubjects'].map(name => [name, () => [name]])),
};
const kinds = { roofs: [new THREE.MeshBasicMaterial({ name: '지붕' })], roofTiles: [new THREE.MeshBasicMaterial({ name: '기와' })] };

async function play(name, full) {
  const out = [], native = performance.now.bind(performance);
  let clock = 0;
  numbers = new Map(); answers = full ? { ...common, ...plans } : { ...common, terminalPlan: () => undefined, hospitalPlan: () => undefined, gaTowerPlan: () => undefined, civicPlans: () => [] };
  const row = label => { lines.forEach((line, i) => out.push(`${name} ${label} ${i + 1} | ${line}`)); lines = []; };
  const { buildScene } = await import(root + 'scene.js');
  performance.now = () => clock += 1;
  try {
    const defers = [], data = region(full), camera = Object.assign(new THREE.OrthographicCamera(), { zoom: 2 }), renderer = { getPixelRatio: () => 2, shadowMap: {}, compileAsync: async () => lines.push('셰이더 준비') };
    names.set(data, '구역'); names.set(renderer, '그리개');
    const built = await buildScene(renderer, data, { reflection: '반사', ground: field, lifetime: { defer: run => { defers.push(run); lines.push('나중에 치울 것 ' + defers.length); } }, signal: { throwIfAborted: () => lines.push('멈췄는지') }, time: 9 });
    row('짓기');
    lines.push(Object.entries(built).map(([key, value]) => key + '=' + (typeof value === 'function' && !names.has(value) ? '함수' : told(value))).join(' '), [built.roadAt, built.travelAt].map(v => told(v)).join());
    row('내준 것');
    const tree = part => part.children.map(child => told(child) + (child.layers.mask !== 1 ? '하늘' : '') + (child.children.length ? `(${tree(child)})` : '')).join(' ');
    const eye = new THREE.Vector3(1, 2, 3), target = new THREE.Vector3(4, 5, 6);
    built.keepClear(eye, target); built.keepClear(undefined, target); row('비우기');
    const more = { surface: { water: full ? ['바깥 물'] : [] }, mobility: { roads: [at(20, 20, { id: 'q1', role: 'foot' }), at(800, 0, { id: 'q2' })], bridges: [{ id: 'qb' }], bikePaths: [] }, structures: { buildings: [at(30, 30, { id: 'q3' })] }, vegetation: { trees: [at(9, 9)] }, street: { lamps: [], roadSurfaces: [], parkingLots: [] } };
    names.set(more, '둘레 자료');
    lines.push('자랄 것 ' + built.grow(clock)); row('자라기 전');
    for (let i = 0; i < 4; i++) { lines.push('더 있음 ' + built.grow(clock + 3, true)); row(`자라기 ${i + 1}`); }
    built.addRing(more, data); built.update(.1, camera, false, target, true); row('둘레');
    for (let i = 0; i < 8; i++) { await 0; built.update(.1, camera, i % 2 === 1, target, false); lines = []; lines.push('더 있음 ' + built.grow(clock + 25)); row(`둘레 자라기 ${i + 1}`); }
    await new Promise(done => setTimeout(done));
    for (let i = 0; i < 400 && built.grow(clock + 25); i++); lines.push('더 있음 ' + built.grow(clock)); row('모두 자라기');
    built.light(20, { glow: .9, lamps: 5, key: '밤' }, 1); built.light(21, { glow: .8, lamps: 5, key: '밤' }, 1); const plain = { glow: .1, lamps: 2 }; built.light(8, plain, 2); built.light(8, plain, 2); row('빛');
    lines.push('반사 ' + built.update(.2, camera, false, target, true)); lines.push('반사 ' + built.update(.2, camera, true, target, false)); built.keepClear(eye, target); row('걸음');
    await built.compile(camera); built.beforePicture(camera); for (const step of ['reflection', 'shadow', 'grain']) built.lower(step); row('준비와 낮추기');
    lines.push(tree(built.scene)); row('장면');
    for (const run of defers.toReversed()) run(); row('치우기');
  } finally { performance.now = native; }
  return out;
}
export const scenes = async () => [...await play('모두 있는 구역', true), ...await play('빈 구역', false)].join('\n') + '\n';

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(process.argv[2] ?? new URL('golden.txt', import.meta.url), await scenes());
