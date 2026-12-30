// 정본: [무장고](../../design/BATTLE-CANON.md#무장고)
// 무장고를 열어 고르고, 사고, 끼우고, 끌고, 말을 바꾸고, 닫는 동안 부른 차례와 화면·카메라·전차 관절의 값을 적는다. 저장 기록·문구·무기 값은 진짜 코드고 전차와 저장소는 대역이다.
// 다시 적기: node verification/armory/record.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { Element, Event, Target, draw, openDocument } from '../explore-page/dom.mjs';

const src = new URL('../../game-map/src/', import.meta.url).href;
registerHooks({ resolve: (id, context, next) => id.endsWith('.css') && context.parentURL?.startsWith(src) ? { shortCircuit: true, url: 'data:text/javascript,' } : next(id, context) });
const page = new Target(), seen = [], states = [];
class ResizeObserver { constructor(run) { this.run = run; seen.push(this); } observed = []; observe(node) { this.observed.push(node); } disconnect() { this.observed = []; } }
const roller = seed => () => { seed = seed + 0x6D2B79F5 | 0; let v = Math.imul(seed ^ seed >>> 15, 1 | seed); v = v + Math.imul(v ^ v >>> 7, 61 | v) ^ v; return ((v ^ v >>> 14) >>> 0) / 4294967296; };
/** 돌리는 동안만 바꾸는 전역. */
const borrowed = () => ({ document: openDocument('<html><head></head><body></body></html>'), Event, ResizeObserver, innerWidth: 1280, innerHeight: 720,
  addEventListener: page.addEventListener.bind(page), removeEventListener: page.removeEventListener.bind(page), dispatchEvent: page.dispatchEvent.bind(page) });

await import(src + 'shared/copy/language.fixture.js');
const THREE = await import('three');
const { mountArmory } = await import(src + 'battle/armory.js');
const { createArmoryState } = await import(src + 'battle/armory-state.js');
const { speak } = await import(src + 'shared/copy/index.js');
const { SLOT_LABELS } = await import('../../game-mode/src/weapons/catalog.js');
const spots = [...readFileSync(new URL('../../game-mode/src/tank/modules.js', import.meta.url), 'utf8').matchAll(/id: '(\w+)',\s*label: SLOT_LABELS\.(\w+), parent: ?(\w+)[^}]*?pos: ?new THREE\.Vector3\(([^)]*)\)/g)];

const n = value => typeof value === 'number' ? String(+value.toFixed(4)) : value, list = values => values.map(n).join(' ');

