// 정본: [그림자](../../design/RENDERING-STRATEGY-CANON.md#그림자)
// 부서진 자리의 네모만 다시 그린 그림자 지도를, 같은 순간에 통째로 다시 그린 지도와 텍셀마다 견준다.
// 실제 서울 조각과 전투를 Node에 세우고 three.js 의 그림자 패스를 소프트웨어 깊이 그림(soft-depth.mjs)에 돌린다.
// 사용: node --expose-gc verification/shadow-patch/compare.mjs <을지로|한강공원> <낮|저녁> [상황…] [--wrong=작게|빠뜨림] [--look]
import * as THREE from 'three';
import { drawRules, hold } from '../../game-map/src/shared/draw-rules.js';
import { kindOf } from '../draw-rules/judge.mjs';
import { steady } from '../draw-rules/steady.mjs';
import { openMap } from '../leaks/open-map.mjs';
import { softRenderer } from './soft-depth.mjs';

/** `at` 은 그 구역의 좌표이고, `keep` 의 조각 안이어야 한다. 둘레에는 모든 상황이 부술 집과 다리와 나무가 있어야 한다. */
const places = {
  을지로: { keep: ['-12_-1'], at: [-70, 320], region: 'jung' },
  // 이촌한강공원의 어귀. 집과 공원의 나무와 강가의 다리가 한 그림자 지도에 든다.
  한강공원: { keep: ['-12_4'], at: [186, 54], region: 'yongsan' },
};
/** 상한. 통째로 다시 그린 장과 네모만 다시 그린 장의 드로우콜과 삼각형이다. 여기서 세는 것은 서 있는 것과 멈춘 것의 몫이고, 움직이는 유닛의 몫은 따로 적는다. */
const limits = { 통째: [65, 140_000], 네모: [35, 100_000] };
/** 부순 뒤 견주는 장. 한 장은 25ms다. */
const looks = [1, 3, 9, 20, 40, 120], beat = 25, most = 990e6;
/** 다시 그린 것도 기다리는 네모도 없는 장이 `calmFrames` 번 이어지면 다 그린 것이다. `longest` 장 안에 그렇게 되지 않으면 견주지 못한 것이고, 한 상황은 `tries` 번까지 다른 대상으로 다시 한다. */
const calmFrames = 12, longest = 400, tries = 4;
/** 서 있는 건물의 벽을 그린 메시인가. 이름이 없는 것은 건물 벽을 합친 메시다. 무너진 조각의 묶음은 이름이 비슷해도 서 있는 벽이 아니다. */
const wall = ({ name, geometry, userData }) => !userData.pieces && (/^(Facade|Building|Parts|Far buildings)/i.test(name) || !name && Boolean(geometry.userData.spans));

const given = process.argv.slice(2), option = name => given.find(word => word.startsWith(`--${name}`))?.split('=')[1] ?? given.includes(`--${name}`);
const [placeName, when, ...wanted] = given.filter(word => !word.startsWith('--')), place = places[placeName], wrong = option('wrong'), lookOnly = option('look');
if (!place || !['낮', '저녁'].includes(when)) { console.error('사용: compare.mjs <을지로|한강공원> <낮|저녁> [상황…] [--wrong=작게|빠뜨림] [--look]'); process.exit(2); }
const realMemory = process.memoryUsage.bind(process), order = steady();
let peak = 0, failed = false;
const say = (...words) => console.log(...words), fail = why => { failed = true; say('실패:', why); };
function roomy() { const { rss } = realMemory(); peak = Math.max(peak, rss); if (rss > most) { say(`메모리 ${Math.round(rss / 1e6)}MB. 1GB를 넘으므로 heavy.sh로 돌립니다.`); process.exit(3); } }

