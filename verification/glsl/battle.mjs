// 정본: [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 화면 없이 전투의 폭발 그림을 만드는 받침. 그리는 코드와 셰이더는 실제이고 소리, 피해, 건물 가림만 대신한다. `globalThis.lqCover` 가 참을 주는 네모는 건물에 가린 것이다.
import { registerHooks } from 'node:module';

const data = source => 'data:text/javascript,' + encodeURIComponent(source);
let state = 17;
/** 난수를 처음으로 되감는다. 모듈이 잡아 둔 `Math.random` 도 함께 되감도록 함수 하나만 쓴다. */
export const seed = (value = 17) => { state = value; };
const random = () => (state = state * 16807 % 2147483647) / 2147483647;

export async function effects() {
  globalThis.location ??= { search: '?battle&seed=17' };
  const pen = new Proxy({}, { get: () => () => ({ addColorStop() {} }) });
  globalThis.document ??= { createElement: () => ({ getContext: () => pen }) };
  Math.random = random;
  registerHooks({ resolve(id, context, next) {
    if (id.endsWith('/building-cover.js')) return { shortCircuit: true, url: data('let turn = 0; export const buildingCoverTurn = () => ++turn, coveredByBuildings = (camera, ...box) => globalThis.lqCover?.(box) ?? false;') };
    return next(id, context);
  } });
  const load = name => import(new URL('../../game-map/src/' + name, import.meta.url)), T = await import('three');
  const { field } = await import('../../game-mode/src/field/hook.js');
  Object.assign(field, { ready: true, clock: 0, land: () => 0, height: () => 0, near: () => [], waterDepth: () => 2, gap: () => 0 });
  const [{ billowPixels }, { makeDust }, { makeFlames, noiseMap }, { makeFlak }, { makeSprites }, { view, stages }, { movingRows }, { salvoArt, salvoStrips }, { makeRods }, { fordEffects }] = await Promise.all(
    ['render/billows.js', 'battle/dust.js', 'battle/flames.js', 'battle/flak.js', 'battle/sprites.js', 'render/effect-view.js',
      'battle/moving-rows.js', 'battle/salvo-art.js', 'battle/rods.js', 'battle/ford-effects.js'].map(load));
  const dust = makeDust(billowPixels(128)), noise = noiseMap(), flames = makeFlames(dust.shared, noise), flak = makeFlak(dust.shared, { installFlak: run => { field.flak = run; } }), sprites = makeSprites();
  sprites.share(dust.shared, noise, flames.sheet);
  dust.shared.sun.value.set(.5, .7, .5).normalize();
  const model = new T.BoxGeometry(.2, .2, 1);
  return {
    T, field, view, stages, dust, flames, flak, sprites, noise, movingRows, fordEffects,
    salvo: () => salvoArt(model, salvoStrips(), new T.DataTexture(new Uint8Array(4), 1, 1), { ...dust.shared, noise: { value: noise } }),
    rods: () => makeRods({ shared: dust.shared, noise }, {
      ready: () => field.ready, land: field.land, near: field.near, gap: field.gap,
      flame: field.flame, grain: field.grain, puff: field.puff, quake() {},
      getBlame: () => field.blame, setBlame: value => { field.blame = value; },
      getShake: () => 0, setShake() {},
      installRods: made => { field.rods = made; },
      clearRods: made => { if (field.rods === made) field.rods = undefined; },
      enemies: [], crushedWrecks: [], concreteDebris: [], fracturedChunks: [],
      damageEnemy() {}, damageBuilding() {}, spawnImpactExplosion() {},
      playRodDescent() {}, playRodImpact() {},
    }),
    /** 시각과 카메라를 정하고 보낼 것을 고른다. `tall` 은 그림의 세로 화소다. */
    look(camera, tall, clock = field.clock) {
      field.clock = clock; dust.update(clock); dust.shared.rim.tall.value = tall;
      view.look(camera, tall); dust.look(); flames.look(); flak.look(); sprites.sync(camera);
    },
  };
}
/** `from` 에서 `aim` 을 보는 카메라. `fov` 는 세로 시야각이다. */
export function lens(T, from, aim = [0, 0, 0], fov = 44) {
  const camera = new T.PerspectiveCamera(fov, 1, .5, 4000);
  camera.position.set(...from);
  if (!aim.some((value, k) => k !== 1 && value !== from[k])) camera.up.set(0, 0, -1);
  camera.lookAt(...aim);
  camera.updateMatrixWorld();
  return camera;
}
