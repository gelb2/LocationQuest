// 정본: [지도 전투](../../design/BATTLE-CANON.md)
// 화면 없이 건물 파괴를 돌리는 받침. ruins·crumble·cut·torn 과 지도의 건물 조립은 실제 코드이고, 장면·소리·전차만 대신한다.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';

const url = source => 'data:text/javascript,' + encodeURIComponent(source);
const game = '../../../game-mode/src/';
const stubs = new Map([
  [game + 'audio/index.js', `export const audio = { playBuildingCollapse() {}, playBuildingChip() {} };`],
  [game + 'field/hook.js', `export const field = { clock: 1, tick: 1 };`],
  [game + 'late.js', `export const late = { camShake: 0, steeringPolicy: { linearVel: 0, vL: 0, vR: 0, pitchVel: 0, rollVel: 0 } };`],
  [game + 'tank/hull.js', `export const tankRoot = { position: { x: 0, y: 0, z: 0 }, rotation: { y: 0 } };`],
  [game + 'world/buildings.js', `
    import * as T from '${import.meta.resolve('three')}';
    const material = () => new T.MeshStandardMaterial();
    export const concreteDebris = [], fracturedChunks = [], fallingTiers = [], refBuildings = new Set();
    export const bldDmgMat = material(), exposedCoreMat = material(), rebarMat = material(), rubbleMat = material(), winMat = material();
    export const debrisGeo = new T.BoxGeometry(), rebarGeo = new T.CylinderGeometry(.06, .06, 1, 5), rubbleGroup = new T.Group();
    export const debris = { prepare() {} };
    export function buildInternalCore(w, h, d, core = new T.Group()) { if (!core.children.length) for (let i = 0; i < 2; i++) core.add(new T.Mesh(new T.BoxGeometry(), exposedCoreMat)); return core; }
    export function collapseBuilding(b, dir, at) { globalThis.collapseHook?.(b, dir, at); }`],
  ['./scene.js', `export const camera = { projectionMatrix: null }; export const batches = { reserve(...asked) { globalThis.batchAsked?.('묶음', ...asked); }, preparePages(size) { globalThis.batchAsked?.('여분', size); }, rubblePool(size) { globalThis.batchAsked?.('자리', size);
    return { put(owner, geometry, material, transform, hue) { const p = transform.position, s = transform.scale, q = transform.rotation; globalThis.scrapPut?.(geometry.type, material.name, p.x, p.y, p.z, q.x, q.y, q.z, s.x, s.y, s.z, hue); owner.points.push(p.x, p.y, p.z, Math.max(s.x, s.z), hue); owner.scraps.push(true); },
      erase(owner, i) { owner.scraps[i] = false; }, clear(owner) { owner.scraps.length = owner.points.length = 0; }, spare: () => 19200, dispose() {} }; } };`],
]);

registerHooks({
  resolve(id, context, next) {
    const from = context.parentURL ?? '';
    if (stubs.has(id) && /\/game-map\/src\/battle\/[^/]+$/.test(from)) return { shortCircuit: true, url: url(stubs.get(id)) };
    return next(id, context);
  },
});
const module = path => import(new URL('../../game-map/src/' + path, import.meta.url));
const T = await import('three');

/** Math.random 을 고정 씨앗으로 바꾼다. 모듈이 `const r = Math.random` 으로 잡아 둔 것도 함께 되감도록 함수는 하나만 쓴다. */
let state;
const seeded = () => (state = state * 16807 % 2147483647) / 2147483647;
export function seedRandom(seed = 20261222) {
  state = seed;
  Math.random = seeded;
}

const tilesAt = new URL('../../game-map/public/tiles/', import.meta.url);
/** 서울 공용 지도의 실제 조각에서 건물을 읽는다. */
export function realBuildings(tile) {
  const dir = new URL(tile + '/', tilesAt), name = readdirSync(dir).find(f => /^structures-.*\.json$/.test(f));
  return JSON.parse(readFileSync(new URL(name, dir))).data.buildings.map(item => ({ ...item, baseY: 0 }));
}

