// 정본: [거리별로 그리는 것](../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 작은 부품의 거리 단계(game-map/src/world-real/detail-range.js)를 카메라·전차·시간마다 돌리고, 묶음마다 그린 수·자리·디더와 켠 칸을 적는다.
// 씨앗을 고정한 판을 컴퓨터와 휴대폰, 탐색과 전투로 돌린다. 다시 적기: node verification/detail-range/record.mjs
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';

// 휴대폰 판은 같은 파일을 `?touch` 로 한 번 더 불러 기기 값만 바꾼다.
registerHooks({
  resolve(id, context, next) { const found = next(id, context); return context.parentURL?.endsWith('?touch') && id.startsWith('.') ? { ...found, url: found.url + '?touch' } : found; },
  load(url, context, next) { return url.endsWith('/picture-size.js?touch') ? { format: 'module', source: 'export const touch = true;', shortCircuit: true } : next(url, context); },
});
const { box } = await import('../../game-map/src/world-real/detail-range/boxes.js');
const source = new URL('../../game-map/src/world-real/detail-range.js', import.meta.url).href;

const roller = seed => { let a = seed * 0x9E3779B1 | 0; return () => { a = a + 0x6D2B79F5 | 0; let v = Math.imul(a ^ a >>> 15, 1 | a); v = v + Math.imul(v ^ v >>> 7, 61 | v) ^ v; return ((v ^ v >>> 14) >>> 0) / 4294967296; }; };
const sum = (...arrays) => { const hash = createHash('sha256'); for (const array of arrays) if (array) hash.update(typeof array === 'string' ? array : Buffer.from(array.buffer, array.byteOffset, array.byteLength)); return hash.digest('hex').slice(0, 10); };

/** 이름마다 묶음을 세운다: 먼 모습을 상자로 적은 차와 전신주와 거리 상자, 한 벌인 가로등과 정류장, 두 벌로 선 명소. */
function town(roll, builds) {
  const group = new THREE.Group(), near = (x, z) => new THREE.Matrix4().makeRotationY(x).setPosition(x, 1, z);
  const spots = (count, wide = 900) => Array.from({ length: count }, () => near((roll() - .5) * wide, (roll() - .5) * wide));
  const stand = (name, matrices, range, { colors = false, size = 2, ready = false, far } = {}) => {
    const material = new THREE.MeshStandardMaterial({ name }), make = () => { builds.push(name); return new THREE.BoxGeometry(size, size, size); };
    const mesh = new THREE.InstancedMesh(ready ? make() : new THREE.BufferGeometry(), material, matrices.length), empty = mesh.geometry;
    empty.addEventListener('dispose', () => builds.push('버림' + (empty.attributes.lodDither ? ' 디더째' : '')));
    matrices.forEach((matrix, i) => { mesh.setMatrixAt(i, matrix); if (colors) mesh.setColorAt(i, new THREE.Color(roll(), roll(), roll())); });
    mesh.name = name; if (!ready) mesh.userData.make = make; if (range) mesh.userData.range = range; if (far) mesh.userData.far = far;
    group.add(mesh);
  };
  const cube = (...size) => box(size, [0, 0, 0], '#ffffff', { paint: true }), body = { lod: [cube(2, 1, 2), cube(1, 2, 1)], impostor: [cube(4.5, 2, 2)] }, rod = { lod: [cube(2, 2, 2)], impostor: [cube(1, 2, 1)] }, block = { lod: [], impostor: [cube(2, 2, 2)] };
  const cars = spots(40, 500), poles = spots(30, 600), halls = spots(5, 1600);
  stand('Car paint', cars, undefined, { colors: true, far: body });
  stand('Utility poles', poles, undefined, { far: rod });
  stand('Street lamps', spots(25, 700)); stand('Bus stops', spots(12), [0, 260]); stand('Street boxes', spots(20, 400), undefined, { ready: true, far: block }); stand('Signal light', spots(6, 300));
  stand('Seoul civic buildings', halls, [0, 400], { size: 60 }); stand('Seoul civic buildings', halls, [400, 2400], { size: 60 }); stand('Woods', spots(5));
  const merged = (name, triangles, indexed, marks) => {
    const at = new Float32Array(triangles * 9), geometry = new THREE.BufferGeometry();
    for (let i = 0; i < triangles; i++) { const x = (roll() - .5) * 900, z = (roll() - .5) * 900; for (let k = 0; k < 3; k++) at.set([x + roll() * 6, roll() * 9, z + roll() * 6], i * 9 + k * 3); }
    geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
    if (indexed) geometry.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: triangles * 3 }, (_, i) => triangles * 3 - 1 - i), 1));
    Object.assign(geometry.userData, marks);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ name })); mesh.name = name; mesh.castShadow = indexed; mesh.receiveShadow = !indexed; group.add(mesh);
  };
  merged('Building trims', 400, true, { owners: 'owners' }); merged('Road kerbs', 9000, false, { kept: true }); merged('Walls', 5, true, {});
  group.position.set(roll() * 40, 0, roll() * 40); group.updateMatrixWorld(true);
  return group;
}

