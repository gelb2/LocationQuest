// 정본: [지도 조작](../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
// 지도 카메라(game-map/src/world-real/camera.js)를 손가락·마우스·단추·비행으로 움직이고, 걸음마다 눈과 목표의 자리와 배율을 적는다.
// 씨앗을 고정한 판을 지도 종류마다 돌린다. 다시 적기: node verification/map-camera/record.mjs
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';

const roller = seed => { let a = seed * 0x9E3779B1 | 0; return () => { a = a + 0x6D2B79F5 | 0; let v = Math.imul(a ^ a >>> 15, 1 | a); v = v + Math.imul(v ^ v >>> 7, 61 | v) ^ v; return ((v ^ v >>> 14) >>> 0) / 4294967296; }; };
const at = v => v.toArray().map(n => +n.toFixed(3)).join(',');
class Page extends EventTarget {
  heard = 0; style = {}; clientWidth = 1280; clientHeight = 720; ownerDocument = this;
  addEventListener(type, run, options) { this.heard++; super.addEventListener(type, run, options); }
  removeEventListener(type, run, options) { this.heard--; super.removeEventListener(type, run, options); }
  getRootNode() { return this; } setPointerCapture() {} releasePointerCapture() {} hasPointerCapture() { return true; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 1280, height: 720 }; }
}
// 높은 건물이 바둑판으로 선 동네.
const ground = (x, z) => Math.sin(x / 90) * 6 + z / 200, roofAt = (x, z) => (Math.abs(x % 60) < 14 && Math.abs(z % 60) < 14 ? 12 + Math.abs(Math.round(x / 60) * 7 + Math.round(z / 60) * 5) % 38 : -Infinity);
const boards = { center: new THREE.Vector3(30, 4, -20), base: { w: 620 } };
const kinds = {
  구역: {}, '좁은 화면': { narrow: true, reduced: true }, 서울: { free: true, peak: 60 }, 디오라마: { board: boards }, '돌린 디오라마': { board: boards, azimuth: 415 },
  '찍을 자리': { shot: target => target.x > 0 ? { target: [target.x + 5, 8, target.z], eye: [target.x + 30, 20, target.z + 25], zoom: target.z > 0 ? 3.4 : undefined } : undefined }, '지붕 없음': { roofAt: undefined },
};