/** `extra` 는 지도가 전투에 주는 것(옥상 물건, 벽에 달린 것, 가림 번호)을 더하거나 바꾼다. `walls` 는 외벽 재질의 수다. */
export async function battle(extra, walls = 16) {
  // 금을 그리는 묶음의 대역. 기록에는 three.js 물체의 번호와 난수의 차례가 들어 있어 물체를 더 만들지 않는다.
  const cracks = { instanceMatrix: new T.InstancedBufferAttribute(new Float32Array(64 * 16), 16), userData: {}, removeFromParent() {} };
  const { field } = await import(url(stubs.get(game + 'field/hook.js')));
  const scene = await import(url(stubs.get(game + 'world/buildings.js')));
  const { gap, wireGround } = await module('battle/ground.js');
  const { wireRuins } = await module('battle/ruins.js');
  const cut = await module('battle/cut.js');
  const { wallCracks } = await module('battle/wall-damage.js');

  const materials = new Map(), material = name => { if (!materials.has(name)) { const m = new T.MeshStandardMaterial(); m.name = name; materials.set(name, m); } return materials.get(name); };
  // 외벽은 게임처럼 멀어진 단계의 셰이더를 갖는다.
  const { staged } = await module('world-real/stage-paint.js');
  const facades = Array.from({ length: walls }, (_, i) => staged(material('facade' + i), 'wall', () => {}));
  // 기초의 재질은 기록을 적은 뒤에 생겼다. three.js 물체의 번호가 난수를 쓰므로, 무너질 때 처음 만들면 난수의 차례가 밀린다.
  material('foundation');
  const mats = new Proxy({ facades }, { get: (target, key) => target[key] ?? (typeof key === 'string' ? material(key) : undefined) });

  const effects = createHash('sha256');
  let sinking = true, puffs = 0, grains = 0;
  const feed = (...values) => { if (!sinking) return; effects.update(values.map(v => Array.isArray(v) ? v.join(',') : String(v)).join(' ') + '\n'); };
  wireGround({ frame: { half: 480, size: 960, at: () => '' }, ground: () => 0 });
  // 바닥에 놓는 파편의 자리·기울기·크기·색.
  globalThis.scrapPut = (...values) => feed('s', ...values);
  Object.assign(field, {
    land: () => 0, gap, shade() {}, layer() {}, onCollapse() {}, shock() {},
    puff: (...a) => { puffs++; feed('p', ...a); }, grain: (...a) => { grains++; feed('g', ...a); },
    crack(b, x, y, z, nx, nz, size) { feed('c', x, y, z, nx, nz, size); },
    wallCracks: wallCracks(Array.from({ length: 64 }, () => new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial())), cracks),
    tiles: new Map(),
  });
  const world = { mats, inDrawReach: () => true, ground: () => 0, props: { drop() {} }, again() {}, ...extra };
  cut.stockPieces();
  wireRuins(null, world);
  const { tankRoot: tank } = await import(url(stubs.get(game + 'tank/hull.js'))), { late } = await import(url(stubs.get(game + 'late.js')));
  const closers = [];
  field.reservePieces(null, { defer: close => closers.push(close) });

  /** 조각 하나를 연다. 건물 기록은 전투가 만든다. */
  function open(id, buildings) {
    const tile = { id, offset: [0, 0], state: 'built', replaced: new Set(), terrainAt: () => 0, data: { structures: { buildings } } };
    field.tiles.set(id, tile);
    field.openBuildings(tile);
    field.layRuins(0, 0);
    return tile;
  }
  /** 화면에 서 있는 삼각형 전체. 같은 입력이면 같은 값이어야 한다. 어느 칸에 몇 토막으로 나눠 담았는지는 보지 않는다. */
  const bits = new Uint32Array(1), float = new Float32Array(bits.buffer);
  function shapes() {
    let triangles = 0;
    const sum = new Uint32Array(4);
    for (const shell of scene.rubbleGroup.children) {
      const mesh = shell.children[0];
      if (!mesh?.geometry.userData.cutSlot) continue;
      const { geometry } = mesh, { start, count } = geometry.drawRange;
      if (!count || !Number.isFinite(count) || !mesh.visible) continue;
      shell.updateMatrixWorld();
      if (!shell.visible) continue;
      // 조각의 원점은 버퍼 값에 더해 세계 좌표로 본다. 토막마다 원점이 같아 값이 갈리지 않는다.
      const head = [geometry.userData.kind, mesh.material?.name, mesh.position.toArray(), ...shell.matrix.elements].join();
      // 마감 값(skin·tint·trim)은 설정이 있는 건물의 벽만 싣는다. 비어 있으면 견주지 않는다.
      const bare = geometry.userData.kind === 'wall' && !geometry.attributes.tint.array[start * 4], finish = new Set(['skin', 'tint', 'trim']);
      const attributes = Object.entries(geometry.attributes).filter(([name]) => name !== 'coverOwner' && name !== 'pieceSlot' && !(bare && finish.has(name)));
      let seed = 2166136261;
      for (const char of head) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
      for (let first = 0; first < count; first += 3) {
        let x = seed, y = seed ^ 0x5bd1e995;
        for (const [, { array, itemSize }] of attributes) for (let i = (start + first) * itemSize; i < (start + first + 3) * itemSize; i++) {
          float[0] = array[i];
          x = Math.imul(x ^ bits[0], 16777619); y = Math.imul(y + bits[0], 2246822519);
        }
        sum[0] += x; sum[1] += y; sum[2] ^= Math.imul(x, y | 1); sum[3] += Math.imul(x ^ (x >>> 15), 2654435761);
        triangles++;
      }
    }
    return { used: triangles, hash: createHash('sha256').update(new Uint8Array(sum.buffer)).digest('hex') };
  }
  return {
    T, field, mats, cut, open, shapes, scene, tank, late,
    step(frames = 1, dt = 1 / 60) { for (let i = 0; i < frames; i++) { field.clock += dt; field.tick++; field.updateRuins(dt); } },
    effects: () => ({ puffs, grains, hash: effects.copy().digest('hex') }),
    quiet() { sinking = false; },
  };
}
