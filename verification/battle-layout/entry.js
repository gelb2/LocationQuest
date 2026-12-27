// 3D 없이 전투 HUD의 실제 마크업·CSS·화면 코드만 올린다. check-battle-layout.mjs 가 묶어 쓴다.
import '@repo/game-map/src/landscape.css';
import '@repo/game-map/src/style.css';
import '@repo/game-map/src/city-switch.css';
import '@repo/game-map/src/chrome.css';
import '@repo/game-map/src/boot.css';
import '@repo/game-map/src/explore.css';
import index from '@repo/game-map/index.html?raw';
import touch from '@repo/game-mode/src/input/touch.js?raw';
import mainSource from '@repo/game-map/src/main.js?raw';
import { boxOf, openLandscape, screenHeight, screenWidth } from '@repo/game-mode/src/landscape.js';
import { behind, orbit } from '@repo/game-map/src/battle/camera-motion.js';
import { arrowInset, arrowKeepOut, arrowSize, arrowZone, edgeMarkers } from '@repo/game-map/src/battle/contacts.js';
import { openHud } from '@repo/game-map/src/battle/hud.js';
import { mountMusicPlayer } from '@repo/game-mode/src/ui/music-player.js';
import { account, takeReturn, tokenKey } from '@repo/game-mode/src/ui/youtube-account.mjs';
import { mountTimeline } from '@repo/game-map/src/mapped/timeline.js';
import { argosHud, mountArchive } from '@repo/game-map/src/battle/argos/hud.js';
import { layPages } from '@repo/game-map/src/battle/argos/talk.js';
import { mountCommand, command } from '@repo/game-map/src/battle/command.js';
import { openFrameMeter, chooseMeter } from '@repo/game-mode/src/ui/frame-meter.js';
import { openBreach, strikes } from '@repo/game-map/src/battle/breach.js';
import { mountBreach } from '@repo/game-map/src/battle/breach-hud.js';
import { DEFAULT_LOADOUT, SLOT_LABELS, TURRET_IDS } from '@repo/game-mode/src/weapons/catalog.js';
import { locationLabel } from '@repo/game-map/src/battle/navigation-label.js';
import { mountDebrief } from '@repo/game-map/src/battle/debrief-panel.js';
import { placeName, say, speak } from '@repo/game-map/src/shared/copy/index.js';
import { argosCopy } from '@repo/game-map/src/battle/copy/argos.js';
import { BoxGeometry, Mesh, Object3D, PerspectiveCamera, Vector3 } from '@repo/game-mode/src/compat/three.js';
import modules from '@repo/game-mode/src/tank/modules.js?raw';
import { cities } from '@repo/game-map/geodata/cities.json';
import regions from '@repo/game-map/geodata/cities/seoul/regions.json';
import { epsg5186 } from '@repo/game-map/src/mapped/tile-index.js';
import { ink } from '@repo/game-map/src/battle/ink.js';
import { openLockOverlay } from '@repo/game-map/src/battle/lock-overlay.js';
import { mountArmory } from '@repo/game-map/src/battle/armory.js';
import { normalizeArmory } from '@repo/game-map/src/battle/armory-state.js';
import { argosPlans } from '@repo/game-map/src/battle/argos-plans.js';
import { largeMap } from '@repo/game-map/src/battle/navigation-maps.js';
import { mapPlaces } from '@repo/game-map/src/battle/navigation-map-places.js';
import { course } from '@repo/game-map/src/battle/argos-course.js';
import { knowPlaces } from '@repo/game-map/src/battle/own-places.js';
import { courseFrom, defaults as courseDefaults } from '@repo/src/shared/argos-course/own.mjs';
import { openOperation } from '@repo/game-map/src/battle/operation.js';
import { defaultOrigin, saveOperation } from '@repo/game-map/src/battle/operation-plan.js';
import { fits, limits } from '@repo/src/shared/argos-copy/contract.mjs';
import tickers from '@repo/src/shared/argos-copy/defaults.json';
import news from '@repo/src/shared/argos-copy/defaults.json';

const pads = import.meta.glob('@repo/game-map/src/battle/touch-pad.js', { eager: true });
const panels = import.meta.glob('@repo/game-map/src/battle/panels.js', { eager: true });
const $ = selector => document.querySelector(selector);
const frame = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));

function longest(value, keep, found = []) {
  if (value && typeof value === 'object') { if (keep(value)) found.push(value); Object.values(value).forEach(each => longest(each, keep, found)); }
  return found;
}

/** 서울의 실제 장소, 구 이름, 도로망의 범위를 쓰고, 길의 모양과 바탕 그림만 견본으로 채운다. 범위를 좁게 잡아 재서 휴대폰에서 점과 이름이 겹치는 것을 놓쳤다(2026-12-25). */
function seoulMap() {
  const { west, north } = cities.seoul.grid, frame = { point(lon, lat) { const [east, y] = epsg5186(lon, lat); return [east - west, north - y]; } };
  const argos = argosPlans(frame), first = defaultOrigin(argos);
  const picture = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
  const raster = { image: picture, large: picture, bounds: [-31680, -16316, 6798, 14821] };
  const lay = stops => ({ metres: 123798, paths: stops.map((stop, i) => [stops[i - 1]?.at ?? first.at, stop.at]) });
  return { frame, argos, first, raster, lay, city: { id: 'seoul', regions } };
}
/** 전투를 여는 순간의 카메라와 전차. `heading` 은 전차가 보는 쪽이다. 화각·거리·시선은 battle/scene.js, battle/index.js, input/pointer.js 의 값이다.
 * 말풍선을 화면 한가운데의 점 위에 놓고 재서 휴대폰에서 전차를 덮는 것을 놓쳤다(2026-12-25). */