// ── 지도와 전투
const wide = new WeakMap(), drawn = [];
let shading = false, poseTable;
const known = new WeakMap(), rules = drawRules({ battle: true, touch: true });
/** 물체의 이름과 조건표의 종류. */
function about(object) {
  let found = known.get(object);
  if (!found) {
    const kind = kindOf(object)?.kind ?? (object.geometry.attributes.treeShape ? 'tree' : wall(object) ? 'wall' : undefined);
    known.set(object, found = { kind, ringed: Boolean(object.userData.ringed), name: object.name || (kind === 'wall' ? '건물 벽' : [object.material].flat()[0]?.name || '이름 없음') });
  }
  return found;
}
// 카메라 하나가 층을 바꿔 가며 여러 번 그린다. 층은 그릴 때 적어 둔다.
const soft = softRenderer({ paint: true, note: draw => { if (shading) { draw.mask = draw.camera.layers.mask; drawn.push(draw); } }, wide, about, poseTable: () => poseTable }), own = soft.renderer, paint = own.render;
const { info, capabilities, extensions, shadowMap, ...parts } = own;
const stand = {
  ...parts, shadowMap, initRenderTarget() {}, extensions: { has: name => !/compressed_texture/.test(name) }, properties: { ...own.properties, has: () => true },
  // 지도는 셰이더를 다 엮은 묶음만 보인다. 엮는 일이 물체를 훑어야 끝나므로, 훑지 않는 대역을 쓰면 조각이 꺼진 채 남아 건물 없는 지도끼리 견주게 된다(2026-12-28).
  compileAsync: async root => { root.traverse(() => {}); },
  initTexture(texture) { if (texture?.isDepthTexture) own.initTexture(texture); }, render(scene, camera) { if (shading) paint(scene, camera); },
};
const { world, stay, openBattle, module, renderer } = await openMap({ keep: place.keep, region: place.region, both: true, stand, gl: soft.gl, order, blank: true, screen: { width: 844, height: 390, touch: true }, picture: [1440, 663] });
// 지도가 바꿔 끼운 그리기(part-spans.js)를 그림자 패스도 거친다.
own.renderBufferDirect = (...all) => renderer.renderBufferDirect(...all);
Object.defineProperty(own, 'getContext', { value: () => renderer.getContext() });

const [layers, { ringSide }] = await Promise.all(['shared/unit-layers.js', 'world-real/stand-ring.js'].map(module)), stills = 1 << layers.stillLayer | 1 << layers.stillManyLayer, casting = 1 << layers.castLayer | 1 << layers.castManyLayer, plain = 1 | 1 << layers.unitLayer;
const sent = new WeakSet(), kept = new Set(['index', 'position', 'treeShape', 'lodDither', 'place']);
/** GPU에 올린 뒤처럼 페이지의 배열을 버린다. 깊이를 칠하는 데 드는 자리와 색인만 남긴다. */
function shed() {
  const cast = new Set(), each = work => world.scene.traverse(object => { if (object.geometry) for (const [name, attribute] of [...Object.entries(object.geometry.attributes), ['index', object.geometry.index]]) if (attribute) work(object, name, attribute); });
  each(({ castShadow, layers: { mask } }, name, attribute) => { if ((castShadow || mask & ~plain) && kept.has(name)) cast.add(attribute); });
  each((object, name, attribute) => { if (sent.has(attribute) || cast.has(attribute) || !attribute.onUploadCallback) return; sent.add(attribute); if (attribute.array) wide.set(attribute, attribute.array.BYTES_PER_ELEMENT); attribute.onUploadCallback(); });
  globalThis.gc?.();
}
await stay(place.keep[0]); shed(); await order.settle(); roomy();
const mode = path => import(new URL('../../game-mode/src/' + path, import.meta.url)), battle = await openBattle({ at: place.at, yaw: 0, seed: 7 });
const [{ late }, { field }, { collapseBuilding }, { tankRoot }] = await Promise.all(['late.js', 'field/hook.js', 'world/buildings.js', 'tank/hull.js'].map(mode));
const [{ patchRules }, { regionLight }, { spanShade }] = await Promise.all(['battle/shadow-patch.js', 'lighting.js', 'battle/deck-spans.js'].map(module)), { camera } = battle, { sun } = world;
({ poseTable } = await module('battle/cut-batch.js'));
battle.enter(); battle.activate();
// 네모를 넣는 셈은 `room` 을, 아직 내주지 않은 네모나 통째로 그릴 일이 있는 걸음은 `every` 를 읽는다(shadow-patch.js). 읽힌 장에는 기다리는 네모가 있다. 값은 그대로다.
let asked = false, heard = false;
for (const name of ['room', 'every']) { let value = patchRules[name]; Object.defineProperty(patchRules, name, { get() { asked = true; heard ||= name === 'every'; return value; }, set(next) { value = next; } }); }
world.light(when === '낮' ? 'day' : 'dusk', regionLight(when === '낮' ? 'day' : 'dusk'), 20);

