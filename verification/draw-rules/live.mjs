// 정본: [장면 검사](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 실제 서울 조각과 전투를 Node에 세우고 카메라를 9m에서 185m까지 물리며 무엇을 보내는지 센다.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const cover = globalThis.__cover = { asked: 0, hid: 0, force: undefined }, births = new WeakMap(), sources = new WeakMap();
Error.stackTraceLimit = 30;
globalThis.__drawn = made => births.set(made, new Error().stack.split('\n').filter(line => /\/src\//.test(line)).slice(0, 4).map(line => line.replace(/.*\/(game-(?:map|mode)\/src\/.*?:\d+):\d+\)?$/, '$1')));
/** three.js 의 메시가 만든 자리를 적게 하고, 가림을 묻는 함수의 답을 세거나 바꿀 수 있게 한다. */
registerHooks({ load(url, context, next) {
  const change = text => ({ shortCircuit: true, format: 'module', source: text });
  if (/three\/build\/three\.core\.js$/.test(url)) return change(readFileSync(new URL(url), 'utf8').replace(/this\.is(Mesh|Line|Points|Sprite) = true;/g, '$& globalThis.__drawn?.(this);'));
  if (/\/shared\/building-cover\.js$/.test(url)) return change(readFileSync(new URL(url), 'utf8').replace('export function coveredByBuildings(', 'function reallyCovered(')
    + '\nexport function coveredByBuildings(...given) { const it = globalThis.__cover, answer = reallyCovered(...given); it.asked++; if (answer) it.hid++; return it.force ?? answer; }\n');
  // 전투 묶음은 맡은 물체를 장면 나무에 넣지 않는다. 묶음이 나눠 쓰는 꼭짓점으로 원래 물체를 찾는다.
  if (/\/battle\/batch\.js$/.test(url)) return change(readFileSync(new URL(url), 'utf8').replace('if (mesh.isMesh) parts.push(', 'if (mesh.isMesh) globalThis.__gathered(mesh), parts.push('));
  return next(url, context);
} });
globalThis.__gathered = mesh => sources.set(mesh.geometry.attributes.position, mesh);

const [{ openMap }, { judge, judgeCover, kindOf, nameOf, sorted }, { makeShooter, uncullable }, { boundless }] = await Promise.all([import('../leaks/open-map.mjs'), import('./judge.mjs'), import('./shots.mjs'), import('./strays.mjs')]);
const { Vector3 } = await import('three');
const born = Object.assign(object => births.get(object), { source: object => object.name === 'Battle batch' ? sources.get(object.geometry?.attributes.position) : undefined }), wait = ms => new Promise(done => setTimeout(done, ms));

/** `keep` 조각에서 전투를 열고 빠진 것의 목록을 준다. */
export async function drawn({ keep, region = 'mapo', say = () => {} }) {
  const shooter = makeShooter(), { world, stay, openBattle, module, renderer } = await openMap({ keep, region, stand: shooter.stand, gl: shooter.gl, phone: true });
  const home = await stay(keep[0]), battle = await openBattle({ at: home, yaw: 0, seed: 7 });
  const [{ late }, { enemies }, { field }, { drawRules }, { touch }] = await Promise.all([import('../../game-mode/src/late.js'), import('../../game-mode/src/enemies/assets.js'), import('../../game-mode/src/field/hook.js'), module('shared/draw-rules.js'), module('world-real/picture-size.js')]);
  const { game } = window.__battle, rules = drawRules({ battle: true, touch }), height = 663, { camera } = battle;
  let clock = 0;
  async function run(frames) {
    for (let i = 0; i < frames; i++) {
      battle.step(clock += 1000 / 60);
      world.update(clock / 1000, camera, false, battle.target, false, battle.view);
      world.grow(performance.now() + 8);
      if (i % 10 === 0) await wait(0);
    }
  }
  battle.enter(); battle.activate(); field.restartWaves();
  await run(30);
  // 네 단추의 타격과 부서진 건물, 이펙트도 장면에 올린다. 단추와 같은 함수를 부른다.
  const { strikes } = await module('battle/breach.js'), { breach } = field, spot = { x: home[0] + 30, y: field.land(home[0] + 30, home[1] - 40), z: home[1] - 40 };
  const press = name => { const i = strikes.findIndex(each => each.name === name); breach.damage(500); breach.press(i); if (breach.aiming === i) breach.fire(spot); };
  for (const house of field.near(home[0], home[1], 120).filter(({ state, isDeck }) => state === 'intact' && !isDeck).slice(0, 8)) game.damageBuilding(house, 1e9, new Vector3(house.x, 6, house.z), new Vector3(0, 0, 1));
  press('escortDeploy');
  await run(400);
  game.spawnEnemyWave();
  for (const end = Date.now() + 20_000; !enemies.length && Date.now() < end;) { await run(5); await wait(40); }
  if (!enemies.length) throw new Error('적이 20초 안에 나오지 않았습니다.');
  // 한 무리는 몇 초에 걸쳐 들어온다.
  await run(300);
  for (const enemy of enemies.slice(0, Math.floor(enemies.length / 2))) game.damageEnemy(enemy, 9999, enemy.root.position);
  await run(60);
  say(`적 ${enemies.length}, 호위전차 ${field.squad?.units.filter(unit => unit.live).length ?? 0}`);
  /** 카메라를 옮기고 단계가 다 넘어간 뒤 한 장을 센다. */
  async function shot(name, dist, pitch, yaw = 0) {
    Object.assign(late, { tgtDist: dist, camDist: dist, tgtPitch: pitch, camPitch: pitch, tgtYaw: yaw, camYaw: yaw });
    await run(45);
    world.scene.updateMatrixWorld();
    const eye = camera.clone();
    return { name, camera: eye, height, focus: battle.target.clone(), ...sorted(shooter.shoot(renderer, world.scene, camera), { camera: eye, height, rules, born }) };
  }
  const shots = [];
  for (const away of [9, 16, 28, 50, 90, 130, 185]) shots.push({ ...await shot(`${away}m`, away, .95), away });
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) shots.push(await shot(`낮고 멀리 ${Math.round(yaw * 180 / Math.PI)}도`, 34, .12, yaw));
  for (const name of ['cruiseSalvo', 'rodsFromGod']) { press(name); await run(40); for (const away of [40, 185]) shots.push(await shot(`${name} ${away}m`, away, .5)); }
  const { asked, hid } = cover;
  cover.force = false; const free = await shot('가림 없음', 60, .36);
  cover.force = true; const shut = await shot('모두 가림', 60, .36);
  cover.force = undefined;
  const found = [], present = new Set();
  world.scene.traverse(object => {
    if (!(object.isMesh || object.isPoints || object.isLine || object.isSprite)) return;
    const kind = kindOf(object, born)?.kind, why = uncullable(object, boundless);
    if (kind) present.add(kind); else found.push({ kind: '모르는 메시 ' + nameOf(object, born), slot: '종류', why: '표에 없는 메시가 월드에 있습니다' });
    if (why) found.push({ kind: kind ?? '모르는 메시', label: rules[kind]?.label, slot: '화면 밖 컬링', why, at: nameOf(object, born) });
  });
  found.push(...judge(shots, { rules, born }), ...judgeCover({ free, shut, asked, hid }, { rules, born }));
  // 만든 자리와 까닭이 같은 것은 이름이 달라도 한 줄로 모으고 수를 센다.
  const rows = new Map();
  for (const row of found) { const key = [row.kind, row.slot, row.why, row.at?.split(' ').at(-1)].join('|'), same = rows.get(key); if (same) same.more++; else rows.set(key, { ...row, more: 0 }); }
  return { found: [...rows.values()], present, shots, rules, born, world, renderer, shooter };
}
