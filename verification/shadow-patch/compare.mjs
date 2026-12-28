// 정본: [그림자](../../design/RENDERING-STRATEGY-CANON.md#그림자)
// 부서진 자리의 네모만 다시 그린 그림자 지도를, 같은 순간에 통째로 다시 그린 지도와 텍셀마다 견준다.
// 실제 서울 조각과 전투를 Node에 세우고 three.js 의 그림자 패스를 소프트웨어 깊이 그림(soft-depth.mjs)에 돌린다.
// 사용: node --expose-gc verification/shadow-patch/compare.mjs <을지로|한강공원> <낮|저녁> [상황…] [--wrong=작게|빠뜨림] [--look]
import * as THREE from 'three';
import { steady } from '../draw-rules/steady.mjs';
import { openMap } from '../leaks/open-map.mjs';
import { softRenderer } from './soft-depth.mjs';

const places = {
  을지로: { keep: ['-12_-1'], at: [-70, 320], region: 'jung' },
  한강공원: { keep: ['-17_2', '-17_1'], at: [-5018, 2609], region: 'mapo' },
};
/** 상한. 통째로 다시 그린 장과 네모만 다시 그린 장의 드로우콜과 삼각형이다. 여기서 세는 것은 서 있는 것과 멈춘 것의 몫이고, 움직이는 유닛의 몫은 따로 적는다. */
const limits = { 통째: [65, 140_000], 네모: [35, 100_000] };
/** 부순 뒤 견주는 장. 한 장은 25ms다. */
const looks = [1, 3, 9, 20, 40, 120], beat = 25, most = 990e6;
/** 서 있는 건물의 벽을 그린 메시인가. 이름이 없는 것은 건물 벽을 합친 메시다. */
const wall = ({ name, geometry }) => /^(Facade|Building|Parts|Far buildings)/i.test(name) || !name && Boolean(geometry.userData.spans);

const given = process.argv.slice(2), option = name => given.find(word => word.startsWith(`--${name}`))?.split('=')[1] ?? given.includes(`--${name}`);
const [placeName, when, ...wanted] = given.filter(word => !word.startsWith('--')), place = places[placeName], wrong = option('wrong'), lookOnly = option('look');
if (!place || !['낮', '저녁'].includes(when)) { console.error('사용: compare.mjs <을지로|한강공원> <낮|저녁> [상황…] [--wrong=작게|빠뜨림] [--look]'); process.exit(2); }
const realMemory = process.memoryUsage.bind(process), order = steady();
let peak = 0, failed = false;
const say = (...words) => console.log(...words), fail = why => { failed = true; say('실패:', why); };
function roomy() { const { rss } = realMemory(); peak = Math.max(peak, rss); if (rss > most) { say(`메모리 ${Math.round(rss / 1e6)}MB. 1GB를 넘으므로 heavy.sh로 돌립니다.`); process.exit(3); } }

// ── 지도와 전투
const wide = new WeakMap(), drawn = [];
let shading = false;
const soft = softRenderer({ paint: true, note: draw => { if (shading) drawn.push(draw); }, wide }), own = soft.renderer, paint = own.render;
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

const layers = await module('shared/unit-layers.js'), casting = 1 << layers.castLayer | 1 << layers.castManyLayer, plain = 1 | 1 << layers.unitLayer;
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
const [{ patchRules }, { regionLight }] = await Promise.all(['battle/shadow-patch.js', 'lighting.js'].map(module)), { camera } = battle, { sun } = world;
battle.enter(); battle.activate();
world.light(when === '낮' ? 'day' : 'dusk', regionLight(when === '낮' ? 'day' : 'dusk'), 20);

const sum = list => { const all = [0, 0]; for (const { triangles } of list) { all[0]++; all[1] += Math.round(triangles); } return all; };
/** 이 장에 서 있는 것과 멈춘 것이 그림자 지도로 나간 목록. 나머지는 움직이는 유닛과 파편이다. */
const standing = () => drawn.filter(draw => !(draw.camera.layers.mask & casting));
let turns = 0;
/** 한 장. `note` 는 통째로 그렸는지, 네모를 그렸는지, 서 있는 것의 몫과 움직이는 것의 몫을 받는다. */
async function frame(note) {
  order.wind(beat); drawn.length = 0;
  const now = performance.now();
  Object.assign(late, { tgtDist: 60, camDist: 60, tgtPitch: .36, camPitch: .36 }); late.playerHp = late.playerMaxHp ?? late.playerHp;
  battle.step(now);
  world.update(now / 1000, camera, false, battle.target, true, battle.view);
  battle.drawn.begin(); world.scene.updateMatrixWorld();
  const whole = shadowMap.needsUpdate, before = field.shaded();
  shading = true; shadowMap.render([sun], world.scene, camera); shading = false;
  battle.drawn.end(); world.grow(performance.now() + 8);
  const still = sum(standing()), all = sum(drawn);
  note?.({ whole, patch: !whole && field.shaded() > before, still, moving: [all[0] - still[0], all[1] - still[1]] });
  if (++turns % 40 === 0) shed();
  roomy(); if (turns % 10 === 0) await order.settle();
}
const run = async (frames, note) => { for (let i = 0; i < frames; i++) await frame(note); };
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