const sum = list => { const all = [0, 0]; for (const { triangles } of list) { all[0]++; all[1] += Math.round(triangles); } return all; };
/** 이 장에 서 있는 것과 멈춘 것이 그림자 지도로 나간 목록. 나머지는 움직이는 유닛과 파편이다. */
const standing = () => drawn.filter(({ mask }) => !(mask & casting));
let turns = 0;
/** 한 장. `note` 는 통째로 그렸는지, 네모를 그렸는지, 기다리는 네모가 있는지, 네모에 나무와 멈춘 잔해가 걸렸는지, 서 있는 것의 몫과 움직이는 것의 몫을 받는다. */
async function frame(note) {
  order.wind(beat); drawn.length = 0; asked = false;
  const now = performance.now();
  Object.assign(late, { tgtDist: 60, camDist: 60, tgtPitch: .36, camPitch: .36 }); late.playerHp = late.playerMaxHp ?? late.playerHp;
  battle.step(now);
  world.update(now / 1000, camera, false, battle.target, true, battle.view);
  battle.drawn.begin(); world.scene.updateMatrixWorld();
  // 나눠 그린 지도로 갈아 끼운 장(world-real/shadow-steps.js)도 통째로 그린 장이다.
  const { stepped } = sun.userData, needed = shadowMap.needsUpdate, before = field.shaded();
  shading = true; shadowMap.render([sun], world.scene, camera); shading = false;
  const whole = needed || sun.userData.stepped !== stepped, patch = !whole && field.shaded() > before;
  battle.drawn.end(); world.grow(performance.now() + 8);
  const stood = standing(), still = sum(stood), all = sum(drawn), hit = test => patch && stood.some(draw => draw.triangles && test(draw));
  note?.({ whole, patch, waiting: asked || Boolean(sun.userData.casting), trees: hit(({ object }) => about(object).kind === 'tree'), rubble: hit(({ mask }) => mask & stills), still, moving: [all[0] - still[0], all[1] - still[1]] });
  if (++turns % 40 === 0) shed();
  roomy(); if (turns % 10 === 0) await order.settle();
}
const run = async (frames, note) => { for (let i = 0; i < frames; i++) await frame(note); };
/** 밀린 네모를 다 그릴 때까지 돌린다. `longest` 장을 넘기면 거짓이다. */
async function settled(note) {
  for (let calm = 0, frames = 0; calm < calmFrames; frames++) {
    if (frames === longest) return false;
    await run(1, each => { calm = each.whole || each.patch || each.waiting ? 0 : calm + 1; note?.(each); });
  }
  return true;
}
const depth = () => soft.depthOf(sun.shadow.map).slice();
/** 전투를 멈춘 채 지금 장면의 그림자 지도를 통째로 다시 그린다. 서 있는 것이 실제로 나갔는지 함께 준다. */
function redrawn() {
  drawn.length = 0; shadowMap.needsUpdate = true; world.scene.updateMatrixWorld();
  battle.drawn.begin(); shading = true; shadowMap.render([sun], world.scene, camera); shading = false; battle.drawn.end();
  const map = depth(), stood = standing(), [calls, triangles] = sum(stood), rows = new Map();
  for (const { object, triangles } of stood) { const name = object.name || '건물 벽', row = rows.get(name) ?? [0, 0]; row[0]++; row[1] += Math.round(triangles); rows.set(name, row); }
  let texels = 0; for (const value of map) if (value < 65535) texels++;
  return { map, calls, triangles, walls: stood.filter(({ object, triangles }) => triangles && wall(object)).length, texels, rows };
}
const over = ([calls, triangles], [mostCalls, mostTriangles]) => calls > mostCalls || triangles > mostTriangles ? ' (상한 넘음)' : '';
const percent = n => (100 * n / sun.shadow.mapSize.x ** 2).toFixed(1) + '%';
const told = ({ calls, triangles, walls, texels }) => `서 있는 것 ${calls}콜 ${triangles.toLocaleString()}개${over([calls, triangles], limits.통째)}, 그 가운데 벽 ${walls}콜, 깊이가 적힌 텍셀 ${percent(texels)}`;

