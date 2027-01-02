// 정본: [공용 지도와 두 모드](../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
// 첫 화면처럼 전투를 만들어 두고, 투입·전투·탐색·재투입·치우기를 차례로 부른다. 땅은 평평하고 건물은 없다.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { any, openPage, stands } from './open.mjs';

// 빌드가 채우는 값이다(vite.config.js). 주소에 debug 를 준 투입만 치트 빌드로 열어 검사 손잡이를 건다.
globalThis.__LQ_CHEAT__ = false;
const file = path => JSON.parse(readFileSync(new URL('../../game-map/' + path, import.meta.url)));
export const operation = { origin: { id: 'jongno', name: '종로', at: [0, 0] }, yaw: 0, plan: 'short', names: ['신림동'], stops: [{ id: 'sillim_dong', name: '신림동', at: [400, 900] }], metres: 1200, fresh: true };

/** `search` 는 주소에 더할 값, `start` 는 이어 할 자리, `signal` 은 투입을 그만두는 신호다. */
export async function openedBattle({ search = '', start, flight = true, signal, world: own } = {}) {
  const { make } = openPage('/game-map/battle.html?battle=1&city=seoul&seed=7' + search), src = '../../game-map/src/';
  globalThis.__LQ_CHEAT__ = new URLSearchParams(location.search).has('debug');
  await import(src + 'shared/copy/language.fixture.js');
  const [{ openBattle }, { tileFrame }, { cityFor }] = await Promise.all(['battle/index.js', 'mapped/tile-index.js', 'mapped/city.js'].map(path => import(src + path)));
  const index = file('public/cities/seoul/tiles/index.json'), city = cityFor(new URLSearchParams('city=seoul')), wall = () => new THREE.MeshStandardMaterial();
  const renderer = any({
    domElement: make('canvas'), coordinateSystem: THREE.WebGLCoordinateSystem, xr: { enabled: false }, properties: { has: () => false, get: () => ({}) }, info: { render: {}, memory: {}, programs: [] },
    capabilities: { getMaxAnisotropy: () => 1, maxTextureSize: 8192 }, getRenderTarget: () => null, getClearColor: color => color, getDrawingBufferSize: size => size.set(innerWidth, innerHeight), compileAsync: async () => {},
  });
  const world = any({ scene: new THREE.Scene(), props: new THREE.Group(), frame: tileFrame(index, 'jongno'), mats: any({ facades: [wall(), wall()] }), ground: () => 0, roadAt: () => undefined, inDrawReach: () => true, ...own });
  stands.add(world.frame);
  const light = { sun: { turn: 0, intensity: 9, position: [1, 2, 1] } };
  return openBattle({ renderer, world, sun: new THREE.DirectionalLight(), tiles: { index, region: 'jongno', base: '/game-map/cities/seoul/', city, battle: false }, start: { at: [0, 0], yaw: 0, seed: 7, ...start }, models: any(), flight, signal, prepare: async work => work?.(), initialLight: light });
}

/** 투입해서 `steps` 걸음을 달린다. */
export function fight(battle, steps) {
  battle.deploy(operation);
  battle.enter();
  battle.activate();
  for (let i = 1; i <= steps; i++) battle.step(i * 1000 / 60);
}