const tankAt = new Vector3(), tankSize = [4.6, 7, 7];
function battleView(heading) {
  const width = screenWidth(), height = screenHeight(), camera = new PerspectiveCamera(44, width / height, .5, 9500), look = new Vector3(2.2, 3.2, .2);
  orbit(camera.position, look, behind(heading), .36, 34 * Math.max(1, Math.min(2, 1.15 * height / width)), () => -Infinity);
  camera.lookAt(look); camera.updateMatrixWorld();
  const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity }, [wide, tall, long] = tankSize, at = new Vector3();
  for (const x of [-wide, wide]) for (const y of [0, tall]) for (const z of [-long, long]) {
    at.set(x, y, z).applyAxisAngle(camera.up, heading).project(camera);
    const px = (at.x + 1) / 2 * width, py = (1 - at.y) / 2 * height;
    box.left = Math.min(box.left, px); box.right = Math.max(box.right, px); box.top = Math.min(box.top, py); box.bottom = Math.max(box.bottom, py);
  }
  return { camera, box };
}
/** 전차가 도는 동안 말풍선이 전차를 덮는 넓이(전차 상자의 %)와 말풍선의 자리. 끝에 무전을 짧은 것, 긴 것으로 바꾸고 닫아 자리가 몇 번 옮겨 가는지 센다(PR #909). */
window.tankCover = async () => {
  const bubble = $('#argos-talk'), seats = [];
  let most = 0, tank;
  for (let turn = 0; turn < 8; turn++) {
    const { camera, box } = battleView(turn * Math.PI / 4);
    window.act.follow(camera); await frame(); window.act.follow(camera);
    const own = boxOf(bubble), x = Math.min(own.right, box.right) - Math.max(own.left, box.left), y = Math.min(own.bottom, box.bottom) - Math.max(own.top, box.top);
    const share = x > 0 && y > 0 ? 100 * x * y / ((box.right - box.left) * (box.bottom - box.top)) : 0;
    if (share >= most) { most = share; tank = box; }
    seats.push([Math.round(own.left), Math.round(own.top)]);
  }
  const ticker = boxOf($('#battle-ticker')), own = boxOf(bubble), round = ({ left, right, top, bottom }) => [left, top, right, bottom].map(Math.round);
  let jumps = 0, last = own.top;
  for (const text of ['짧은 무전', undefined, '']) {
    if (text === '') window.act.hush(); else await window.act.ticker(text);
    window.act.follow(battleView(Math.PI * 7 / 4).camera); await frame();
    const { top } = boxOf(bubble);
    if (Math.abs(top - last) > .5) jumps++;
    last = top;
  }
  return { most: Math.round(most), jumps, tank: round(tank), bubble: round(own), ticker: round(ticker), seats };
};
/** 나뉜 티커를 한 장씩 넘기며 표적을 화면 곳곳에 두고, 게임이 그린 표적 글자가 티커와 말풍선에 겹치는 자리를 센다. */
window.targetWords = async show => {
  const { camera } = battleView(Math.PI * 7 / 4), wide = screenWidth(), tall = screenHeight(), field = { clock: 9, mainInRange: true, mainAligned: true, targetLock: { canSwitch: true, outOfRange: false } };
  const root = new Object3D(), late = { mainTarget: { alive: true, country: 'RUS', name: 'BTR-82A', kind: 'layout-target', root } };
  root.add(new Mesh(new BoxGeometry(4, 3, 8)));
  const overlay = openLockOverlay(field, late, camera, window.act.talkBox), wrong = {}, meet = (a, b) => a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;
  const note = (what, at) => { wrong[what] ??= { count: 0, at }; wrong[what].count++; };
  let drawn = 0;
  for (const page of window.tickerCut) {
    show(page); window.act.follow(camera); await frame(); window.act.follow(camera); await frame();
    const ticker = boxOf($('#battle-ticker')), bubble = boxOf($('#argos-talk'));
    if (meet(ticker, bubble)) note('티커와 말풍선', 0);
    for (let row = 1; row < 12; row++) for (let column = 1; column < 20; column++) {
      root.position.set(column / 10 - 1, 1 - row / 7.5, .5).unproject(camera).sub(camera.position).setLength(90).add(camera.position);
      ink.begin(wide, tall); overlay.draw(false);
      // 글자의 그늘(#0f1414)만 모으면 표적 글자의 자리다.
      const words = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
      for (let i = 0; i < ink.count; i++) {
        const at = i * 12, { data } = ink;
        if (data[at + 7] !== 1 || Math.max(data[at + 8], data[at + 9], data[at + 10]) > .1) continue;
        words.left = Math.min(words.left, data[at], data[at + 2]); words.right = Math.max(words.right, data[at], data[at + 2]);
        words.top = Math.min(words.top, data[at + 1], data[at + 3]); words.bottom = Math.max(words.bottom, data[at + 1], data[at + 3]);
      }
      if (words.right < words.left) continue;
      drawn++;
      const at = [column / 20, row / 15, ...[words.left, words.top, words.right, words.bottom].map(Math.round)];
      if (meet(words, ticker)) note('표적 글자와 티커', at);
      if (meet(words, bubble)) note('표적 글자와 말풍선', at);
    }
  }
  overlay.dispose();
  return { drawn, pages: window.tickerCut.length, wrong };
};
/** 무장고는 전투의 전차를 보인다. 화면의 자리만 재므로 전차 대신 빈 물체를 넣는다. */
function armoryScreen() {
  const body = new Object3D(), part = () => { const made = new Object3D(); body.add(made); return made; };
  const record = normalizeArmory({ scrap: 128640 }), noop = () => {};
  const hardpoints = [...modules.matchAll(/id: '(\w+)',\s*label: SLOT_LABELS\.(\w+), parent:/g)].map(([, id, key]) => ({ id, label: SLOT_LABELS[key], parent: body, pos: new Vector3(), ring: part() }));
  if (hardpoints.length !== 5) throw new Error('부포 자리를 읽지 못했습니다.');
  const halo = Object.assign(part(), { material: { opacity: 1 } });
  return mountArmory({ state: { record, refresh: noop, flush: noop, equip: () => false, unequip: () => false, buy: () => false, setRoe: () => false }, apply: noop,
    field: { placeCamera: noop }, late: { camTarget: new Vector3(), camYaw: 0, camPitch: 0, camDist: 0 }, camera: new PerspectiveCamera(), canvas: document.createElement('canvas'),
    draw: noop, pulse: noop, tank: body, turret: part(), gun: part(), pod: part(), modules: [], hardpoints, highlight: {}, glow: { lens: {}, halo, light: {} } });
}

// 지도에 적은 이름과 자리. 지도를 새로 칠할 때마다 비운다.
const written = new Map();
{
  const { fillText, fillRect, drawImage } = CanvasRenderingContext2D.prototype;
  CanvasRenderingContext2D.prototype.fillRect = function (...at) { if (at[0] === 0 && at[1] === 0) written.set(this.canvas, []); return fillRect.apply(this, at); };
  // 큰 지도는 미리 그린 도시 그림을 깔면서 새로 칠한다.
  CanvasRenderingContext2D.prototype.drawImage = function (...at) { if (at[1] === 0 && at[2] === 0 && this.canvas.closest?.('#battle-navigation')) written.set(this.canvas, []); return drawImage.apply(this, at); };
  CanvasRenderingContext2D.prototype.fillText = function (text, x, y) {
    const { width } = this.measureText(text);
    written.get(this.canvas)?.push({ text, left: x - width / 2, right: x + width / 2, top: y - 6, bottom: y + 6 });
    return fillText.call(this, text, x, y);
  };
}
/** 작전 지도의 점끼리, 점과 이름, 출발점 표식과 이름, 이름끼리 겹친 것. */
function pinsOnNames(dialog, dots) {
  const found = [], map = dialog.querySelector('.operation-map canvas');
  if (!map) return found;
  const { left, top } = map.getBoundingClientRect(), names = (written.get(map) ?? []).map(each => ({ ...each, left: each.left + left, right: each.right + left, top: each.top + top, bottom: each.bottom + top }));
  const zoom = [...dialog.querySelectorAll('.operation-zoom button')].map(button => button.getBoundingClientRect());
  for (const name of names) if (zoom.some(box => Math.min(box.right, name.right) - Math.max(box.left, name.left) > .5 && Math.min(box.bottom, name.bottom) - Math.max(box.top, name.top) > .5)) found.push('확대 단추가 이름을 덮음 ' + name.text);
  const log = dialog.querySelector('.operation-log'), said = document.createRange(); said.selectNodeContents(log);
  for (const line of said.getClientRects()) {
    for (const name of names) if (Math.min(line.right, name.right) - Math.max(line.left, name.left) > .5 && Math.min(line.bottom, name.bottom) - Math.max(line.top, name.top) > .5) found.push('작전 기록이 이름을 덮음 ' + name.text);
    for (const dot of dots) if (Math.min(line.right, dot.box.right) - Math.max(line.left, dot.box.left) > .5 && Math.min(line.bottom, dot.box.bottom) - Math.max(line.top, dot.box.top) > .5) found.push('작전 기록이 점을 덮음 ' + dot.element.textContent);
  }
  const mark = dialog.querySelector('.operation-origin'), box = !mark.hidden && mark.getBoundingClientRect();
  dots.forEach((dot, i) => {
    const radius = dot.box.width / 2;
    for (const other of dots.slice(i + 1)) if (Math.hypot(dot.x - other.x, dot.y - other.y) < radius + other.box.width / 2 - .5) found.push(`점끼리 겹침 ${dot.element.textContent}↔${other.element.textContent}`);
    for (const name of names) if (Math.hypot(dot.x - Math.max(name.left, Math.min(name.right, dot.x)), dot.y - Math.max(name.top, Math.min(name.bottom, dot.y))) < radius - .5) found.push(`점 ${dot.element.textContent} 이(가) 이름 ${name.text} 을(를) 덮음`);
    if (!names.some(name => name.text === dot.element.textContent)) found.push('이름 없는 점 ' + dot.element.textContent);
  });
  names.forEach((name, i) => {
    if (box && Math.min(box.right, name.right) - Math.max(box.left, name.left) > .5 && Math.min(box.bottom, name.bottom) - Math.max(box.top, name.top) > .5) found.push('출발점 표식이 이름을 덮음 ' + name.text);
    for (const other of names.slice(i + 1)) if (Math.min(other.right, name.right) - Math.max(other.left, name.left) > .5 && Math.min(other.bottom, name.bottom) - Math.max(other.top, name.top) > .5) found.push(`이름끼리 겹침 ${name.text}↔${other.text}`);
  });
  return found;
}

/** 큰 지도에 올린 긴 길의 경유지 수. */
let onMap = 0;
/** 전투 중 큰 지도의 이름과 번호가 서로 겹치지 않고, 번호가 모두 보이고, 경유지 글이 잘리지 않는다. */
function namesOnMap(dialog) {
  const map = dialog.querySelector('canvas'), found = [], drawn = written.get(map) ?? [], said = dialog.querySelector('output');
  const numbers = drawn.filter(each => /^\d+$/.test(each.text)), { clientWidth: width, clientHeight: height } = map;
  if (numbers.length !== onMap) found.push(`번호 ${numbers.length}/${onMap}`);
  drawn.forEach((name, i) => {
    if (name.left < -.5 || name.right > width + .5 || name.top < -.5 || name.bottom > height + .5) found.push('지도 밖 이름 ' + name.text);
    for (const other of drawn.slice(i + 1)) if (Math.min(other.right, name.right) - Math.max(other.left, name.left) > .5 && Math.min(other.bottom, name.bottom) - Math.max(other.top, name.top) > .5) found.push(`이름끼리 겹침 ${name.text}↔${other.text}`);
  });
  if (said.scrollHeight > said.clientHeight + 1) found.push(`잘린 경유지 글 ${said.clientHeight}/${said.scrollHeight}px`);
  return found;
}