await run(200);
for (let i = 0; i < 400 && world.growingTiles; i++) await run(5);
const hidden = [...field.tiles.values()].filter(({ group }) => !group.visible).map(({ id }) => id);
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
const tiles = () => [...field.tiles.values()], far = ({ x, z }) => Math.hypot(x - tankRoot.position.x, z - tankRoot.position.z), apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const houses = () => tiles().flatMap(tile => tile.houses ?? []).filter(b => b.state === 'intact' && onMap(b)).sort((a, b) => far(a) - far(b));
const ruins = () => tiles().flatMap(tile => tile.houses ?? []).filter(b => b.state === 'ruined' && b.rubbleMesh && onMap(b));
const near = (from, count, reach) => houses().filter(b => b !== from && apart(b, from) < reach).sort((a, b) => apart(a, from) - apart(b, from)).slice(0, count);
let forgotten;
const crash = b => { forgotten ??= b; b.hp = 0; collapseBuilding(b, new THREE.Vector3(1, 0, .3).normalize(), new THREE.Vector3(b.x, b.baseY + 3, b.z)); };
// 일부러 틀린 판. 네모를 1m 작게 잡거나 부서진 건물 하나의 자리를 알리지 않는다. 여기서 다른 텍셀이 나와야 이 시험을 믿을 수 있다.
if (wrong === '작게') patchRules.room = -Math.ceil(size());
else if (wrong === '빠뜨림') { const { shade } = field; field.shade = box => { if (box && forgotten && box[0] < forgotten.x && box[3] > forgotten.x && box[2] < forgotten.z && box[5] > forgotten.z) return; shade(box); }; }
else if (wrong) { console.error('--wrong 은 작게와 빠뜨림뿐입니다.'); process.exit(2); }