const tiles = () => [...field.tiles.values()];
await run(200);
for (let i = 0; i < 400 && world.growingTiles; i++) await run(5);
const hidden = tiles().filter(({ group }) => !group.visible).map(({ id }) => id);
if (!place.keep.includes(world.frame.at(...place.at))) fail(`전차가 읽지 않은 조각 ${world.frame.at(...place.at)}에 섰다. 둘레에 부술 것이 없다.`);
if (hidden.length || !field.tiles.size) fail(`지도 조각이 꺼져 있다(${hidden.join(', ') || '조각이 없다'}). 건물 없는 지도끼리 견주게 된다.`);
{
  const first = redrawn();
  say(`${placeName} ${when}. 처음에 통째로 다시 그린 장: ${told(first)}`);
  say('  ', [...first.rows].sort((a, b) => b[1][1] - a[1][1]).slice(0, 12).map(([name, [calls, triangles]]) => `${name} ${calls}콜 ${triangles.toLocaleString()}`).join(', '));
  if (!first.walls) fail('통째로 다시 그린 장에 벽의 드로우콜이 0번이다.');
}

// ── 부수고 견준다
const N = sun.shadow.mapSize.x, spot = new THREE.Vector3(), size = () => N / (sun.shadow.camera.right - sun.shadow.camera.left);
const onMap = b => { spot.set(b.x, b.baseY + b.h / 2, b.z).project(sun.shadow.camera); return Math.abs(spot.x) < .85 && Math.abs(spot.y) < .85; };
const far = ({ x, z }) => Math.hypot(x - tankRoot.position.x, z - tankRoot.position.z), apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** 상자 [서, 밑, 북, 동, 위, 남]를 해의 카메라에 비춘 네모가 그림자 지도에서 차지하는 몫. */
function share([west, bottom, north, east, top, south]) {
  let left = Infinity, low = Infinity, right = -Infinity, high = -Infinity;
  for (let i = 0; i < 8; i++) { spot.set(i & 1 ? east : west, i & 2 ? top : bottom, i & 4 ? south : north).project(sun.shadow.camera); left = Math.min(left, spot.x); right = Math.max(right, spot.x); low = Math.min(low, spot.y); high = Math.max(high, spot.y); }
  return (right - left) * (high - low) / 4;
}
/** 부술 수 있는 것인가. 네모가 너무 커서 지도를 통째로 다시 그리게 하는 것은 네모를 견줄 수 없으므로 고르지 않는다. 떨어지는 조각의 몫으로 셋 가운데 하나를 남긴다. */
const breakable = (b, shade) => b.state === 'intact' && !b.lasting && onMap(b) && share(shade(b)) < patchRules.widest * .67, nearest = list => list.sort((a, b) => far(a) - far(b));
const houses = () => nearest(tiles().flatMap(tile => tile.houses ?? []).filter(b => breakable(b, ({ box: [west, north, east, south], baseY, h }) => [west, baseY, north, east, baseY + h, south])));
/** 부술 상판의 칸. 게임이 그림자를 지우는 상자(battle/deck-spans.js)로 크기를 본다. */
const spans = () => nearest(tiles().flatMap(tile => tile.decks ?? []).flatMap(deck => deck.spans).filter(b => breakable(b, spanShade)));
const ruins = () => tiles().flatMap(tile => tile.houses ?? []).filter(b => b.state === 'ruined' && b.rubbleMesh && onMap(b));
const near = (from, count, reach) => houses().filter(b => b !== from && apart(b, from) < reach).sort((a, b) => apart(a, from) - apart(b, from)).slice(0, count);
/** 건물 `b` 가 합친 메시에서 그림자를 드리우는 구간들. */
const shadeParts = b => (b.tile.owned?.get(b.id) ?? []).filter(({ mesh, count }) => mesh.castShadow && mesh.visible && count);
// `forgotten` 은 일부러 틀린 판이 고장 내는 대상 하나, `marks` 는 부수기 전에 그 그림자를 드리우던 구간의 상자들, `struck` 은 고장을 낸 횟수다.
let forgotten, marks = [], struck = 0;
const crash = b => {
  if (!forgotten) {
    forgotten = b;
    marks = wrong && b.tile?.owned ? shadeParts(b).filter(({ boxes }) => boxes).map(({ mesh, boxes, turn }) => { const { 12: x, 13: y, 14: z } = mesh.matrixWorld.elements; return Array.from({ length: 6 }, (_, i) => boxes[turn * 6 + i] + [x, y, z][i % 3]); }) : [];
  }
  b.hp = 0; collapseBuilding(b, new THREE.Vector3(1, 0, .3).normalize(), new THREE.Vector3(b.x, b.baseY + 3, b.z));
};
// 일부러 틀린 판. 부순 건물 하나의 네모만 사방 2m 안쪽으로 잡거나, 그 건물의 자리를 알리지 않는다. 여기서 다른 텍셀이 나와야 이 시험을 믿을 수 있다.
// 건물의 상자는 윤곽보다 1m 넓다(battle/ruin-merged.js 의 `houseBox`). 1m만 줄이면 그 여유가 고장을 가린다.
if (wrong === '작게' || wrong === '빠뜨림') {
  const { shade } = field;
  /** 고장 낼 건물의 윤곽을 통째로 담은 상자인가. 다른 건물의 네모는 정상으로 둔다. */
  const aimed = box => { if (!box || !forgotten) return false; const [w, n, e, s] = forgotten.box ?? [forgotten.x, forgotten.z, forgotten.x, forgotten.z]; return box[0] <= w && box[2] <= n && box[3] >= e && box[5] >= s; };
  field.shade = box => {
    if (!aimed(box)) { shade(box); return; }
    struck++;
    if (wrong === '빠뜨림') return;
    const { room } = patchRules;
    patchRules.room = -Math.ceil(size() * 2);
    try { shade(box); } finally { patchRules.room = room; }
  };
} else if (wrong) { console.error('--wrong 은 작게와 빠뜨림뿐입니다.'); process.exit(2); }
/** 일부러 틀린 판에서 부술 집. 아직 합친 메시에 붙어 그림자를 드리우는 것 가운데 가장 가깝다. 이미 떼어 낸 집은 부숴도 합친 메시의 그림자가 바뀌지 않는다. */
const merged = () => houses().find(b => !b.group && shadeParts(b).length);
/** 네모만 그린 지도에 남은 그림자 가운데, 고장 낸 건물이 부서지기 전에 서 있던 자리의 텍셀 수. 다른 건물의 차이는 세지 않는다. 0.1m는 16비트 깊이의 반올림 몫이다. */
function leftOver(patched, whole) {
  let texels = 0;
  for (let i = 0; i < whole.length; i++) {
    if (patched[i] - whole[i] >= -1) continue;
    const { x, y, z } = spot.set((i % N + .5) / N * 2 - 1, (Math.floor(i / N) + .5) / N * 2 - 1, patched[i] / 65535 * 2 - 1).unproject(sun.shadow.camera);
    if (marks.some(box => x >= box[0] - .1 && y >= box[1] - .1 && z >= box[2] - .1 && x <= box[3] + .1 && y <= box[4] + .1 && z <= box[5] + .1)) texels++;
  }
  return texels;
}