function shown(group) {
  const line = [], hash = [];
  group.traverse(mesh => {
    if (!mesh.isMesh) return;
    if (mesh.isInstancedMesh) {
      const cover = mesh.geometry.attributes.lodDither;
      line.push(`${mesh.count}${mesh.visible ? '' : '숨'}${mesh.frustumCulled ? '틀' : ''}${mesh.userData.make ? '빈' : ''}`);
      hash.push(mesh.instanceMatrix.array.slice(0, mesh.count * 16), mesh.instanceColor?.array.slice(0, mesh.count * 3), cover?.array.slice(0, mesh.count), `${mesh.instanceMatrix.version} ${mesh.instanceColor?.version} ${cover?.version} ${mesh.material.customProgramCacheKey().split('|').slice(1)} ${mesh.layers.mask} ${mesh.boundingSphere?.radius}`);
    } else {
      const { boundingBox, boundingSphere, index, userData } = mesh.geometry;
      hash.push(index?.array, `${mesh.name} ${mesh.visible} ${mesh.layers.mask} ${mesh.castShadow} ${mesh.receiveShadow} ${boundingBox && [...boundingBox.min, ...boundingBox.max]} ${boundingSphere?.radius} ${userData.owners} ${userData.kept}`);
      if (userData.spans) hash.push(...['start', 'sizes', 'boxes', 'asleep'].map(key => userData.spans[key]), String(userData.spans.count));
    }
  });
  let on = 0, all = 0; group.traverse(mesh => { if (mesh.isMesh && !mesh.isInstancedMesh) { all++; if (mesh.visible) on++; } });
  return `${line.join(' ')} · 칸 ${on}/${all} · ${sum(...hash)}`;
}

