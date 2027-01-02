// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
// 건물이 무너지는 길 가운데 scenario.mjs 가 지나지 않는 길: 전차가 밀기, 호위전차가 밀기, 여러 채가 한꺼번에 맞기, 상한 채 지나치기, 조각을 닫았다 열기, 되돌리기.
// 부른 차례와 합친 메쉬의 좌표까지 적는다. golden-ways.json 은 ruins·crumble 을 나누기 전(cf259d61)의 값과 같다가, 층의 자세를 미리 계산해 고르면서(2026-12-25) 먼지 수와 무너짐이 끝나는 때가 달라져 다시 적었다. 같은 날 1층 건물의 옥상에서 계단실을 빼(50c030c61) 함께 걷는 물건이 줄어 한 번 더 적었다. 옥상 물건의 자리를 건물에서 정하면서(roof-plan.js) 걷는 물건의 차례와 떼어 낸 건물의 도형만 달라져 또 적었다.
// 2026-12-27에 조각 칸을 GPU에만 두며 다시 적었다. 로딩에서 만들었다 버리던 도형 224개가 없어져 난수의 차례가 896번 밀렸다. 그만큼 난수를 더 쓰게 하고 견주면 모두 그 전과 같다.
// 2026-12-28에 그림자를 사라진 자리만 지우게 하며 다시 적었다. 그림자를 지우라는 부름을 빼고 견주면 모두 그 전과 같다.
// 같은 날 무너진 조각을 종류마다 버퍼 하나에 담으며 한 번 더 적었다. three.js 물체의 번호만 달라졌고, 번호를 빼고 견주면 부른 차례 484줄이 모두 그 전과 같다.
// 2026-12-30에 지도 묶음(GeometryBatch.rimValues)을 반정밀도 실수(Uint16Array)로 저장하고 cut.js 에서 풀어 읽게 하면서 도형 해시(actual[1])만 다시 적었다. 삼각형 수·먼지·알갱이·부른 차례·난수는 그 전과 같다.
// 2027-01-02에 외벽 칸을 작게 나눠 56칸을 늘리며 다시 적었다. 로딩에서 만드는 물체가 늘어 첫 난수와 three.js 물체 번호만 달라졌고, 번호를 빼고 견주면 부른 차례 508줄이 모두 그 전과 같다.
// 다시 적기: node verification/cut-alloc/ways.mjs --write
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { battle, realBuildings, seedRandom } from './fixture.mjs';

const file = new URL('golden-ways.json', import.meta.url);