window.mount = async ({ safe, lang, mouse, steps = [] }) => {
  const [left, right, bottom] = safe;
  const root = document.documentElement;
  for (const [name, value] of Object.entries({ left, right, bottom, top: 0 })) root.style.setProperty('--safe-' + name, value + 'px');
  openLandscape(true);
  const body = document.body;
  body.innerHTML = index.slice(index.indexOf('<body>') + 6, index.indexOf('<script'));
  body.dataset.explore = '';
  body.dataset.input = mouse ? 'pointer' : 'touch';
  body.dataset.device = mouse ? 'desktop' : Math.min(innerWidth, innerHeight) < 600 ? 'phone' : 'tablet';
  body.dataset.orient = 'landscape';

  // 탐색 지도에서 먼저 붙는 것들. main.js 와 같은 선택을 읽어 쓴다.
  const stage = $('.stage');
  const bounded = /bounded: true/.test(mainSource);
  // 유튜브 계정 단추는 클라이언트 ID가 있는 배포의 모양으로 잰다.
  account.clientId = 'layout';
  const player = mountMusicPlayer(stage, { collapsed: true, bounded });
  Object.values(panels)[0]?.keepOnePanel(player);
  const bar = mountTimeline(stage, { battle: false, clock: { day: new Date(2026, 11, 23), minute: 760 }, change() {} });
  bar.show(true);

  const hud = openHud(document.createElement('canvas'), { id: 'seoul' });
  const template = touch.slice(touch.indexOf('root.innerHTML = `') + 18, touch.indexOf('document.body.appendChild(root)'));
  const pad = document.createElement('div');
  pad.id = 'touch-ui';
  pad.innerHTML = `<div id="stick-zone"><div id="stick-base"><div id="stick-knob"></div></div></div><div id="fire-pad">${
    Object.values(pads)[0]?.touchPad ?? ['main', 'pod', 'target', 'command'].map(key => template.match(new RegExp(`<button[^>]*data-touch="${key}"[^>]*>.*?</button>`))[0]
      .replace(/\$\{[^}]*\}/, '<span id="battle-missiles">3</span>')).join('')}</div>`;
  body.append(pad);
  Object.values(pads)[0]?.padState()([{ recoil: 0 }, { recoil: 0 }, { recoil: 0 }], 3);
  hud.show();
  $('#overlay').hidden = true;
  bar.setMode(true);
  const view = argosHud(() => {});
  const signal = new AbortController().signal;
  const archive = mountArchive({ state: { chapters: new Set([1]), unreadChapters: new Set([1]), unreadNews: true, reading: { chapter: 1, offset: 0 } }, unread: { seen() {} }, read() {} }, { latest: () => ['[00:00]\n기록'] }, signal, () => {});
  const noop = () => {}, loadout = { ...DEFAULT_LOADOUT };
  mountCommand({ records: { confirm: noop }, driveLocked: () => false, lockDrive: noop, navigation: { stops: [{ name: '신림동' }] } },
    { setTargetMode: noop, targetMode: () => 'both', cycleTargetMode: noop, turretWeapon: id => loadout[id] ?? id, turretModes: Object.fromEntries(TURRET_IDS.map((id, i) => [id, ['both', 'ground', 'air'][i % 3]])),
      ROE_META: { both: { label: '양용' }, ground: { label: '지상' }, air: { label: '공중' } } }, noop, noop,
    { presets: [], set: noop, open: noop, plans: [{ id: 'a', label: '신림동' }], activePlan: 'a', follow: noop }, archive.open, noop);
  // 결산 판은 가장 긴 값(긴 길, 한 시간이 넘는 회차, 세 자리 전과, 전략 타격 네 줄)으로 띄운다.
  const each = value => ({ escortDeploy: value, iffSpoof: value, cruiseSalvo: value, rodsFromGod: value });
  const stats = { driven: 0, kills: {}, buildings: 0, breachUsed: each(0), breachKills: each(0) }, field = { clock: 0, stats };
  let leaving;
  const debrief = mountDebrief({ parent: $('#battle-hud'), field, halt: noop, armory: noop, resortie: noop, leave: (to, panel) => { leaving = panel; },
    navigation: { plans: [{ id: 'long', label: '긴 길' }], activePlan: 'long', returning: false, nextSortie: noop } });
  debrief.start({ fresh: true });
  const run = () => {
    stats.driven = 73798; field.clock = 9180; stats.buildings = 412; stats.scrapEarned = 128640;
    stats.kills = { heavy: 188, light: 204, air: 96, jet: 132 }; stats.breachUsed = each(12); stats.breachKills = each(148);
  };
  // 게임의 네 타격 단추를 모두 펼쳐 마지막 칸과 티커도 함께 잰다.
  let saved = 25;
  const breach = openBreach({ field, records: { getItem: () => JSON.stringify({ gauge: saved }), mark() {} } });
  for (const { name } of strikes) breach.install(name, { run() {}, left: () => 0 });
  const strikeHud = mountBreach({ field, breach, camera: null, canvas: document.createElement('canvas'), enemies: [] });
  strikeHud.show(true);
  for (let i = 0; i < 20; i++) breach.scan();
  strikeHud.draw();
  await speak(lang);
  // 탐색의 투입 단추는 전투에서 보이지 않아야 한다.
  $('#mode-switch').hidden = false;
  $('#battle-map').innerHTML = '<button type="button"></button>';
  // 게임처럼 정사각 칸을 채운다.
  $('#battle-cam').append(Object.assign(document.createElement('div'), { textContent: ' ' }));
  $('#battle-helm').textContent = say('외부 조종 감지');
  $('#battle-round').textContent = say('회항');
  locationLabel($('#battle-destination'))('을지로3가', '안암동', 46, '신림동');

  const pack = argosCopy();
  const radios = longest(pack.radio, each => typeof each.text === 'string' && typeof each.channel === 'string');
  const radio = radios.sort((a, b) => b.text.length - a.text.length)[0];
  const lines = longest(pack.combat, Array.isArray).flat().filter(line => typeof line === 'string').sort((a, b) => b.length - a.length);
  /** 게이지를 `value` 로 놓고 바퀴의 `time`(ms) 자리를 그린다. */
  const gaugeAt = (value, time) => {
    saved = 100; breach.start(false); strikeHud.draw(0);
    saved = value; breach.start(false); strikeHud.draw(0); strikeHud.draw(time);
  };
  // 수치 칸은 가짜 렌더러의 가장 긴 값으로 띄운다.
  const meter = openFrameMeter({ element: $('#battle-meter'), renderer: { domElement: { width: 1920, height: 1080 },
    info: { autoReset: true, reset() {}, render: { calls: 9999, triangles: 9999000 } } } });
  chooseMeter(false);
  meter.start();
  window.act = {
    async meter() {
      chooseMeter(true);
      for (let at = 1; at <= 1401; at += 700) { meter.begin(at); meter.end(); }
      await frame();
    },
    async ticker(text = radio.text) { view.radioOpen(radio.channel); view.radioText(text, ''); await frame(); },
    hush() { view.radioClose(); },
    page(text) { view.radioText(text, ''); },
    talkBox: () => view.talkBox(),
    /** 모든 무전을 하나씩 띄워, 글줄이 발사 단추·작은 지도에 닿는 것과 가장 낮은 아래 끝을 찾는다. */
    async everyTicker() {
      const blocks = [...document.querySelectorAll('#fire-pad button, #battle-map, #battle-cam')].map(boxOf), words = $('#battle-ticker > :last-child'), hit = [];
      let bottom = 0;
      for (const each of radios) {
        view.radioOpen(each.channel); view.radioText(each.text, '');
        const range = document.createRange(); range.selectNodeContents(words);
        for (const line of range.getClientRects()) {
          bottom = Math.max(bottom, line.bottom);
          if (line.width && blocks.some(box => line.right > box.left && line.left < box.right && line.bottom > box.top && line.top < box.bottom)) { hit.push(each.text.slice(0, 40)); break; }
        }
      }
      return { count: radios.length, bottom: Math.round(bottom), hit };
    },
    async log() {
      view.logOpen();
      for (let i = 0; i < 6; i++) { view.logLine(false); view.logText(lines[i] ?? '> ' + say('외부 조종 감지')); }
      await frame();
    },
    async fullLog() {
      view.logOpen();
      for (let i = 0; i < 18; i++) { view.logLine(false); view.logText('> ' + String(i + 1).padStart(2, '0')); }
      await frame();
    },
    async bubble() {
      // 실제 기록에서 글자가 가장 많은 장을 띄운다. 짧은 견본으로 재서 영어·독일어의 겹침을 놓쳤다(2026-12-24).
      const page = [pack.memories, pack.places, pack.water].flatMap(Object.values).flatMap(lines => layPages(lines, pack.who))
        .reduce((most, each) => each.line.text.length > most.line.text.length ? each : most), { text } = page.line;
      view.talkOpen(page.title, page.line, 0, 12);
      view.talkText(text.length, 1, false);
      const { camera, box } = battleView(0), outline = Object.assign(document.createElement('div'), { id: 'tank-outline' });
      // 사진에서 전차의 자리를 본다.
      outline.style.cssText = `position:fixed;pointer-events:none;outline:1px dashed #7fd;left:${box.left}px;top:${box.top}px;width:${box.right - box.left}px;height:${box.bottom - box.top}px`;
      body.append(outline);
      view.follow(camera, tankAt);
      for (let i = 0; i < 4; i++) { await frame(); view.follow(camera, tankAt); }
      await frame();
    },
    follow(camera) { view.follow(camera, tankAt); },
    // 운영 화면이 받는 가장 긴 글. 저장소 문구를 이어 붙여 그 언어의 낱말로 잰다.
    async longTicker() { view.radioOpen(filler(lang, limits.channel)); view.radioText(filler(lang, fits.ticker[lang]), ''); await frame(); },
    // 저장소의 네 줄 넘는 티커를 모두 띄워 나뉜 장이 네 줄 안에 들고 글자가 그대로인지, 네 줄 안의 글은 나누지 않는지 본다.
    async tickerPages() {
      const words = $('#battle-ticker > :last-child'), rows = () => Math.round(boxOf(words).height / parseFloat(getComputedStyle(words).lineHeight));
      const plain = text => text.replace(/[\s\u2060]/g, ''), wrong = window.tickerFaults = [];
      const loop = event => wrong.push('티커 나누기 오류 ' + event.message);
      addEventListener('error', loop);
      const split = window.tickerSplit = { pages: {}, texts: 0 };
      for (const { id, text } of tickers) {
        const { channel, text: whole } = text[lang] ?? {};
        if (!whole) continue;
        let pages;
        view.radioOpen(channel, whole, cut => { pages = cut; view.radioText(cut[0].slice(0, 1), '', cut[0].slice(1)); });
        const long = rows() > 4;
        if (!long && split.texts % 20) { split.texts++; continue; }
        split.texts++;
        await frame();
        if (Boolean(pages) !== long) { wrong.push(`${id} ${long ? '나누지 않음' : '네 줄 안인데 나눔'}`); continue; }
        if (!pages) continue;
        split.pages[id] = pages.length;
        if (rows() > 4) wrong.push(`${id} 첫 장이 ${rows()}줄`);
        if (plain(pages.join('')) !== plain(whole)) wrong.push(id + ' 글자가 바뀜');
        for (const page of pages) { view.radioText(page, ''); if (rows() > 4 || !rows()) wrong.push(`${id} ${rows()}줄: ${page.slice(0, 20)}`); }
      }
      removeEventListener('error', loop);
      view.radioClose();
    },
    /** 가장 많이 나뉘는 티커의 첫 장을 띄운다. */
    async splitTicker() {
      let most = [];
      for (const { text } of tickers) {
        const { channel, text: whole } = text[lang] ?? {};
        if (!whole) continue;
        view.radioOpen(channel, whole, pages => { if (pages.length > most.length) most = pages; });
        await frame();
      }
      window.tickerCut = most;
      view.radioText(most[0] ?? '', ''); await frame();
    },
    async longLog() {
      view.logOpen();
      for (let i = 0; i < 6; i++) { view.logLine(false); view.logText('> ' + filler(lang, fits.log[lang] - 2)); }
      await frame();
    },
    async longTalk() {
      const text = filler(lang, 2000), [page] = layPages(['[' + filler(lang, fits.title[lang] - 2) + ']', '> ' + text], pack.who, { whole: true });
      view.talkOpen(page.title, page.line, 0, 12);
      view.talkText(page.line.text.length, 1, false);
      const { camera } = battleView(0);
      for (let i = 0; i < 5; i++) { view.follow(camera, tankAt); await frame(); }
    },
    // 떨어뜨릴 곳을 고르는 동안의 큰 글씨 안내. battle/argos/log.js 의 aim 과 같은 줄이다.
    async aim() {
      const text = pack.breach.aim, { camera } = battleView(0);
      view.talkOpen('', { who: '', tone: 'log', text, own: [false], large: true }, 0, 1);
      view.talkText(text.length, 1, false);
      for (let i = 0; i < 5; i++) { view.follow(camera, tankAt); await frame(); }
    },
    async player() { $('.music-key').click(); await frame(); await frame(); },
    async list() { $('.music-title').click(); await frame(); },
    // 직접 연결: 곡 목록의 주소 칸, 주소를 더해 연 영상 칸.
    async address() { $('.music-add-video').click(); await frame(); },
    async video() {
      $('.music-title').click(); $('.music-add-video').click();
      $('.music-address input').value = 'https://youtu.be/rFZHOHl-L8A';
      $('.music-address').requestSubmit(); await frame(); await frame();
    },
    // 유튜브 계정: 연결 전의 동의 화면과, 가짜 응답으로 받은 재생목록.
    async consent() { $('.music-account-open').click(); await frame(); },
    async account() {
      sessionStorage.setItem(tokenKey, JSON.stringify({ token: 'layout', until: Date.now() + 60000 }));
      takeReturn();
      const thumb = { default: { url: 'https://i.ytimg.com/vi/layout/default.jpg' } };
      window.fetch = async address => ({ ok: true, json: async () => String(address).includes('myRating') ? { pageInfo: { totalResults: 248 }, items: [{ id: 'rFZHOHl-L8A', snippet: { thumbnails: thumb } }] }
        : { items: ['출근길에 듣는 아주 긴 이름의 재생목록 2026 겨울 모음', 'Machinery Force'].map((title, i) => ({ id: 'PL0123456789abcde' + i, snippet: { title, thumbnails: thumb }, contentDetails: { itemCount: 12 + i }, status: { privacyStatus: 'public' } })) } });
      $('.music-account-open').click();
      for (let i = 0; i < 4; i++) await frame();
    },
    // 데스크톱의 시계는 늘 펴 있다.
    async time() { if (!mouse) ($('#timeline .time-key') ?? $('#timeline .time-now')).click(); await frame(); await frame(); },
    async command() { command.open(); await frame(); },
    // 이름이 가장 긴 부포를 다섯 자리에 끼우고, 게임에서 누르는 차례로 포탑별 목록을 연다.
    async turrets() {
      Object.assign(loadout, { turret_front: 'losat', turret_left: 'flak20', turret_rear: 'autocannon30', hull_left: 'losat', hull_right: 'flak20' });
      command.open(); await frame();
      for (const way of ['right', 'down']) {
        // 방금 바뀐 화면에 잇따라 닿은 손가락은 게임이 흘려보낸다. 사람이 누르듯 사이를 둔다.
        await new Promise(resolve => setTimeout(resolve, 450));
        $(`.command-cell[data-direction=${way}]`).click(); await frame();
      }
      if (!$('.command-weapons')?.checkVisibility()) throw new Error('포탑별 목록이 열리지 않음');
    },
    async pause() { $('#battle-pause').click(); await frame(); },
    // 기록은 멈춤 화면 안의 칸으로 연다. 닫으면 멈춤 화면으로 돌아온다.
    async records() {
      if (!$('#battle-command[data-paused]')) $('#battle-pause').click();
      $('.command-cell[data-direction=left]').click(); await frame();
    },
    async closeRecords() { window.paused = true; $('#argos-archive header > button').click(); await frame(); },
    async tools() { $('.breach-tool').click(); await frame(); },
    // Breach 글자의 세 단계. 25%에서 바퀴를 처음부터 돌려 그 시각의 글자를 띄운다.
    async dots() { gaugeAt(25, 1900); await frame(); },
    async recharging() { gaugeAt(25, 3400); await frame(); },
    async typing() { gaugeAt(25, 200); await frame(); },
    async arrival() { run(); window.dispatchEvent(new CustomEvent('lq:argos-loop', { detail: { count: 1 } })); await frame(); },
    /** 멈춤 화면에서 고른 나가기의 결산. */
    async leave(exit) { run(); debrief.abort(exit); await frame(); },
    /** 고른 화면을 열지 못했을 때의 안내. */
    async missed() { await new Promise(done => setTimeout(done, 400)); $('.debrief-go').click(); leaving.failed('탐색 지도를 열지 못했습니다. 다시 누르세요.'); await frame(); },
    /** 운영 화면에서 만든 코스 열 개와 새 장소 셋을 받은 게임. 이름은 화면이 받는 길이까지 채운다. */
    async ownCourses() {
      const words = { en: 'Night drive along the Han River bridges', ja: '漢江の橋をたどるソウル夜景の長いコース', de: 'Nachtfahrt entlang der Han-Brücken Seoul' };
      const places = [[37.5133, 127.1001], [37.6542, 127.0568], [37.6176, 126.9227]].map(([lat, lng], i) => ({ id: 'own_place00' + i, name: `한강 다리 옆 새 장소 ${i + 1}`, words, tier: 'PASS_THROUGH', coords: { lat, lng }, radiusM: 300, roadM: 20 }));
      const inner = courseDefaults.plans.long.slice(1, -1).filter(id => id !== 'daeheung_dong');
      const courses = Array.from({ length: 10 }, (_, i) => ({ id: 'own_course0' + i, name: `한강을 따라 도는 야경 코스 ${i + 1}`, words, shown: true,
        stops: ['euljiro_3ga', ...inner.slice(0, i + 1).filter(id => id !== 'hongdae_daeheung'), ...places.map(({ id }) => id), 'hongdae_daeheung', 'daeheung_dong', 'sillim_dong'] }));
      Object.assign(course, courseFrom({ ...courseDefaults, places, courses }));
      knowPlaces(course);
      if (course.courses.length !== 10 || course.places.length !== 3) throw new Error('만든 코스를 읽지 못함');
    },
    /** 목록을 밀어야 보이는 마지막 만든 코스를 고른다. */
    async lastCourse() { const button = [...document.querySelectorAll('.operation-plans [data-own]')].at(-1); button.dispatchEvent(new Event('pointerdown', { bubbles: true })); button.click(); await frame(); await frame(); },
    // 투입 전의 작전 지도. 저장한 길이 있으면 위 줄에 이어서·처음부터가 더 붙는다.
    async operation() {
      const { frame: at, argos, first, raster, lay, city } = seoulMap();
      const routes = [...argos.plans.map(plan => lay(plan.stops)), lay([argos.final])], bay = armoryScreen();
      if (steps.includes('saved')) saveOperation(localStorage, { origin: { id: first.id, at: first.at, name: first.name }, plan: 'long', stops: argos.plans[2].stops.map(stop => stop.id) });
      openOperation({ city, armory: () => bay.open({ tabs: true }), prepared: { frame: at, argos, first, raster, dongs: { name: () => '을지로3가', at: () => 0 },
        defaults: { snapped: first.at, routes }, origin: first.at, roads: { request: async ({ from, plans }) => ({ snapped: from, routes: plans.map(stops => ({ metres: 123798, paths: stops.map(([x, z], i) => [i ? stops[i - 1].slice(0, 2) : from, [x, z]]) })) }) } } });
      // 판은 준비를 마친 뒤 열린다. 맥이 바쁠 때 먼저 재지 않게 5초까지 기다린다.
      for (const until = performance.now() + 5000; !$('.argos-operation[open]') && performance.now() < until;) await frame();
      await frame();
    },
    async short() { $('[data-plan=short]').dispatchEvent(new Event('pointerdown', { bubbles: true })); $('[data-plan=short]').click(); await frame(); },
    async long() { $('[data-plan=long]').dispatchEvent(new Event('pointerdown', { bubbles: true })); $('[data-plan=long]').click(); await frame(); },
    /** 직접 짜기를 누르고 서로 떨어진 세 곳을 넣는다. */
    async custom() { $('[data-plan=custom]').dispatchEvent(new Event('pointerdown', { bubbles: true })); $('[data-plan=custom]').click(); for (const i of [3, 6, 9]) document.querySelectorAll('.operation-pins button')[i].click(); await frame(); await frame(); },
    /** 점마다 이웃 점의 반대쪽으로 14px 벗어난 자리. 그 자리에서 가장 가까운 점이 그 점이고 지도가 보이는 곳만 고른다. */
    pinTaps() {
      const dots = [...document.querySelectorAll('.operation-pins button')].map(element => { const box = element.getBoundingClientRect(); return { name: element.dataset.place, x: box.x + box.width / 2, y: box.y + box.height / 2 }; });
      return dots.flatMap(dot => {
        const near = dots.filter(each => each !== dot).sort((a, b) => Math.hypot(a.x - dot.x, a.y - dot.y) - Math.hypot(b.x - dot.x, b.y - dot.y))[0], far = Math.hypot(near.x - dot.x, near.y - dot.y);
        const x = dot.x + (dot.x - near.x) / far * 14, y = dot.y + (dot.y - near.y) / far * 14;
        return document.elementFromPoint(x, y)?.closest('.operation-pins, .operation-map > canvas') ? [{ name: dot.name, x, y }] : [];
      });
    },
    async saved() { $('[data-resume]').click(); await frame(); },
    async armoryTab() { $('[data-armory-tab]').click(); await frame(); },
    async armory() { armoryScreen().open(); await frame(); },
    async heavy() { [...document.querySelectorAll('.armory-name')].at(-1).click(); await frame(); },
    async largeMap() {
      const { frame: at, argos, raster, city } = seoulMap(), { stops } = argos.plans[2], button = $('#battle-map button');
      onMap = stops.length;
      const nav = { map: raster, grid: [0, 0], cursor: 0, stops, paths: [[stops[0].at, stops[1].at]], remaining: 1234, followingMetres: 72564, showMap() {}, preview(pins, done) { done([], 73798); } };
      const map = largeMap(nav, button, () => '을지로3가', () => true, { set: noop, departing: pins => pins, chosen: () => 'long' }, { map: noop }, mapPlaces(city, at, nav.grid), argos.candidates, argos, () => false);
      map.current(1, '을지로3가');
      button.click(); await frame(); await frame();
    },
  };
  await frame();
};