async function session(seed, { touch, kept, packed }, each) {
  const { makeDetailRange, squareSteps, cutIntoSquares } = await import(source + (touch ? '?touch' : '')), roll = roller(seed), pick = list => list[Math.floor(roll() * list.length)];
  const builds = [], took = [], group = town(roll, builds), label = `${seed}${touch ? ' 휴대폰' : ''}${kept ? ' 전투' : ''}${packed ? ' 한 덩이' : ''}`;
  const range = makeDetailRange(group, { carRadius: 3, packed, ...(kept && { kept: mesh => took.push(mesh.name) }) });
  each(`${label} · 세움 | ${shown(group)} | 받아 둠 ${took.length}`);
  const close = new THREE.PerspectiveCamera(47, 16 / 9, .8, 9500), over = new THREE.OrthographicCamera(-500, 500, 300, -300, -3000, 7000), tank = new THREE.Vector3(), target = new THREE.Vector3();
  let time = 1, fighting = kept, camera = close, heading = roll() * 6;
  const buffer = { matrix: new Float32Array(16), color: new Float32Array(3), receive: (mesh, matrix, color) => took.push(mesh.name + sum(matrix, color)) };
  const look = () => { heading += (roll() - .5) * .6; close.position.set(tank.x - Math.sin(heading) * 14, 9, tank.z - Math.cos(heading) * 14); close.lookAt(tank); close.updateMatrixWorld(true); };
  const go = (label_, run) => { const before = builds.length, had = took.length; let said = run() ?? ''; if (typeof said === 'object') said = JSON.stringify(said); each(`${label} · ${label_} | ${shown(group)} | 만듦 ${builds.slice(before).join(',')} 받음 ${took.length - had} ${sum(took.slice(had).join())} ${said}`); };
  const update = () => range.update(camera, target, fighting ? tank : undefined, time, pick([undefined, close]));
  if (roll() < .5) go('투입 준비', () => [...range.prepareBattle(0, 0)].map(mesh => mesh?.name ?? '-').join());
  for (let i = 0; i < 46; i++) {
    const act = Math.floor(roll() * 15);
    if (act < 6) go('달림', () => { time += pick([.016, .1, .3]); tank.x += (roll() - .3) * 30; tank.z += (roll() - .5) * 30; target.copy(tank); look(); update(); });
    else if (act < 8) go('섬', () => { time += .05; look(); update(); });
    else if (act === 8) go('위에서', () => { camera = over; over.zoom = pick([1, 3]); time += .1; const was = fighting; fighting = false; update(); over.zoom = pick([1, 3]); update(); camera = close; fighting = was; });
    else if (act === 9) go('전투와 탐색', () => { fighting = kept && !fighting; time += .1; look(); update(); });
    else if (act === 10) go('비켜 서기', () => { const to = new THREE.Vector3(close.position.x + (roll() - .5) * 700, 0, close.position.z + (roll() - .5) * 700); range.keepClear(close.position, to); fighting = roll() < .2 && kept; for (let k = 0; k < 9; k++) update(); });
    else if (act === 11) go('비켜 서기 끝', () => { range.keepClear(); update(); });
    else if (act === 12) go('빼기', () => { const x = tank.x + (roll() - .5) * 80, z = tank.z, far = pick([20, 60, Infinity]), test = (px, pz, mesh, matrices, at) => mesh.name !== 'Bus stops' && matrices[at + 15] === 1 && Math.hypot(px - x, pz - z) < Math.min(far, 90);
      const taken = roll() < .5 ? range.take(test, [x, z, far], buffer) : roll() < .3 ? range.take(test) : range.take(test, [x, z, far]); update(); return taken?.map(each => each.mesh.name + sum(each.matrix, each.color)); });
    else if (act === 13 && roll() < .4) go('그 자리에서 준비', () => { update(); const names = [...range.prepareBattle(tank.x, tank.z)].map(mesh => mesh?.name ?? '-'); update(); return names.join(); });
    else if (act === 13) go('준비', () => { const steps = roll() < .5 ? range.prepareBattle(tank.x, tank.z) : range.prepareExplore(tank.x, tank.z), names = []; for (const mesh of steps) { names.push(mesh?.name ?? '-'); if (roll() < .2) break; } update(); return names.join(); });
    else go('더 세움', () => { const more = town(roll, builds); group.add(more); group.updateMatrixWorld(true); if (roll() < .5) range.add(more); else { let steps = 0; for (const step of range.addSteps(more)) { void step; if (++steps > 3 && roll() < .1) break; } } update(); });
  }
  if (seed === 1) {
    const at = Float32Array.from({ length: 300000 * 3 }, () => (roll() - .5) * 700), geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()), half = squareSteps(mesh, packed); half.next(); half.return();
    let steps = 0; const run = squareSteps(mesh, packed); while (!run.next().done) steps++;
    each(`${label} · 큰 것 나누기 | 쉰 수 ${steps} | ${sum(...cutIntoSquares(mesh).map(part => part.geometry.index.array))}`);
  }
}

export async function sessions() {
  const out = [], each = line => out.push(line);
  for (const touch of [false, true]) for (const kept of [false, true]) for (const packed of [false, true]) for (const seed of [1, 2, 3, 4]) await session(seed, { touch, kept, packed }, each);
  return out.join('\n') + '\n';
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(process.argv[2] ?? new URL('golden.txt', import.meta.url), await sessions());