/** 궤도로 남은 벽을 가는 동안 전차를 옮기는 일. 그림이 밀린 네모를 다 그리기를 기다릴 때는 멈춘다. */
let drive;
// 전차는 스스로 달린다. 달리면 그림자 지도가 따라 옮겨 가며 통째로 다시 그려져 네모만 그린 것을 견줄 수 없으므로 한자리에 세운다.
const { step } = battle, home = tankRoot.position.clone();
battle.step = now => { if (drive) drive(); else { late.steeringPolicy.vL = 0; tankRoot.position.copy(home); } step(now); };
const situations = {
  // 무너진 것이 없는데 다른 텍셀이 나오면 네모 말고 다른 것이 지도를 바꾸는 것이다.
  '부수지 않음': { act() {}, idle: true },
  '한 채': { control: true, act() { const b = wrong ? merged() : houses()[2]; if (!b) return false; crash(b); } },
  '붙은 세 채': { act() { const b = houses().find(each => near(each, 2, 25).length === 2); if (!b) return false; for (const each of [b, ...near(b, 2, 25)]) crash(each); } },
  '먼 세 채': { act() { const picked = []; for (const b of houses()) if (picked.length < 3 && picked.every(each => apart(b, each) > 90)) picked.push(b); if (picked.length < 3) return false; picked.forEach(crash); } },
  '상판': { act() { const [b] = spans(); if (!b) return false; crash(b); } },
  '궤도': {
    async act() {
      // 궤도에 닿을 만큼 작고 벽이 남은 것 가운데 가장 큰 것을 간다.
      const walled = ruins().filter(({ rubbleMesh }) => rubbleMesh.userData.cuts.length), reached = walled.filter(({ w, d }) => w < 20 && d < 22);
      const [b] = reached.length ? reached.sort((p, q) => q.w * q.d - p.w * p.d) : walled.sort((p, q) => p.w * p.d - q.w * q.d), base = home.clone(); if (!b) return false;
      // 먼저 무너진 건물의 자리로 옮겨 그림자 지도가 자리를 잡게 한다.
      home.set(b.x, base.y, b.z); await run(120); await settled();
      // 지도는 카메라가 반폭의 12%를 넘게 옮겨 가면 통째로 다시 그려진다(world-real/lighting.js). 그 안에서만 오가고, 멈추면 그 자리에 선다.
      const most = sun.shadow.camera.right * .04, wide = Math.min(b.w * .5, most), long = Math.min(b.d * .5, most);
      let k = 0;
      drive = () => { k++; home.set(b.x + Math.sin(k / 12) * wide, base.y, b.z + Math.cos(k / 17) * long); tankRoot.position.copy(home); late.steeringPolicy.vL = 4; };
      return () => { home.copy(base); };
    },
  },
  '나무와 잔해': { beside: true, act() { const fallen = ruins(), gap = b => Math.min(...fallen.map(each => apart(b, each) - (each.w + b.w) / 2)), b = fallen.length && houses().sort((p, q) => gap(p) - gap(q))[0]; if (!b) return false; crash(b); } },
};
const count = (map, key, metres) => { const row = map.get(key) ?? { texels: 0, near: Infinity, far: 0 }; row.texels++; row.near = Math.min(row.near, metres); row.far = Math.max(row.far, metres); map.set(key, row); };
/** 다른 텍셀의 수와 자리. `남은` 은 네모만 그린 지도에만 있는 그림자, `빠진` 은 통째로 그린 지도에만 있는 그림자다. 견줄 때는 기다리는 네모가 없으므로, 남은 까닭은 셋 가운데 하나다.
 * `거리 끝` 은 카메라에서 조건표의 끝을 넘어 이제 보내지 않는 것, `원` 은 조각의 벽이 서는 원 밖에 놓인 것, `알리지 않음` 은 그릴 거리 안인데 사라진 것이다. 셋째가 지우기를 빠뜨린 것이다. */