/** 무장고 하나와 그 대역. `did(이름, 일)` 은 일을 하고 그동안 부른 것과 달라진 것을 적는다. */
async function room(lines, { stored = {}, box = { left: 0, top: 60, width: 700, height: 600 } } = {}) {
  const calls = [], say = (...words) => calls.push(words.map(word => typeof word === 'object' && word ? JSON.stringify(word) : n(word)).join(' '));
  const state = createArmoryState({ storage: { load: async () => stored, save: async () => true, mirror: () => true }, delay: 1e9, legacy: () => undefined });
  states.push(state);
  await state.load();
  const heard = { get record() { return state.record; } };
  for (const name of ['equip', 'unequip', 'buy', 'setRoe', 'refresh']) heard[name] = (...args) => { const answer = state[name](...args); say(name, ...args, '→', answer ?? ''); return answer; };
  heard.flush = () => say('flush');
  const scene = new THREE.Group(), part = (at, into) => { const made = new THREE.Object3D(); made.position.set(...at); into.add(made); return made; };
  const tank = part([12, 1, -30], scene), turret = part([0, 2, 0], tank), gun = part([0, .5, 2], turret), pod = part([1.5, .8, -.4], turret);
  tank.rotation.y = .6; turret.rotation.y = -.35; gun.rotation.x = -.05;
  const plain = { plain: true }, highlight = { highlight: true };
  const hardpoints = spots.map(([, id, name, parent, pos]) => {
    const label = SLOT_LABELS[name];
    const on = parent.startsWith('turret') ? turret : tank, at = pos.split(',').map(Number), ring = part(at, on);
    ring.visible = false; ring.material = plain;
    return { id, label, parent: on, pos: new THREE.Vector3(...at), ring };
  });
  const module = (at, yaw) => { const head = part(at, turret); head.rotation.y = yaw; return { userData: { head } }; };
  const modules = [module([1, 1, 0], .2), { userData: {} }];
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, .1, 1000), late = { camTarget: new THREE.Vector3(12, 3, -30), camYaw: 1, camPitch: .3, camDist: 22 };
  camera.position.set(5, 20, 40); camera.lookAt(late.camTarget); camera.updateMatrixWorld();
  const field = { placeCamera(eye, x, y) {
    say('placeCamera', x, y, '눈', list([late.camYaw, late.camPitch, late.camDist, ...late.camTarget.toArray()]));
    const flat = Math.cos(late.camPitch) * late.camDist;
    eye.position.set(late.camTarget.x - Math.sin(late.camYaw) * flat, late.camTarget.y + Math.sin(late.camPitch) * late.camDist, late.camTarget.z - Math.cos(late.camYaw) * flat);
  } };
  for (const name of ['setViewOffset', 'clearViewOffset']) { const real = camera[name]; camera[name] = (...args) => { say(name, ...args); return real.apply(camera, args); }; }
  const glow = { halo: { material: { opacity: .7 } }, lens: { emissiveIntensity: 2.5 }, light: { intensity: 9 } }, hidden = [part([0, 0, 0], scene), part([0, 0, 0], scene)];
  hidden[1].visible = false;
  const canvas = new Element('canvas');
  canvas.getBoundingClientRect = () => ({ left: 24, top: 10, width: 1200, height: 700, right: 1224, bottom: 710 });
  const bay = mountArmory({
    state: heard, apply: loadout => say('apply', loadout), field, late, camera, canvas, tank, turret, gun, pod, modules, hardpoints, highlight, glow, hidden, cover: () => say('cover'),
    draw: () => say('draw', '카메라', list([...camera.position.toArray(), ...camera.quaternion.toArray()]), '세계', list(camera.matrixWorld.toArray().slice(8, 15)), '포', list(gun.matrixWorld.toArray().slice(8, 15))),
    pulse: now => { say('pulse', now); glow.halo.material.opacity = .1; glow.lens.emissiveIntensity = 5; glow.light.intensity = 1; },
  });
  const dialog = document.querySelector('.armory'), stage = dialog.querySelector('.armory-stage');
  stage.box = box; stage.getBoundingClientRect = () => ({ ...stage.box, right: stage.box.left + stage.box.width, bottom: stage.box.top + stage.box.height });
  stage.setPointerCapture = id => say('capture', id);
  const values = () => [
    '관절 ' + list([turret.rotation.y, gun.rotation.x, ...modules.flatMap(({ userData: { head } }) => head ? [head.rotation.x, head.rotation.y] : [])]),
    '시점 ' + list([late.camYaw, late.camPitch, late.camDist, ...late.camTarget.toArray()]), '눈 ' + list([...camera.position.toArray(), ...camera.quaternion.toArray()]), '투영 ' + list(camera.projectionMatrix.toArray()),
    '고리 ' + hardpoints.map(({ id, ring }) => `${id}:${ring.visible ? '켬' : '끔'}${ring.material === highlight ? '*' : ''}${n(ring.scale.x)}`).join(' '),
    '빛 ' + list([glow.halo.material.opacity, glow.lens.emissiveIntensity, glow.light.intensity]), '숨김 ' + hidden.map(each => each.visible).join(' '),
    '문서 ' + draw(document.body).match(/^<body[^>]*>/)[0] + (dialog.isConnected ? ' 판 있음' : ' 판 없음') + ' 화면 ' + (canvas.className || '-'),
    ...draw(dialog).split(/(?<=>)(?=<[^/])/),
  ];
  let last = [];
  const did = async (name, run) => {
    lines.push('· ' + name);
    const answer = await run?.();
    if (answer !== undefined && typeof answer !== 'object') lines.push('  답 ' + answer);
    for (const call of calls.splice(0)) lines.push('  ' + call);
    const now = values();
    for (let at = 0; at < Math.max(now.length, last.length); at++) if (now[at] !== last[at]) lines.push(`  ${at}| ${now[at] ?? '없음'}`);
    last = now;
  };
  const find = selector => dialog.querySelector(selector);
  const pointer = (type, pointerId, clientX, clientY) => stage.dispatchEvent(new Event(type, { pointerId, clientX, clientY }));
  return { bay, dialog, stage, canvas, state, modules, module, did, find, pointer, tank, turret, say,
    click: selector => did('누름 ' + selector, () => find(selector).click()),
    row: (id, name) => did(`${id} ${name}`, () => find(`li[data-weapon="${id}"]`).querySelector('.armory-' + name).click()),
    frames: (name, ...times) => did('장 ' + name, () => { for (const time of times) bay.frame(time); }),
    /** 0.05초 간격으로 오래 돌리고 마지막 장만 적는다. */
    long: (name, from, count) => did(`${count}장 ${name}`, () => { for (let i = 0; i < count; i++) { calls.length = 0; bay.frame(from + i * 50); } }),
    /** 그림을 몇 장 더 그려야 하는지. */
    redraws: () => did('다시 그림', () => { let count = 0; while (count < 5 && bay.redraw()) count++; return count; }),
    open: options => did('엶 ' + JSON.stringify(options ?? {}), () => { bay.open(options).then(() => say('닫힘을 들음')); }),
    settle: () => did('기다림', () => new Promise(resolve => setImmediate(resolve))),
  };
}