const filler = (lang, length) => news.map(item => item.text[lang]?.text).filter(Boolean).join(lang === 'ja' ? '' : ' ').slice(0, length).trimEnd().padEnd(length, '.');

/** 화면 밖의 적이 네 변에 고루 있을 때 화살촉이 놓이는 자리와, 그 자리에 걸친 단추를 찾는다. */
function coveredArrows(shown) {
  const nodes = [...document.querySelectorAll(arrowKeepOut)].map(node => [node.id, boxOf(node)]).filter(([, box]) => box.width && box.height);
  const zones = new Float64Array(nodes.length * 4), width = screenWidth(), height = screenHeight(), phone = document.body.dataset.device === 'phone';
  let filled = 0;
  for (const [id, box] of nodes) filled = arrowZone(zones, filled, id, box);
  const buttons = [...document.querySelectorAll('#battle-pause, .music-key, #fire-pad button, #battle-breach button, #battle-map, #battle-cam')].filter(shown).map(node => [node.id || node.className || node.dataset.touch, boxOf(node)]);
  const hit = new Set(), size = arrowSize(false, phone), most = 6;
  for (let shift = 0; shift < 8; shift++) {
    const marks = edgeMarkers();
    marks.reset();
    for (let edge = 0; edge < 4; edge++) for (let i = 0; i < most; i++) {
      const at = arrowInset + ((edge % 2 ? height : width) - arrowInset * 2) * (i + shift / 8) / most;
      marks.add({ edge, x: at, y: at, distance: i }, most);
    }
    marks.place(width, height, arrowInset, zones, filled, (row, x, y) => {
      for (const [name, box] of buttons) if (x + size / 2 > box.left && x - size / 2 < box.right && y + size / 2 > box.top && y - size / 2 < box.bottom) hit.add('화살촉↔' + name);
    });
  }
  return [...hit];
}