/** 궤도로 남은 벽을 가는 동안 전차를 옮기는 일. 그림이 밀린 네모를 다 그리기를 기다릴 때는 멈춘다. */
let drive;
// 전차는 스스로 달린다. 달리면 그림자 지도가 따라 옮겨 가며 통째로 다시 그려져 네모만 그린 것을 견줄 수 없으므로 한자리에 세운다.
const { step } = battle, home = tankRoot.position.clone();
battle.step = now => { if (drive) drive(); else { late.steeringPolicy.vL = 0; tankRoot.position.copy(home); } step(now); };
const situations = {
  // 무너진 것이 없는데 다른 텍셀이 나오면 네모 말고 다른 것이 지도를 바꾸는 것이다.
  '부수지 않음': { act() {}, idle: true },
  '한 채': { act() { const b = houses()[2]; if (!b) return false; crash(b); } },
  '붙은 세 채': { act() { const b = houses().find(each => near(each, 2, 25).length === 2); if (!b) return false; for (const each of [b, ...near(b, 2, 25)]) crash(each); } },
  '먼 세 채': { act() { const picked = []; for (const b of houses()) if (picked.length < 3 && picked.every(each => apart(b, each) > 90)) picked.push(b); if (picked.length < 3) return false; picked.forEach(crash); } },
  '상판': { whole: true, act() { const b = tiles().flatMap(tile => tile.decks ?? []).flatMap(deck => deck.spans).filter(each => each.state === 'intact' && !each.lasting && onMap(each)).sort((p, q) => far(p) - far(q))[0]; if (!b) return false; b.hp = 0; b.fall(); } },
  '궤도': {
    async act() {
      const b = ruins().sort((p, q) => q.w * q.d - p.w * p.d)[0], base = home.clone(); if (!b) return false;
      // 먼저 무너진 건물 옆으로 옮겨 그림자 지도가 자리를 잡게 한다.
      home.set(b.x, base.y, b.z + b.d / 2 + 6); await run(120); shadowMap.needsUpdate = true; await run(2);
      let k = 0;
      drive = () => { k++; tankRoot.position.set(b.x + Math.sin(k / 12) * b.w * .5, base.y, b.z + Math.cos(k / 17) * b.d * .5); late.steeringPolicy.vL = 4; };
      return () => { home.copy(base); };
    },
  },
  '나무와 잔해': { act() { const fallen = ruins(), gap = b => Math.min(...fallen.map(each => apart(b, each) - (each.w + b.w) / 2)), b = fallen.length && houses().sort((p, q) => gap(p) - gap(q))[0]; if (!b) return false; crash(b); } },
};
/** 다른 텍셀의 수와 자리. `남은` 은 네모만 그린 지도에만 있는 그림자, `빠진` 은 통째로 그린 지도에만 있는 그림자다. */
function gaps(patched, whole) {
  const found = { 텍셀: 0, 남은: 0, 빠진: 0 }, middle = new THREE.Vector3();
  for (let i = 0; i < whole.length; i++) {
    const gap = patched[i] - whole[i];
    if (Math.abs(gap) <= 1) continue;
    found.텍셀++; if (gap < 0) found.남은++; else found.빠진++;
    middle.add(spot.set((i % N + .5) / N * 2 - 1, (Math.floor(i / N) + .5) / N * 2 - 1, Math.min(patched[i], whole[i]) / 65535 * 2 - 1).unproject(sun.shadow.camera));
  }
  if (found.텍셀) found.자리 = middle.divideScalar(found.텍셀).toArray().map(Math.round).join(', ');
  return found;
}
async function compare(name, { act, idle, whole: always }) {
  forgotten = undefined;
  // 앞의 상황과 지도가 자라며 바뀐 것이 섞이지 않게, 부수기 바로 앞에서 통째로 다시 그린다.
  shadowMap.needsUpdate = true; await run(2);
  const before = depth(), tally = { 통째: 0, 네모: 0, 큰네모: [0, 0], 유닛: [0, 0] }, end = await act();
  if (end === false) { say(`${name}: 부술 것이 없어 견주지 못했다.`); if (wanted.length) fail(`${name}의 대상이 없다.`); return; }
  // 앞서 견준 뒤로 통째로 그린 장과 네모만 그린 장. 통째로 그린 장이 끼면 네모의 잘못이 지워지므로 그 장은 견준 것으로 치지 않는다.
  let wholes = 0, patches = 0, fair = 0;
  const note = ({ whole, patch, still, moving }) => { if (whole) { tally.통째++; wholes++; } if (!patch) return; tally.네모++; patches++; if (still[1] >= tally.큰네모[1]) tally.큰네모 = still; if (moving[1] >= tally.유닛[1]) tally.유닛 = moving; };
  let at = 0, worst = 0, last; const lines = [], pushing = drive;
  for (const look of looks) {
    drive = pushing; await run(look - at, note); at = look; drive = undefined;
    // 밀린 네모를 다 그릴 때까지 돌린다. 0.3초 동안 다시 그린 것이 없으면 다 그린 것이다.
    for (let calm = 0, frames = 0; calm < 12 && frames < 80; frames++) await run(1, each => { calm = each.patch || each.whole ? 0 : calm + 1; note(each); });
    const patched = depth(); last = redrawn();
    const gap = gaps(patched, last.map), spoiled = !always && wholes, none = !always && !idle && !patches;
    if (!spoiled && !none) { fair++; worst = Math.max(worst, gap.텍셀); }
    wholes = patches = 0;
    if (!last.walls) fail(`${name} ${look}장 뒤 통째로 다시 그린 장에 벽의 드로우콜이 0번이다.`);
    if (spoiled || none) { lines.push(`${look}장 ${spoiled ? '통째로 그린 장이 끼어 뺌' : '새로 그린 네모 없음'}`); continue; }
    lines.push(`${look}장 ${gap.텍셀}개${gap.텍셀 ? `(남은 그림자 ${gap.남은}, 빠진 그림자 ${gap.빠진}, 가운데 ${gap.자리})` : ''}`);
  }
  if (typeof end === 'function') end();
  let changed = 0; for (let i = 0; i < before.length; i++) if (Math.abs(before[i] - last.map[i]) > 1) changed++;
  say(`${name}${wrong ? `(일부러 틀린 판: ${wrong})` : ''}: 1단계 넘게 다른 텍셀 ${lines.join(' | ')}`);
  say(`   통째 ${tally.통째}장, 네모 ${tally.네모}장. 가장 큰 네모의 서 있는 것 ${tally.큰네모[0]}콜 ${tally.큰네모[1].toLocaleString()}개${over(tally.큰네모, limits.네모)}, 네모 장의 유닛 ${tally.유닛[0]}콜 ${tally.유닛[1].toLocaleString()}개, 부수기 전과 달라진 텍셀 ${changed.toLocaleString()}개`);
  say(`   통째로 다시 그린 장: ${told(last)}`);
  if (!fair) { fail(`${name}: 네모만 다시 그린 지도를 견준 장이 하나도 없다.`); return; }
  if (wrong) { if (!worst) fail(`${name}: 일부러 틀린 판인데 다른 텍셀이 0개다. 이 시험은 틀린 것을 잡지 못한다.`); return; }
  if (worst) fail(`${name}: 다른 텍셀이 있다.`);
  if (always && !tally.통째) fail(`${name}: 통째로 다시 그린 장이 없다.`);
}
if (!lookOnly) for (const [name, each] of Object.entries(situations)) if (!wanted.length || wanted.includes(name)) await compare(name, each);
say(`가장 큰 메모리 ${Math.round(peak / 1e6)}MB. ${failed ? '실패' : '통과'}`);
process.exit(failed ? 1 : 0);