const rich = { scrap: 999999 };
const scenes = {
  '열고 자리와 무기를 차례로 고르고 닫는다': async lines => {
    const at = await room(lines, { stored: rich });
    await at.did('만듦'); await at.redraws(); await at.frames('열기 전', 5);
    await at.open(); await at.frames('처음', 1000, 1016, 1033, 1200, 1100);
    for (const [, id] of spots) { await at.click(`[data-slot="${id}"]`); await at.frames(id, 1300, 1320, 1340); }
    for (const button of [...at.dialog.querySelectorAll('.armory-fixed button')]) { await at.did('고정 ' + button.textContent, () => button.click()); await at.frames('고정', 1400, 1450, 1500); }
    for (const row of [...at.dialog.querySelectorAll('li')]) { await at.row(row.dataset.weapon, 'name'); await at.frames('무기', 1600, 1650); }
    await at.long('관절', 1700, 130); await at.long('더', 9000, 90);
    await at.redraws();
    await at.did('겹쳐 엶', () => { at.bay.open({ tabs: true }).then(() => at.say('겹쳐 연 것도 끝남')); }); await at.settle();
    await at.click('[data-close]'); await at.settle(); await at.redraws(); await at.frames('닫은 뒤', 20000);
    await at.open(); await at.frames('자리를 고른 뒤 다시', 20000, 20050); await at.click('[data-close]'); await at.settle();
    await at.redraws(); await at.did('크기 없이', () => { at.stage.box = { left: 0, top: 0, width: 0, height: 0 }; }); await at.open(); await at.click('[data-close]'); await at.redraws();
  },
  '사고 끼우고 빼고 교전 규칙을 바꾼다': async lines => {
    const at = await room(lines, { stored: { scrap: 60000 } });
    await at.did('만듦'); await at.open();
    const ids = [...at.dialog.querySelectorAll('li')].map(row => row.dataset.weapon);
    for (const id of ids) { await at.row(id, 'name'); await at.row(id, 'buy'); await at.row(id, 'action'); await at.row(id, 'action'); }
    for (let i = 0; i < 5; i++) await at.row(ids[0], 'buy');
    await at.did('잔해가 많음', () => { at.state.record.scrap = 999999; }); await at.row(ids[1], 'name'); for (let i = 0; i < 6; i++) await at.row(ids[1], 'buy');
    for (const mode of ['ground', 'air', 'both', 'both']) await at.click(`[data-roe="${mode}"]`);
    for (const [, id] of spots) { await at.click(`[data-slot="${id}"]`); const mounted = at.state.record.loadout[id]; if (mounted) await at.row(mounted, 'action'); await at.click('[data-roe="air"]'); }
    await at.did('고정 무기를 보며 끼움', () => at.find('.armory-fixed').children[0].click());
    for (const id of ids) await at.row(id, 'action');
    await at.did('밖에서 새 문을 얹음', () => { at.modules.push(at.module([-1, 1, 0], -.4)); }); await at.row(ids[0], 'action'); await at.frames('새 문', 10, 40, 70, 4000, 4040);
    await at.did('밖에서 닫음', () => at.bay.shut()); await at.settle(); await at.did('다시 밖에서 닫음', () => at.bay.shut());
  },
  '끌고 벌리고 굴린다': async lines => {
    const at = await room(lines);
    await at.did('만듦'); await at.did('닫힌 동안 끎', () => { at.pointer('pointerdown', 9, 1, 1); at.pointer('pointermove', 9, 90, 40); at.pointer('pointerup', 9, 90, 40); });
    await at.open(); await at.frames('처음', 0, 16);
    await at.did('한 손가락', () => { at.pointer('pointermove', 1, 5, 5); at.pointer('pointerdown', 1, 100, 100); at.pointer('pointermove', 1, 220, 160); }); await at.frames('끎', 32, 82, 132, 2000);
    await at.did('두 손가락', () => { at.pointer('pointerdown', 2, 300, 160); at.pointer('pointerdown', 3, 400, 400); at.pointer('pointermove', 3, 1, 1); at.pointer('pointermove', 2, 420, 300); at.pointer('pointermove', 1, 200, 100); }); await at.frames('벌림', 2050, 2100, 2150);
    await at.did('한 손가락을 뗌', () => { at.pointer('pointerup', 2, 420, 300); at.pointer('pointermove', 1, 100, 900); }); await at.frames('위 끝', 2200, 2250, 2300, 2350, 2400);
    await at.did('취소', () => { at.pointer('pointercancel', 1); at.pointer('pointermove', 1, 0, 0); at.pointer('pointerdown', 4, 0, 0); at.pointer('pointermove', 4, 0, -900); at.pointer('lostpointercapture', 4); at.pointer('pointermove', 4, 900, 900); }); await at.frames('아래 끝', 2450, 2500, 2550, 2600);
    for (const deltaY of [500, 9000, -200, -9000]) { await at.did('굴림 ' + deltaY, () => at.stage.dispatchEvent(new Event('wheel', { deltaY }))); await at.frames('굴림', 2650, 2700, 2750, 2800); }
    await at.row('mlrs', 'name'); await at.frames('고른 자리로 돌아감', 2850, 2900);
    await at.did('두 손가락으로 닫음', () => { at.pointer('pointerdown', 5, 0, 0); at.pointer('pointerdown', 6, 50, 0); at.dialog.close(); }); await at.settle();
    await at.open(); await at.did('닫기 전의 손가락', () => at.pointer('pointermove', 5, 400, 400)); await at.frames('다시', 5000, 5050);
  },
  '작전 화면의 탭으로 열고 말을 바꾼다': async lines => {
    const at = await room(lines, { stored: rich });
    await at.did('닫힌 동안 영어로', () => speak('en')); await at.open({ tabs: true }); await at.did('일본어로', () => speak('ja')); await at.did('독일어로', () => speak('de'));
    await at.did('화면을 돌림', () => { at.stage.box = { left: 0, top: 50, width: 390, height: 380 }; for (const one of seen) if (one.observed.includes(at.stage)) one.run(); }); await at.redraws();
    await at.did('캔버스만 바뀜', () => { for (const one of seen) if (one.observed.includes(at.canvas)) one.run(); });
    await at.did('크기 없음', () => { at.stage.box = { left: 0, top: 0, width: 0, height: 0 }; for (const one of seen) if (one.observed.includes(at.canvas)) one.run(); }); await at.redraws();
    await at.click('[data-route]'); await at.settle(); await at.did('닫힌 뒤 크기', () => { at.stage.box = { left: 0, top: 0, width: 9, height: 9 }; for (const one of seen) if (one.observed.includes(at.stage)) one.run(); }); await at.redraws();
    await at.did('한국어로', () => speak('ko')); await at.open(); await at.click('[data-close]'); await at.settle();
  },
  '전차가 움직인 뒤 다시 열고, 연 채로 치운다': async lines => {
    const at = await room(lines, { stored: rich });
    await at.open(); await at.click('[data-close]'); await at.settle();
    await at.did('전차가 감', () => { at.tank.position.set(-80, 4, 60); at.tank.rotation.y = 2.8; at.turret.rotation.y = 2.9; }); await at.open(); await at.click(`[data-slot="${spots.at(-1)[1]}"]`); await at.frames('돌아봄', 100, 150, 200, 250);
    await at.did('치움', () => at.bay.dispose()); await at.settle(); await at.did('치운 뒤 누름', () => { at.find('[data-close]').click(); at.find('.armory-slots').children[0].click(); at.stage.dispatchEvent(new Event('wheel', { deltaY: 9 })); });
    await at.did('치운 뒤 말', () => speak('en')); await speak('ko'); await at.did('듣는 것 ' + seen.at(-1).observed.length);
  },
};

export async function sessions() {
  if (spots.length !== 5) throw new Error(`부포 자리를 ${spots.length}곳 읽었습니다.`);
  const lines = [], before = new Map(), { random } = Math, now = performance.now;
  for (const [name, run] of Object.entries(scenes)) {
    const lent = borrowed();
    for (const key in lent) { if (!before.has(key)) before.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { value: lent[key], configurable: true, writable: true }); }
    Math.random = roller(7); performance.now = () => 30000; page.heard = []; seen.length = 0;
    lines.push('# ' + name);
    // 저장소는 곧바로 적은 것으로 답한다. 적어 두지 않으면 저장을 미룬 시계가 남아 시험이 끝나지 않는다.
    try { await run(lines); } finally { Math.random = random; performance.now = now; for (const state of states.splice(0)) await state.flush(); }
  }
  for (const [key, old] of before) if (old) Object.defineProperty(globalThis, key, old); else delete globalThis[key];
  return lines.join('\n') + '\n';
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(process.argv[2] ?? new URL('golden.txt', import.meta.url), await sessions());