function gaps(patched, owners, whole) {
  const found = { 텍셀: 0, 남은: 0, 빠진: 0, 까닭: new Map(), 누구: new Map() }, middle = new THREE.Vector3(), now = soft.ownersOf(sun.shadow.map);
  for (let i = 0; i < whole.length; i++) {
    const gap = patched[i] - whole[i], left = gap < 0;
    if (Math.abs(gap) <= 1) continue;
    found.텍셀++; if (left) found.남은++; else found.빠진++;
    middle.add(spot.set((i % N + .5) / N * 2 - 1, (Math.floor(i / N) + .5) / N * 2 - 1, Math.min(patched[i], whole[i]) / 65535 * 2 - 1).unproject(sun.shadow.camera));
    const { name, kind, ringed } = soft.ownerOf(left ? owners[i] : now[i]) ?? { name: '모르는 물체' }, end = rules[kind]?.end.m, metres = spot.distanceTo(camera.position);
    const why = !left ? '빠짐' : metres >= end * (1 - hold) ? '거리 끝' : ringed && ringSide(spot.x, spot.z, spot.x, spot.z) === 2 ? '원' : '알리지 않음';
    count(found.까닭, why, metres); count(found.누구, `${why}: ${name}(${rules[kind]?.label ?? '종류를 모름'}${end === undefined ? '' : `, 끝 ${end}m`})`, metres);
  }
  if (found.텍셀) found.자리 = middle.divideScalar(found.텍셀).toArray().map(Math.round).join(', ');
  return found;
}
const listed = (map, most) => [...map].sort(([, a], [, b]) => b.texels - a.texels).slice(0, most).map(([key, { texels, near, far }]) => `${key} ${texels.toLocaleString()}개(카메라에서 ${Math.round(near)}~${Math.round(far)}m)`).join(', ');
let squares = 0;
/** 한 대상을 부수고 견준다. 견준 장이 하나도 없으면 거짓이다. */
async function attempt(name, { act, idle, beside, control }) {
  forgotten = undefined; marks = []; struck = 0;
  // 앞의 상황과 지도가 자라며 바뀐 것이 섞이지 않게, 부수기 바로 앞에서 통째로 다시 그리고 밀린 네모까지 다 그린다.
  shadowMap.needsUpdate = true; await run(2);
  if (!await settled()) { fail(`${name}: 부수기 전에 ${longest}장을 기다려도 그림자를 다시 그리는 일이 끝나지 않는다.`); return true; }
  const before = depth(), tally = { 통째: 0, 네모: 0, 나무: 0, 잔해: 0, 큰네모: [0, 0], 유닛: [0, 0] }, end = await act();
  if (end === false) { fail(`${name}: 부술 것이 없어 견주지 못했다.`); return true; }
  // 앞서 견준 뒤로 통째로 그린 장과 네모만 그린 장. 통째로 그린 장이 끼면 네모의 잘못이 지워지므로 그 장은 견준 것으로 치지 않는다.
  let wholes = 0, patches = 0, fair = 0;
  const note = ({ whole, patch, trees, rubble, still, moving }) => {
    if (whole) { tally.통째++; wholes++; }
    if (!patch) return;
    tally.네모++; patches++; squares++; tally.나무 += trees; tally.잔해 += rubble;
    if (still[1] >= tally.큰네모[1]) tally.큰네모 = still; if (moving[1] >= tally.유닛[1]) tally.유닛 = moving;
  };
  // 자리를 알리지 않은 판은 네모가 없는 것이 바로 그 잘못이다.
  const quiet = idle || wrong === '빠뜨림';
  // `caught` 는 일부러 틀린 판의 첫 번째 장에서 고장 낸 건물의 자리에 남은 텍셀이다. 그 장을 견주지 못했으면 비어 있다.
  let at = 0, worst = 0, last, caught; const lines = [], causes = [], pushing = drive;
  for (const look of looks) {
    drive = pushing; await run(look - at, note); at = look; drive = undefined;
    const done = await settled(note), patched = depth(), owners = soft.ownersOf(sun.shadow.map).slice(); last = redrawn();
    const skipped = !done ? `네모가 기다리는 채로 ${longest}장이 지나 뺌` : wholes ? `통째로 그린 장 ${wholes}장이 끼어 뺌` : patches || quiet ? undefined : '새로 그린 네모 없음';
    wholes = patches = 0;
    if (!done) fail(`${name}: 부순 뒤 ${look}번째 장에서 기다리는 네모가 없어지지 않는다.`);
    if (!last.walls) fail(`${name}: 부순 뒤 ${look}번째 장을 통째로 다시 그렸는데 벽의 드로우콜이 0번이다.`);
    if (skipped) { lines.push(`${look}번째 장 ${skipped}`); continue; }
    const gap = gaps(patched, owners, last.map);
    fair++; worst = Math.max(worst, gap.텍셀);
    if (wrong && control && look === looks[0]) caught = leftOver(patched, last.map);
    lines.push(`${look}번째 장 ${gap.텍셀.toLocaleString()}개`);
    if (gap.텍셀) causes.push(`   ${look}번째 장: 남은 그림자 ${gap.남은.toLocaleString()}개, 빠진 그림자 ${gap.빠진.toLocaleString()}개, 가운데 ${gap.자리}. ${listed(gap.까닭, 4)}`, `      ${listed(gap.누구, 6)}`);
  }
  if (typeof end === 'function') end();
  let changed = 0; for (let i = 0; i < before.length; i++) if (Math.abs(before[i] - last.map[i]) > 1) changed++;
  say(`${name}${wrong ? `(일부러 틀린 판: ${wrong})` : ''}: 부순 뒤 1단계 넘게 다른 텍셀 ${lines.join(' | ')}`);
  for (const line of causes) say(line);
  say(`   통째 ${tally.통째}장, 네모 ${tally.네모}장(나무가 걸린 것 ${tally.나무}장, 멈춘 잔해가 걸린 것 ${tally.잔해}장). 가장 큰 네모의 서 있는 것 ${tally.큰네모[0]}콜 ${tally.큰네모[1].toLocaleString()}개${over(tally.큰네모, limits.네모)}, 네모 장의 유닛 ${tally.유닛[0]}콜 ${tally.유닛[1].toLocaleString()}개, 부수기 전과 달라진 텍셀 ${changed.toLocaleString()}개`);
  say(`   통째로 다시 그린 장: ${told(last)}`);
  if (wrong && control) {
    // 뒤의 장에서 다른 건물 때문에 나온 차이로는 통과하지 못한다. 첫 장을 견주지 못했으면 다른 집으로 다시 한다.
    if (caught === undefined) return false;
    say(`   고장 낸 건물 ${forgotten.key}: 고장 ${struck}번, ${looks[0]}번째 장에서 그 자리에 남은 텍셀 ${caught.toLocaleString()}개`);
    if (!struck) fail(`${name}: 고른 건물에 고장이 들어가지 않았다.`);
    else if (!caught) fail(`${name}: 일부러 틀린 판인데 ${looks[0]}번째 장에서 고장 낸 건물의 남은 그림자를 잡지 못한다.`);
    return true;
  }
  if (wrong) { if (fair && !worst) fail(`${name}: 일부러 틀린 판인데 다른 텍셀이 0개다. 이 시험은 틀린 것을 잡지 못한다.`); return fair > 0; }
  if (worst) fail(`${name}: 다른 텍셀이 있다.`);
  return fair > 0 && (!beside || tally.나무 > 0 && tally.잔해 > 0);
}
async function compare(name, situation) {
  for (let turn = 1; turn <= tries; turn++) {
    if (await attempt(name, situation)) return;
    if (turn < tries) say(`   ${name}: 견줄 네모가 없어 다른 대상으로 다시 한다.`);
  }
  fail(`${name}: ${tries}번 해도 ${situation.beside ? '나무와 멈춘 잔해가 걸린 ' : ''}네모를 견준 장이 하나도 없다.`);
}
for (const name of wanted) if (!situations[name]) fail(`${name}: 그런 상황은 없다.`);
if (!lookOnly) for (const [name, each] of Object.entries(situations)) if (!wanted.length || wanted.includes(name)) await compare(name, each);
if (squares && !heard) fail('네모를 그렸는데 기다리는 네모를 한 번도 세지 못했다. 견준 장에 기다리는 네모가 섞였을 수 있다.');
say(`가장 큰 메모리 ${Math.round(peak / 1e6)}MB. ${failed ? '실패' : '통과'}`);
process.exit(failed ? 1 : 0);