async function session(kind, seed, each) {
  const { mappedCamera } = await import('../../game-map/src/world-real/camera.js');
  const rule = await import('../../game-map/src/world-real/camera/explore-zoom.js');
  const roll = roller(seed), pick = list => list[Math.floor(roll() * list.length)], canvas = new Page(), label = `${kind} ${seed}`;
  let changes = 0, now = 1000, down = 120;
  const map = mappedCamera(canvas, [-420, -300, 380, 340], { rule, ground, roofAt, changed: () => { changes++; }, ...kinds[kind] });
  map.resize(1280, 720); map.reset();
  const go = (name, run) => {
    let said; try { said = run(); } catch (error) { said = '오류 ' + error.message; }
    const { camera } = map, { close, target, offset, zoom } = map.state;
    each(`${label} · ${name} | ${close ? '가까이' : '위'}${map.flying ? ' 비행' : ''} 눈 ${at(camera.position)} 목표 ${at(map.target)} 돌림 ${camera.quaternion.toArray().map(n => n.toFixed(4)).join()} 배율 ${zoom.toFixed(3)} 투영 ${camera.projectionMatrix.elements.reduce((all, n) => (all * 31 + n * 1e4) % 1e9, 7).toFixed(0)} 화각 ${camera.fov ?? [camera.left, camera.top].map(n => n.toFixed(1))} 층 ${camera.layers.mask} ${Boolean(camera.userData.mapAerial)} | 알림 ${changes} 듣기 ${canvas.heard} ${target.length + offset.length}${said ? ' ' + said : ''}`);
    changes = 0;
  };
  const tick = (count = 1) => { for (let i = 0; i < count; i++) { now += 16; map.update(now); } };
  const finger = (type, pointerId, x, y, more = {}) => canvas.dispatchEvent(Object.defineProperties(new Event(type), Object.fromEntries(Object.entries({ pointerId, clientX: x, clientY: y, pageX: x, pageY: y, pointerType: 'touch', button: 0, ...more }).map(([key, value]) => [key, { value }]))));
  go('처음', () => {});
  const street = exact => ({ target: [roll() * 200 - 100, 6, roll() * 200 - 100], eye: [roll() * 200 - 100, 9, roll() * 200 - 100], exact });
  let saved = map.state;
  const acts = {
    '한 손가락': () => { finger('pointerdown', 1, 600, 300); finger('pointermove', 1, 600 + roll() * 300 - 150, 300 + roll() * 300 - 150); tick(); finger('pointerup', 1, 0, 0); tick(4); },
    '두 손가락': () => { finger('pointerdown', 1, 500, 300); finger('pointerdown', 2, 700, 320); for (let i = 0; i < 5; i++) { finger('pointermove', 1, 500 - roll() * 90, 300 + roll() * 60); finger('pointermove', 2, 700 + roll() * 90, 320 + roll() * 60); } finger('pointermove', 9, 1, 1); tick(); if (roll() < .4) { finger('pointerdown', 3, 20, 20); finger('pointermove', 3, 60, 20); finger(pick(['pointerup', 'pointercancel']), 3, 0, 0); finger('pointermove', 2, 640, 400); } finger('pointerup', 1, 0, 0); finger('pointermove', 2, 1, 1); finger('pointerup', 2, 0, 0); tick(3); },
    마우스: () => { const mouse = { pointerType: 'mouse', button: pick([0, 2]) }; finger('pointerdown', 5, 600, 300, mouse); finger('pointermove', 5, 600 + roll() * 400 - 200, 300 + roll() * 300 - 150, mouse); finger('pointerup', 5, 0, 0, mouse); tick(3); },
    확대: () => { map.zoom(pick([.4, .8, 1.3, 2.2])); }, 가까이: () => { map.detailView(); tick(2); }, 처음으로: () => { map.reset(); tick(); },
    '장소 고름': () => { map.focus({ point: [roll() * 600 - 300, roll() * 500 - 250], baseY: 5 }, pick([undefined, street(false), street(true)])); if (roll() < .7) map.detailView(); tick(); },
    '동네로': () => { map.moveTo([roll() * 700 - 350, roll() * 600 - 300]); tick(); },
    비행: () => { if (roll() < .8) map.detailView(); map.arrive(); tick(pick([1, 40, 90, 150, 260])); if (roll() < .4) acts['두 손가락'](); if (roll() < .3) map.land(); },
    '비행 이어짐': () => tick(pick([20, 60, 230])),
    휠: () => { const count = pick([1, 12, 60]); if (roll() < .5) map.reset(); for (let i = 0; i < count; i++) { canvas.dispatchEvent(Object.defineProperties(new Event('wheel', { cancelable: true }), { deltaY: { value: down }, deltaMode: { value: 0 }, clientX: { value: 640 }, clientY: { value: 360 }, ctrlKey: { value: false } })); tick(); } down = -down; },
    '놓았다 쥠': () => { map.release(); acts.마우스(); if (roll() < .7) map.resume(); acts['두 손가락'](); map.resume(); },
    '고른 뒤 되돌림': () => { map.focus({ point: [40, 30], baseY: 5 }, street(false)); map.restore(saved); map.detailView(); tick(); },
    '렌즈': () => map.lens(pick([undefined, 24, 70])), '화면 크기': () => map.resize(...pick([[1280, 720], [390, 780], [900, 900]])),
    적어둠: () => { saved = map.state; }, 되돌림: () => { map.restore(saved); tick(2); },
    '전투에서 받음': () => { const camera = new THREE.PerspectiveCamera(pick([38, 60]), 1); camera.position.set(roll() * 200, 30, roll() * 200); map.release(); finger('pointerdown', 1, 1, 1); finger('pointerdown', 2, 50, 50); finger('pointermove', 2, 90, 90); finger('pointerup', 1, 0, 0); finger('pointerup', 2, 0, 0); if (roll() < .3) map.resume(); map.adopt(camera, new THREE.Vector3(roll() * 200, 3, roll() * 200), pick([undefined, true])); tick(); },
    '목표 옮김': () => { map.target.x += (roll() - .5) * 1500; map.target.y += (roll() - .5) * 500; tick(3); },
  };
  const names = Object.keys(acts);
  for (let i = 0; i < 90; i++) { const name = pick(names); go(name, acts[name]); }
  go('치움', () => map.dispose());
}

export async function sessions() {
  const out = [], kept = globalThis.window; globalThis.window ??= { devicePixelRatio: 1, addEventListener() {}, removeEventListener() {} }; Object.assign(globalThis, { innerWidth: 1280, innerHeight: 720 });
  try { for (const kind in kinds) for (const seed of [1, 2, 3, 4]) await session(kind, seed, line => out.push(line)); }
  finally { if (kept === undefined) delete globalThis.window; }
  return out.join('\n') + '\n';
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(process.argv[2] ?? new URL('golden.txt', import.meta.url), await sessions());