/** 글이 빈칸이나 줄표가 아닌 자리에서 줄을 바꿨는가. */
function splitWord(node) {
  if (!node?.data) return false;
  const range = document.createRange();
  let line, before = ' ';
  for (let i = 0; i < node.data.length; i++) {
    range.setStart(node, i); range.setEnd(node, i + 1);
    const box = range.getBoundingClientRect(), now = node.data[i];
    if (!box.width || /\s/.test(now)) { before = now; continue; }
    if (line !== undefined && box.top > line + 4 && !/[\s\-–·,]/.test(before)) return true;
    line = box.top; before = now;
  }
  return false;
}
/** 전투를 덮고 여는 판(작전 지도, 무장고, 큰 지도)의 글과 단추를 하나씩 눌러 볼 자리에 놓고 잰다. */
window.sheet = () => {
  const dialog = [...document.querySelectorAll('dialog[open]:is(.argos-operation, .armory, #battle-navigation)')].filter(each => !each.hasAttribute('data-armory')).at(-1);
  if (!dialog) return ['덮는 판이 열리지 않음'];
  const found = [], coarse = document.body.dataset.device !== 'desktop', whole = dialog.getBoundingClientRect();
  const name = element => element.dataset?.plan ?? (element.textContent.trim().slice(0, 24) || element.getAttribute('aria-label') || element.className || element.tagName);
  const shown = element => element.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  const meet = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > .5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > .5;
  if (whole.left < -.5 || whole.top < -.5 || whole.right > innerWidth + .5 || whole.bottom > innerHeight + .5) found.push('판이 화면 밖');
  // 지도 위 장소 점은 작게 찍는 표시다. 이름은 지도 그림에 적힌다.
  const buttons = [...dialog.querySelectorAll('button')].filter(button => shown(button) && !button.closest('.operation-pins'));
  const words = [];
  for (const walk = document.createTreeWalker(dialog, NodeFilter.SHOW_TEXT); walk.nextNode();) {
    const node = walk.currentNode, owner = node.parentElement;
    if (!node.data.trim() || !shown(owner) || owner.closest('.operation-pins, .pick-rows')) continue;
    const range = document.createRange(); range.selectNodeContents(node);
    words.push({ range, owner, holder: owner.closest('button') });
  }
  const scrolls = element => { for (let up = element.parentElement; up && dialog.contains(up); up = up.parentElement) if (/auto|scroll/.test(getComputedStyle(up).overflowY)) return up; };
  // 출발점 이름은 열세 곳과 지도에서 누른 법정동이다. 네 언어에서 가장 긴 것을 차례로 넣어 낱말 안에서 끊기거나 칸을 넘는지 본다.
  const start = dialog.querySelector('.operation-edit strong');
  if (start) {
    const kept = start.firstChild.data;
    for (const each of [...dialog.querySelectorAll('.operation-pins button')].map(pin => pin.textContent).concat(['상왕십리동', '청량리동', '영등포동5가', '충정로3가', '평창동'].map(placeName))) {
      start.firstChild.data = each;
      const box = start.getBoundingClientRect(), row = start.parentElement.getBoundingClientRect(), plans = dialog.querySelector('.operation-plans').getBoundingClientRect();
      if (splitWord(start.firstChild)) found.push('낱말 안에서 끊긴 출발점 이름 ' + each);
      if (start.scrollWidth > start.clientWidth + 1 || box.top < row.top - .5 || box.bottom > plans.top + .5) found.push('칸을 넘친 출발점 이름 ' + each);
      const written = document.createRange(), label = document.createRange(), panel = dialog.querySelector('.operation-controls').getBoundingClientRect();
      written.selectNodeContents(start); label.selectNodeContents(dialog.querySelector('[data-origin]'));
      // 글자 상자는 글자보다 위아래로 2px쯤 크다.
      const over = written.getBoundingClientRect(), under = label.getBoundingClientRect();
      if (meet({ left: over.left, right: over.right, top: over.top + 2, bottom: over.bottom - 2 }, { left: under.left, right: under.right, top: under.top + 2, bottom: under.bottom - 2 })) found.push('출발점 이름이 단추 글을 덮음 ' + each);
      for (const button of dialog.querySelectorAll('.operation-edit button, [data-go]')) if (shown(button)) {
        const edge = button.getBoundingClientRect(), text = document.createRange(); text.selectNodeContents(button);
        if (text.getBoundingClientRect().width > edge.width - 4 || edge.right > panel.right + .5) found.push(`출발점 이름 ${each} 이(가) ${button.textContent} 단추를 밀어냄`);
        if (!button.matches('[data-origin]') && meet(edge, written.getBoundingClientRect())) found.push(`출발점 이름 ${each} 이(가) ${button.textContent} 단추에 걸림`);
      }
    }
    start.firstChild.data = kept;
    const stops = [...dialog.querySelectorAll('.operation-plans small')].find(shown)?.getBoundingClientRect();
    for (const plan of dialog.querySelectorAll('.operation-plans button')) {
      if (stops && getComputedStyle(plan.querySelector('small')).position === 'absolute' && meet(stops, plan.getBoundingClientRect())) found.push('경유지 글이 단추를 덮음 ' + plan.dataset.plan);
      for (const text of plan.querySelectorAll('b, span')) if (text.getBoundingClientRect().right > plan.getBoundingClientRect().right - 2 || text.scrollWidth > text.clientWidth + 1) found.push('단추를 넘친 길 글 ' + text.textContent);
    }
    for (const text of dialog.querySelectorAll('.operation-controls :is(b, span, small)')) if (shown(text) && splitWord(text.firstChild)) found.push('낱말 안에서 끊긴 길 글 ' + text.textContent.slice(0, 40));
  }
  // 길 목록을 밀기 전에, 목록 끝에 걸려 반쯤 잘린 글줄이 있는지 본다.
  // 만든 코스가 있으면 목록을 밀어 보므로 끝에 걸린 줄이 있다. 그때는 고른 코스가 목록 안에 보이는지를 본다.
  const plans = dialog.querySelector('.operation-plans'), many = plans?.querySelector('[data-own]'), picked = many && plans.querySelector('[aria-pressed=true]')?.getBoundingClientRect();
  if (picked && (picked.top < plans.getBoundingClientRect().top - .5 || picked.top > plans.getBoundingClientRect().bottom - 20)) found.push('고른 코스가 목록 밖');
  if (plans && !many) {
    const port = plans.getBoundingClientRect(), lines = new Set();
    for (const text of plans.querySelectorAll('b, span, small')) {
      const range = document.createRange(); range.selectNodeContents(text);
      for (const line of range.getClientRects()) if (line.top < port.top - .5 && line.bottom > port.top + .5 || line.top < port.bottom - .5 && line.bottom > port.bottom + .5) lines.add(text);
    }
    for (const text of lines) found.push(`목록 끝에서 반쯤 잘린 글 ${text.textContent.slice(0, 24)} (목록 ${Math.round(port.height)}px, 내용 ${plans.scrollHeight}px)`);
  }
  const scrolled = [...dialog.querySelectorAll('*')].filter(element => element.scrollHeight > element.clientHeight).map(element => [element, element.scrollTop]);
  for (const button of buttons) {
    const list = scrolls(button);
    if (list) button.scrollIntoView({ block: 'nearest' });
    const box = button.getBoundingClientRect(), port = (list ?? dialog).getBoundingClientRect();
    if (coarse && (box.width < 43.5 || box.height < 43.5)) found.push(`작은 단추 ${name(button)} ${Math.round(box.width)}×${Math.round(box.height)}`);
    if (box.left < port.left - .5 || box.right > port.right + .5 || box.top < port.top - .5 && box.height < port.height || box.bottom > port.bottom + .5 && box.height < port.height) found.push('판 밖 단추 ' + name(button));
    const middle = document.elementFromPoint((Math.max(box.left, port.left) + Math.min(box.right, port.right)) / 2, (Math.max(box.top, port.top) + Math.min(box.bottom, port.bottom)) / 2);
    if (!button.contains(middle)) found.push(`${name(button)} 단추를 ${middle ? name(middle) : '판 밖'} 이(가) 덮음`);
  }
  for (const { range, owner, holder } of words) {
    const box = range.getBoundingClientRect(), frame = ((owner.matches('.operation-plans small') ? owner.closest('.operation-plans') : holder) ?? owner.closest('section, header, footer, .operation-map') ?? dialog).getBoundingClientRect();
    if (box.left < frame.left - .5 || box.right > frame.right + .5 || holder && (box.top < frame.top - .5 || box.bottom > frame.bottom + .5)) found.push('넘친 글 ' + range.toString().trim().slice(0, 40));
  }
  // 단추와 단추, 단추와 바깥 글, 글과 글이 겹치는지 본다. 같은 목록 안의 것은 함께 밀리므로 지금 자리에서 견준다.
  const parts = [...buttons.map(element => ({ element, list: scrolls(element), box: element.getBoundingClientRect() })),
    ...words.filter(({ holder }) => !holder).map(({ owner, range }) => ({ element: owner, list: scrolls(owner), box: range.getBoundingClientRect() }))];
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    const a = parts[i], b = parts[j];
    if (a.element === b.element || a.list !== b.list || a.element.contains(b.element) || b.element.contains(a.element)) continue;
    // 낮은 화면의 출발점 이름은 출발점 단추 안에 적는다. 단추 글과 겹치는지는 위에서 봤다.
    if (a.element.matches('[data-origin]') && b.element.matches('.operation-edit strong')) continue;
    if (meet(a.box, b.box)) found.push(`${name(a.element)}↔${name(b.element)}`);
  }
  for (const [element, top] of scrolled) element.scrollTop = top;
  // 작전 지도의 장소 점은 9~18px로 보인다. 손가락은 점 밖도 누르고, 점과 점 사이에서는 가까운 점이 눌린다.
  const dots = [...dialog.querySelectorAll('.operation-pins button')].filter(shown).map(element => {
    const box = element.getBoundingClientRect(), { minWidth, minHeight } = getComputedStyle(element);
    return { element, box, minWidth, minHeight, x: box.x + box.width / 2, y: box.y + box.height / 2 };
  });
  for (const dot of dots) if (dot.box.width < 8.5 || dot.box.width > 18.5 || Math.abs(dot.box.width - dot.box.height) > .5) found.push(`장소 점 ${name(dot.element)} ${Math.round(dot.box.width)}×${Math.round(dot.box.height)} (최소 ${dot.minWidth}×${dot.minHeight})`);
  found.push(...pinsOnNames(dialog, dots));
  if (dialog.id === 'battle-navigation') found.push(...namesOnMap(dialog));
  for (const list of dialog.querySelectorAll('.operation-plans small, .operation-plans span, .operation-plans b')) if (list.scrollHeight > list.clientHeight + 1 && getComputedStyle(list).display !== 'inline' || list.getBoundingClientRect().bottom > (getComputedStyle(list).position === 'absolute' ? list.closest('.operation-plans') : list.closest('button')).getBoundingClientRect().bottom + .5) found.push('잘린 길 글 ' + list.textContent.slice(0, 30));
  const nearest = (x, y) => dots.reduce((best, dot) => Math.hypot(dot.x - x, dot.y - y) < Math.hypot(best.x - x, best.y - y) ? dot : best);
  for (const dot of dots) for (const [dx, dy] of [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8], [19, 0], [-19, 0], [0, 19], [0, -19]]) {
    const x = dot.x + dx, y = dot.y + dy, hit = document.elementFromPoint(x, y)?.closest('.operation-pins button'), near = nearest(x, y);
    const pressed = dots.find(each => each.element === hit), far = each => Math.hypot(each.x - x, each.y - y);
    // 두 점에서 거의 같은 거리면 어느 쪽이든 된다. 점끼리 겹쳐 보이는 자리에서는 눈에 보이는 점이 눌려야 맞다.
    if (pressed && far(pressed) > 9 && far(near) + 1 < far(pressed)) found.push(`${name(near.element)} 점 가까이를 눌렀는데 ${name(hit)} 점이 눌림`);
    if (coarse && near === dot && !hit && dots.every(each => each === dot || Math.max(Math.abs(each.x - dot.x), Math.abs(each.y - dot.y)) > 40) && dialog.querySelector('.operation-map canvas') === document.elementFromPoint(x, y)) found.push(`${name(dot.element)} 점의 누르는 자리가 40px보다 작음`);
  }
  // 이웃 점이나 다른 것에 덮여 어디를 눌러도 눌리지 않는 점은 실패다.
  for (const dot of dots) {
    let own = false;
    for (let dy = -9; dy <= 9 && !own; dy++) for (let dx = -9; dx <= 9 && !own; dx++) own = Math.hypot(dx, dy) <= 9 && dot.element.contains(document.elementFromPoint(dot.x + dx, dot.y + dy));
    if (!own) found.push(`${name(dot.element)} 점을 누를 자리가 없음`);
  }
  // 지도와 목록이 다른 것에 밀려 읽을 수 없이 납작해지지 않아야 한다.
  for (const part of dialog.querySelectorAll('canvas, .operation-plans, .armory-stage, .armory-panel')) if (part.clientHeight < 120) found.push(`${part.className || part.tagName} 높이 ${part.clientHeight}px`);
  return found;
};