export async function ways() {
  seedRandom();
  const calls = createHash('sha256');
  let count = 0;
  const value = v => Array.isArray(v) ? '[' + v.map(value).join(',') + ']' : typeof v === 'function' ? 'fn' : typeof v === 'object' && v ? v.key ?? v.id ?? v.name ?? v.type ?? 'object' : String(v);
  const note = (name, ...args) => { count++; calls.update(name + ' ' + args.map(value).join(' ') + '\n'); };
  const g = await battle({
    again: id => note('again', id),
    props: { drop: (tile, box, inside) => note('props', tile, box, inside(box[0] + 1, box[1] + 1), inside((box[0] + box[2]) / 2, (box[1] + box[3]) / 2)) },
    roofs: { veil: (tile, offset, id) => note('veil', tile, offset, id), unveil: (tile, id) => note('unveil', tile, id) },
    cover: { add: (object, moving, tile, id) => note('cover', object, moving, tile, id), prepare: list => note('prepare', list.length) },
  });
  const { field, T, tank, late } = g, out = {};
  const { hooks } = await import('../../game-map/src/battle/hooks.js');
  const { ownership } = await import('../../game-map/src/world-real/geometry.js');
  const { assembleBuildings, assembleFoundations } = await import('../../game-map/src/world-real/buildings.js');
  field.shade = box => note('shade', box ? Array.from(box, side => side.toFixed(2)) : '지도');
  field.onCollapse = b => note('collapse', b);
  field.shock = (x, z, size) => note('shock', x, z, size);
  field.argos = { obstruction: () => note('obstruction') };
  globalThis.collapseHook = (b, dir, at) => { if (b && b.state === 'intact') field.beforeCollapse(b, new T.Vector3(dir?.x ?? 0, 0, dir?.z ?? 0), at); };

  const houses = tile => tile.houses.map(b => [b.state, b.hp, +b.pushed.toFixed(6), b.damageStage, Boolean(b.group), b.tiers.length, Boolean(b.rubbleMesh), Boolean(b.bare), b.targetLean, b.leanX ?? null, b.leanZ ?? null, b.saved?.length ?? null].join());
  const meshes = new Set();
  const mark = (name, tile) => {
    const { used, hash } = g.shapes(), effects = g.effects(), merged = createHash('sha256');
    for (const mesh of meshes) merged.update(new Uint8Array(new Float32Array(mesh.geometry.attributes.position.array).buffer));
    const states = createHash('sha256').update(JSON.stringify(tile ? houses(tile) : [])).digest('hex').slice(0, 16);
    out[name] = [used, hash.slice(0, 16), effects.puffs, effects.grains, effects.hash.slice(0, 16), count, calls.copy().digest('hex').slice(0, 16), states, merged.digest('hex').slice(0, 16),
      field.separate.map(b => b.id).join(), [...hooks.fallen].map(([id, set]) => id + ':' + [...set]).join(), JSON.stringify(field.fallCounts()), JSON.stringify(field.buildingCounts()),
      [late.camShake, ...Object.values(late.steeringPolicy)].map(v => +v.toFixed(6)).join(), Math.random()];
  };
  /** 지도가 세운 합친 메쉬. 건물마다 자기 구간을 안다. */
  function merged(tile, items) {
    const group = new T.Group(), { mats } = g;
    ownership.on = true;
    assembleBuildings(group, items, mats);
    assembleFoundations(group, items, () => 0, mats.foundation);
    ownership.on = false;
    ownership.id = undefined;
    const props = new T.Mesh(new T.BoxGeometry().toNonIndexed(), mats.bridge);
    props.name = 'Shop signs';
    props.geometry.userData.owners = [[items[0].id, 0, 18], [items[1].id, 18, 18]];
    group.add(props);
    group.traverse(mesh => { if (mesh.geometry) meshes.add(mesh); });
    field.joinRuins(tile, group);
    return group;
  }
  const items = realBuildings('10_10').slice(0, 10), tall = [...realBuildings('10_20')].sort((a, b) => b.heightM - a.heightM).slice(0, 6);
  const at = b => new T.Vector3(b.x, b.baseY + 3, b.z);
  /** 전차를 건물의 동쪽 벽에 대고 민다. */
  function push(b, frames, speed, ram) {
    const x = b.box[2], z = b.z, dir = new T.Vector3(-1, 0, 0);
    for (let i = 0; i < frames && b.state === 'intact'; i++) {
      Object.assign(tank.position, { x: x + 5, z });
      ram(b, 1 / 60, dir, new T.Vector3(x, b.baseY + 3, z), { linearVel: speed });
      g.step(1);
    }
  }
  const ours = (b, dt, dir, contact, drive) => field.ram(b, dt, 5, 0, 5, 6.2, drive, dir, contact);
  const escort = (b, dt, dir, contact) => note('breakInto', field.breakInto(b, dt, dir, contact));

  // ── 밀기 ──
  let tile = g.open('push', items);
  merged(tile, items);
  mark('합친 메쉬', tile);
  for (const [i, b] of tile.houses.slice(0, 4).entries()) {
    seedRandom(300 + i);
    push(b, 30, i % 2 ? 3 : .3, ours);
    mark('밀기 ' + i + ' 반 초', tile);
    push(b, 900, 3, ours);
    g.step(200);
    mark('밀기 ' + i + ' 끝', tile);
  }
  for (const [i, b] of tile.houses.slice(4, 6).entries()) { seedRandom(320 + i); push(b, 900, 0, escort); g.step(120); mark('호위전차 밀기 ' + i, tile); }
  field.restoreBuildings();
  mark('되돌림', tile);

  // ── 맞기 ──
  seedRandom(400);
  for (const b of tile.houses) { field.chip(b, at(b), { x: 0, z: 1 }, 25); field.beforeDamage(b, b.maxHp * .3); b.hp -= b.maxHp * .3; }
  g.step(4);
  mark('여러 채가 상함', tile);
  g.step(30);
  tile.houses[1].hp = tile.houses[1].maxHp * .2;
  g.step(30);
  mark('단면을 만듦', tile);
  for (const b of tile.houses.slice(3)) field.beforeCollapse(b, new T.Vector3(1, 0, 1), at(b));
  g.step(3);
  mark('여러 채가 무너지기 시작', tile);
  g.step(500);
  mark('여러 채가 무너짐', tile);

  // ── 지나치기와 되돌아오기 ──
  const view = new T.PerspectiveCamera(50, 1.6, 1, 2000);
  view.position.set(5000, 40, 5000); view.lookAt(6000, 0, 6000); view.updateMatrixWorld();
  Object.assign(tank.position, { x: 5000, z: 5000 });
  field.ruinView(view);
  field.trim(); field.trim();
  note('keep', field.keepRuins(tile));
  mark('지나침', tile);
  field.finishRuins();
  g.step(5);
  mark('떼어 둔 묶음을 치움', tile);
  field.closeBuildings(tile); field.tiles.delete('push');
  mark('조각을 닫음');
  tile = g.open('push', items);
  meshes.clear();
  merged(tile, items);
  g.step(20);
  mark('조각을 다시 엶', tile);
  const near = tile.houses[2];
  Object.assign(tank.position, { x: near.x, z: near.z });
  view.position.set(near.x, 40, near.z + 80); view.lookAt(near.x, 0, near.z); view.updateMatrixWorld();
  field.ruinView(view);
  note('keep', field.keepRuins(tile));
  field.trim();
  field.restoreBuildings();
  mark('다시 연 조각을 되돌림', tile);

  // ── 미리 떼기, 리허설, 무너지는 중에 닫기 ──
  seedRandom(500);
  field.rehearseCut(near.x, near.z);
  mark('리허설', tile);
  tank.rotation.y = Math.atan2(-1, 0);
  Object.assign(tank.position, { x: near.box[2] + 9, z: near.z });
  late.steeringPolicy.linearVel = 6;
  g.step(40);
  late.steeringPolicy.linearVel = 0;
  mark('달려가며 미리 뗌', tile);
  field.closeBuildings(tile); field.tiles.delete('push');
  meshes.clear();
  tile = g.open('tall', tall);
  for (const b of tile.houses) field.beforeCollapse(b, undefined, undefined);
  g.step(2);
  note('falling', field.fallingNow());
  mark('높은 건물 여섯', tile);
  field.closeBuildings(tile); field.tiles.delete('tall');
  g.step(400);
  mark('무너지는 중에 닫음');
  tile = g.open('tall', tall);
  mark('닫힌 채 무너진 건물', tile);
  field.restoreBuildings();
  field.floorDust(1, 2, 3, 6, 20);
  field.wreckDust({ x: 1, y: 2, z: 3 }, true);
  field.wreckDust({ x: 1, y: 2, z: 3 }, false);
  mark('바닥 먼지와 부서진 차', tile);
  globalThis.collapseHook = undefined;
  return out;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const out = await ways();
  if (process.argv.includes('--write')) writeFileSync(file, JSON.stringify(out, null, 1) + '\n');
  else {
    const golden = JSON.parse(readFileSync(file)), wrong = Object.keys(golden).filter(name => JSON.stringify(golden[name]) !== JSON.stringify(out[name]));
    console.log(wrong.length ? '다름: ' + wrong.join(', ') : `같음 ${Object.keys(golden).length}곳`);
    if (wrong.length) { console.log(golden[wrong[0]], out[wrong[0]]); process.exitCode = 1; }
  }
}
