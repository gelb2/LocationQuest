// 시험에서 32기종의 적을 게임 코드로 조립하는 준비. 모형과 재질은 진짜이고 그림만 비었다. 모듈은 지도 빌드(vite 의 battle-modules)와 같이 바꿔 끼운다.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const at = path => new URL(path, import.meta.url).href;
const quiet = 'data:text/javascript,' + encodeURIComponent('export const AUDITION = []; export const audio = new Proxy({ lib: {} }, { get: (own, name) => own[name] ??= () => {} });');
registerHooks({ resolve(id, context, next) {
  if ((context.parentURL ?? '').includes('/game-mode/src/')) {
    if (id.endsWith('/compat/three.js')) return next(at('./render/three.js'), context);
    if (id.endsWith('/scene.js')) return next(at('./battle/scene.js'), context);
    if (id.endsWith('/audio/index.js')) return { shortCircuit: true, url: quiet };
  }
  return next(id, context);
} });
await import('./battle/three.js');
const { bindCanvas } = await import('./battle/host.js');
bindCanvas({ style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }), addEventListener() {} });
const { loadGame } = await import('./battle-game.fixture.mjs');
const { game, mode, done, closeEnemySession } = await loadGame();
export { game, mode, done };
let modelParts, layout, raise;
export let fleet, assets;
try {
  ({ modelParts } = await mode('enemies/factory/model.js'));
  ({ layout } = await mode('enemies/factory/skin.js'));
  ({ raise } = await mode('enemies/factory/skeletons.js'));
  ({ fleet } = await mode('enemies/units/index.js'));
  assets = await mode('enemies/assets.js');
  for (const name of ['enemies/jet-art.js', 'enemies/station.js', 'world/city.js']) await mode(name);
} finally {
  try { closeEnemySession(); } finally { done(); }
}
const T = await import('three'), { cardRenderer } = await import('./cards.fixture.mjs'), units = await import('./battle/units.js');
// 게임의 프레임을 돌리는 준비가 대신 세운 장면에 달아 둔 것을 전투의 장면으로 옮긴다.
(await import('./battle/scene.js')).scene.draw(assets.enemyGroup);
// 땅은 높이 0의 판이다.
(await mode('field/hook.js')).field.height ??= () => 0;

const slims = JSON.parse(readFileSync(new URL('../../game-mode/src/enemies/slim.json', import.meta.url)));
const picture = () => ({ width: 1, height: 1, close() {} });
/** 작업자가 보내는 것과 같은 꼴의 모형. */
function modelOf(spec, slims) {
  const yard = raise(spec.kind, spec, 0), sheet = layout(yard.parts, 256);
  const pack = ({ attributes, index }) => ({ attributes: Object.entries(attributes).map(([name, { array, itemSize }]) => [name, array, itemSize]), index: index?.array });
  const tiers = [0, 1, 2].map(tier => {
    const { meshes, shape } = modelParts(spec, tier, sheet, tier ? undefined : yard, slims[spec.id]?.[tier]);
    if (shape.bands) shape.bands = shape.bands.map(pack);
    if (shape.track) shape.track = { ...shape.track, shoe: pack(shape.track.shoe) };
    return { meshes: meshes.map(mesh => ({ ...mesh, geometry: pack(mesh.geometry) })), shape };
  });
  return { art: { color: picture(), normal: picture(), surface: picture() }, tiers };
}
/** `list` 는 만들 기종의 [{ kind, spec }]. 기본은 모든 기종이다. `pass` 는 로딩에서 그려 보는 자리, `cards` 는 그림판까지 찍을지, `whole` 은 줄이지 않은 모형을 쓸지다. */
export async function stockAll({ list = Object.entries(fleet).flatMap(([kind, specs]) => specs.map(spec => ({ kind, spec }))), pass = { draw: async () => {}, material: () => new T.MeshDepthMaterial() }, cards = false, whole = false, companions = [] } = {}) {
  const models = { first: [list, []], sizes: [256, 64], lanes: 1, wave: 6, ahead() {}, dispose() {}, model: async spec => accept => accept(modelOf(spec, whole ? {} : slims)) };
  const made = units.stockUnits(cardRenderer({ reads: cards }), models, async step => step());
  for (const art of companions) made.accompany(art);
  await made.initial(pass, pass, pass);
  if (cards) await made.cards.settled();
  return made;
}