window.rects = () => {
  const out = {};
  const shown = element => element && element.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  const add = (name, element, text) => {
    if (!shown(element)) return;
    let box = element.getBoundingClientRect();
    if (text) { const range = document.createRange(); range.selectNodeContents(element); box = range.getBoundingClientRect(); }
    if (box.width > 0 && box.height > 0) out[name] = { x: box.x, y: box.y, r: box.right, b: box.bottom, w: box.width, h: box.height };
  };
  add('log', $('#battle-log > div'));
  add('pause', $('#battle-pause'));
  add('ticker', $('#battle-ticker'), true);
  // 무전은 가운데로 맞춘 글이라 줄마다 폭이 다르다. 발사 단추와는 줄마다 견준다.
  const ticker = [];
  if (out.ticker) for (const part of $('#battle-ticker').children) { const range = document.createRange(); range.selectNodeContents(part); ticker.push(...[...range.getClientRects()].map(line => ({ x: line.x, y: line.y, r: line.right, b: line.bottom }))); }
  add('map', $('#battle-map'));
  add('meter', $('#battle-meter'));
  add('cam', $('#battle-cam'));
  add('status', $('#battle-hud .field-status'));
  add('breach-tool', $('.breach-tool'));
  document.querySelectorAll('.breach-keys button').forEach((button, i) => add('breach-' + (i + 1), button));
  add('breach-gauge', $('.breach-gauge'));
  add('stick', $('#stick-base'));
  // 스틱은 보이는 원판보다 넓은 자리에서 손가락을 받는다. 시각 막대가 이 자리에 걸친 것을 원판만 재서 놓쳤다(2026-12-24).
  add('stickZone', $('#stick-zone'));
  for (const key of ['main', 'pod', 'target', 'command']) add('fire-' + key, $(`[data-touch=${key}]`));
  add('musicKey', $('.music-key'));
  if ($('#timeline')?.hasAttribute('data-open') || document.body.dataset.device === 'desktop') add('timePanel', $('#timeline')); else add('timeKey', $('#timeline'));
  add('player', $('.music-player'));
  add('bubble', $('#argos-talk'));
  add('debrief', $('#battle-debrief'));
  if (shown($('#battle-command'))) {
    add('menu-title', $('.command-title'));
    for (const cell of document.querySelectorAll('.command-cell')) add('menu-' + cell.dataset.direction, cell);
    add('menu-sound', $('.command-sound'));
    add('menu-language', $('.command-language'));
    add('menu-fps', $('.command-fps'));
    add('menu-armory', $('.command-armory'));
    add('menu-turrets', $('.command-weapons'));
    for (const button of document.querySelectorAll('.command-exits button')) add('menu-' + button.dataset.exit, button);
  }
  // 눌러야 하는 것의 크기와 판 안의 넘침.
  const small = [], clipped = coveredArrows(shown);
  const turrets = $('.command-weapons');
  if (shown(turrets)) {
    const list = turrets.getBoundingClientRect();
    if (list.left < 0 || list.top < 0 || list.right > innerWidth || list.bottom > innerHeight) clipped.push('포탑별 목록이 화면 밖으로 나감');
    // 아이패드 크기에서 긴 무기 이름과 "양용"이 꺾여 칸 밖으로 나갔다(2026-12-26).
    for (const row of turrets.querySelectorAll('button')) {
      if (!shown(row)) continue;
      const box = row.getBoundingClientRect();
      for (const part of row.querySelectorAll('svg, b, span > span, small')) {
        if (!shown(part)) continue;
        const range = document.createRange(); range.selectNodeContents(part);
        const at = part.matches('svg') ? part.getBoundingClientRect() : range.getBoundingClientRect(), text = part.textContent.trim() || '그림';
        if (at.left < box.left - .5 || at.right > box.right + .5 || at.top < box.top - .5 || at.bottom > box.bottom + .5) clipped.push(`포탑별 목록의 칸 밖으로 나감 ${text}`);
        if (!part.matches('svg') && at.height > parseFloat(getComputedStyle(part).fontSize) * 1.8) clipped.push(`포탑별 목록의 글이 꺾임 ${text}`);
      }
    }
  }
  if (shown($('#mode-switch'))) clipped.push('탐색의 투입 단추가 전투에 보임');
  // 44px 은 손가락의 기준이다. 데스크톱에서는 시계의 단추만 잰다.
  for (const element of document.querySelectorAll(document.body.dataset.device === 'desktop' ? '#timeline button' : '.music-player button, .music-key, #timeline button, #battle-pause, #battle-breach button, #fire-pad button, .command-cell, .command-sound, .command-foot button, #battle-debrief button, #argos-archive header button')) {
    if (!shown(element)) continue;
    const box = element.getBoundingClientRect();
    if (box.width < 43.5 || box.height < 43.5) small.push(`${element.className || element.id || element.dataset.touch} ${Math.round(box.width)}×${Math.round(box.height)}`);
  }
  const panel = $('#battle-debrief[open]');
  if (panel && panel.scrollHeight > panel.clientHeight + 1) clipped.push('결산 판 넘침 ' + (panel.scrollHeight - panel.clientHeight) + 'px');
  for (const text of panel?.querySelectorAll('button, dd, dt, li > *, h2, p') ?? []) if (text.scrollWidth > text.clientWidth + 1 && getComputedStyle(text).display !== 'inline') clipped.push('결산 글 넘침 ' + text.textContent);
  // 보이는 단추와 다이얼은 그 자리를 눌렀을 때 맨 위에 있어야 한다. 명령·멈춤·기록은 조작판을 덮고 연다.
  if (!shown($('#battle-command')) && !shown($('#argos-archive')) && !$('#battle-debrief[data-modal]')) {
    for (const element of document.querySelectorAll('.music-key, .music-player button:not(.music-list button), #timeline :is(button, .time-dial, .time-line), #battle-pause, #battle-breach button, #battle-map > button, #fire-pad button, #stick-base')) {
      if (!shown(element) || (element.id !== 'stick-base' && getComputedStyle(element).pointerEvents === 'none')) continue;
      const box = element.getBoundingClientRect(), owner = element.id === 'stick-base' ? element.parentNode : element, over = new Set();
      for (const [x, y] of [[.5, .5], [.12, .5], [.88, .5], [.5, .12], [.5, .88]]) {
        const hit = document.elementFromPoint(box.x + box.width * x, box.y + box.height * y);
        if (hit && !owner.contains(hit) && !(owner.matches('.time-dial') && hit.closest('.time-play'))) over.add(hit.id || hit.className || hit.tagName);
      }
      if (over.size) clipped.push(`${element.id || element.className || element.dataset.touch} 위를 ${[...over].join('·')} 이(가) 덮음`);
    }
  }
  // 멈춤 화면의 단추는 덮고 있는 조작판보다 위라야 한다. 746×420 에서 조종 원판의 손가락 자리가 "한국어"를 덮어 눌리지 않았다(2026-12-26).
  if (shown($('#battle-command')) && $('#battle-command').hasAttribute('data-paused') && !shown($('#argos-archive')) && !panel?.hasAttribute('data-modal')) for (const button of document.querySelectorAll('#battle-command button, #battle-pause')) {
    if (!shown(button) || getComputedStyle(button).pointerEvents === 'none') continue;
    const box = button.getBoundingClientRect(), over = new Set();
    for (const [x, y] of [[.5, .5], [.12, .5], [.88, .5]]) {
      const hit = document.elementFromPoint(box.x + box.width * x, box.y + box.height * y);
      if (hit && !button.contains(hit)) over.add(hit.id || hit.className || hit.tagName);
    }
    if (button.scrollWidth > button.clientWidth + 1 || button.scrollHeight > button.clientHeight + 1) clipped.push('멈춤 화면의 단추 글 넘침 ' + button.textContent.trim());
    if (over.size) clipped.push(`멈춤 화면의 ${button.textContent.trim() || button.id} 위를 ${[...over].join('·')} 이(가) 덮음`);
  }
  // 데스크톱에서 음악 재생기를 편 동안 타격 단추를 감춰, 도구를 눌러도 아무것도 나오지 않았다(2026-12-28).
  if (document.body.dataset.device === 'desktop' && $('#battle-hud[data-tools]') && !shown($('#battle-command'))) {
    const seen = [...document.querySelectorAll('.breach-keys button')].filter(shown).length;
    if (seen !== 4) clipped.push(`도구를 폈는데 타격 단추가 ${seen}개만 보임`);
  }
  for (const button of document.querySelectorAll('#battle-breach button')) {
    if (!shown(button)) continue;
    if (button.scrollWidth > button.clientWidth + 1 || button.scrollHeight > button.clientHeight + 1) clipped.push('타격 단추 글 넘침 ' + button.textContent);
    // 조종 원판의 손가락 자리가 단추를 덮으면 눌러도 전차가 움직인다.
    const box = button.getBoundingClientRect();
    for (const [x, y] of [[box.left + 3, box.bottom - 3], [box.right - 3, box.bottom - 3], [(box.left + box.right) / 2, (box.top + box.bottom) / 2]]) if (!button.contains(document.elementFromPoint(x, y)) && !document.elementFromPoint(x, y)?.closest('#argos-archive')) clipped.push('타격 단추 가려짐 ' + button.textContent);
  }
  const meter = $('#battle-meter');
  if (shown(meter)) {
    const area = meter.getBoundingClientRect();
    for (const row of meter.children) {
      const box = row.getBoundingClientRect();
      if (box.top < area.top - .5 || box.bottom > area.bottom + .5 || box.left < area.left - .5 || box.right > area.right + .5) clipped.push('수치 칸 글 잘림 ' + row.textContent);
    }
  }
  const log = $('#battle-log > div'), last = log?.lastElementChild;
  // 영상 칸을 펴면 로그 자리가 줄어 앞줄부터 가린다.
  if (shown(last) && !document.body.dataset.panels?.includes('video') && last.getBoundingClientRect().top < Math.max(log.getBoundingClientRect().top, $('#battle-log').getBoundingClientRect().top) - 1) clipped.push('로그 줄 잘림');
  const page = $('#argos-archive:not([hidden]) .argos-page');
  if (page && page.clientHeight < 120) clipped.push('기록 본문 좁음');
  // 로그가 가득 차도 줄이 잘리지 않는다. 휴대폰은 보이는 줄 수가 적고 그 밖은 열여덟 줄이 모두 보인다.
  const diary = $('#battle-log > div');
  if (shown(diary) && diary.childElementCount === 18) {
    const area = diary.getBoundingClientRect(), rows = [...diary.children].map(row => row.getBoundingClientRect());
    const whole = rows.filter(row => row.top >= area.top - .5 && row.bottom <= area.bottom + .5).length;
    if (rows.some(row => row.top < area.top - .5 && row.bottom > area.top + .5)) clipped.push('로그 맨 윗줄 잘림');
    if (document.body.dataset.device !== 'phone' && whole < 18) clipped.push(`로그 열여덟 줄 가운데 ${whole}줄만 온전함`);
  }
  const dock = $('.music-player');
  if (shown(dock)) {
    if (dock.scrollWidth > dock.clientWidth + 1) clipped.push('플레이어 가로 넘침');
    if (dock.dataset.video === undefined && dock.querySelector('.music-timeline input').getBoundingClientRect().width < 36) clipped.push('재생 위치 막대 좁음');
    const video = dock.querySelector('.music-video iframe');
    if (shown(video)) {
      const area = video.getBoundingClientRect();
      // 손가락을 받지 않는 글은 눌러 보기로 잡히지 않는다. 영상 칸과 네모를 직접 견준다.
      for (const selector of ['#argos-talk', '#argos-signal', '#battle-ticker > *', '#battle-log > div', '.field-status', '#battle-ammo', '#battle-hints', '#battle-cam', '#battle-map']) {
        for (const element of document.querySelectorAll(selector)) {
          if (!shown(element)) continue;
          const box = element.getBoundingClientRect();
          if (Math.min(box.right, area.right) - Math.max(box.left, area.left) > .5 && Math.min(box.bottom, area.bottom) - Math.max(box.top, area.top) > .5) clipped.push('영상 칸과 겹침 ' + selector + ' ' + [box, area].map(b => [b.x, b.y, b.width, b.height].map(Math.round).join(',')).join(' / '));
        }
      }
      if (area.width < 199.5 || area.height < 199.5) clipped.push(`영상 칸 ${Math.round(area.width)}×${Math.round(area.height)}`);
      if (area.x < -.5 || area.y < -.5 || area.right > innerWidth + .5 || area.bottom > innerHeight + .5) clipped.push('영상 칸 화면 밖');
      for (const x of [.03, .5, .97]) for (const y of [.03, .5, .97]) {
        const hit = document.elementFromPoint(area.x + area.width * x, area.y + area.height * y);
        if (hit && hit !== video) clipped.push(`영상 칸 위를 ${hit.id || hit.className || hit.tagName} 이(가) 덮음`);
      }
    }
    if (!dock.querySelector('.music-list').hidden && dock.querySelector('.music-list').clientHeight < 80) clipped.push('곡 목록 두 줄 미만');
  }
  const dial = $('#timeline[data-open] .time-dial');
  if (shown(dial) && dial.getBoundingClientRect().width < 120) clipped.push('다이얼 작음');
  for (const [name, box] of Object.entries(out)) if (box.x < -.5 || box.y < -.5 || box.r > innerWidth + .5 || box.b > innerHeight + .5) clipped.push(name + ' 화면 밖');
  // 작은 지도의 윗변은 티커 주황 글자의 윗변 높이다.
  const channel = $('#battle-ticker > :first-child');
  if (out.map && channel?.textContent && shown(channel)) {
    const range = document.createRange(); range.selectNodeContents(channel);
    const off = (out.meter ?? out.map).y - range.getBoundingClientRect().top;
    if (Math.abs(off) > 3) clipped.push('작은 지도 윗변과 티커 주황 글의 높이 차 ' + off.toFixed(1) + 'px');
  }
  if (window.paused && !(shown($('#battle-command')) && $('#battle-pause').hasAttribute('data-stopped'))) clipped.push('기록을 닫았는데 멈춤 화면이 없음');
  clipped.push(...window.tickerFaults ?? []);
  return { out, ticker, small, clipped };
};
