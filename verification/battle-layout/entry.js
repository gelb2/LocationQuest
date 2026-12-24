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
import { DEFAULT_LOADOUT, WEAPON_CATALOG } from '@repo/game-mode/src/weapons/catalog.js';
import { locationLabel } from '@repo/game-map/src/battle/navigation-label.js';
import { mountDebrief } from '@repo/game-map/src/battle/debrief-panel.js';
import { say, speak } from '@repo/game-map/src/battle/copy/index.js';
import { argosCopy } from '@repo/game-map/src/battle/copy/argos.js';

const pads = import.meta.glob('@repo/game-map/src/battle/touch-pad.js', { eager: true });
const drawn = import.meta.glob('@repo/game-map/src/battle/icons.js', { eager: true });
const panels = import.meta.glob('@repo/game-map/src/battle/panels.js', { eager: true });
const $ = selector => document.querySelector(selector);
const frame = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));

function longest(value, keep, found = []) {
  if (value && typeof value === 'object') { if (keep(value)) found.push(value); Object.values(value).forEach(each => longest(each, keep, found)); }
  return found;
}

window.mount = async ({ safe, lang, mouse }) => {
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
  const archive = mountArchive({ state: { chapters: new Set([1]), reading: { chapter: 1, offset: 0 } }, read() {} }, { latest: () => ['[00:00]\n기록'] }, signal, () => {});
  const noop = () => {};
  mountCommand({ records: { confirm: noop }, driveLocked: () => false, lockDrive: noop, navigation: { stops: [{ name: '신림동' }] } },
    { setTargetMode: noop, targetMode: () => 'both', cycleTargetMode: noop, countedWeapons: () => ['main', 'pod', ...Object.values(DEFAULT_LOADOUT)], weaponTargetModes: Object.fromEntries(Object.values(WEAPON_CATALOG).map(({ id }, i) => [id, ['both', 'ground', 'air'][i % 3]])),
      ROE_META: { both: { label: '양용' }, ground: { label: '지상' }, air: { label: '공중' } } }, noop, noop,
    { presets: [], set: noop, open: noop, plans: [{ id: 'a', label: '신림동' }], activePlan: 'a', follow: noop }, archive.open, noop);
  // 결산 판은 가장 긴 값(긴 길, 한 시간이 넘는 회차, 세 자리 전과, 전략 타격 네 줄)으로 띄운다.
  const each = value => ({ escortDeploy: value, iffSpoof: value, cruiseSalvo: value, rodsFromGod: value });
  const stats = { driven: 0, kills: {}, buildings: 0, breachUsed: each(0), breachKills: each(0) }, field = { clock: 0, stats };
  const debrief = mountDebrief({ parent: $('#battle-hud'), field, halt: noop, armory: noop, resortie: noop,
    navigation: { plans: [{ id: 'long', label: '긴 길' }], activePlan: 'long', returning: false, nextSortie: noop } });
  debrief.start({ fresh: true });
  const run = () => {
    stats.driven = 73798; field.clock = 9180; stats.buildings = 412; stats.scrapEarned = 128640;
    stats.kills = { heavy: 188, light: 204, air: 96, jet: 132 }; stats.breachUsed = each(12); stats.breachKills = each(148);
  };
  // 게임이 끼우는 타격 셋을 단다. 순항 미사일 살보는 숨긴 채다.
  let saved = 25;
  const breach = openBreach({ field, records: { getItem: () => JSON.stringify({ gauge: saved }), mark() {} } });
  for (const { name } of strikes) if (name !== 'cruiseSalvo') breach.install(name, { run() {}, left: () => 0 });
  const strikeHud = mountBreach({ field, breach, camera: null, canvas: document.createElement('canvas') });
  strikeHud.show(true);
  for (let i = 0; i < 20; i++) breach.scan();
  strikeHud.draw();
  await speak(lang);
  $('#mode-switch').hidden = false;
  const picture = Object.values(drawn)[0]?.icon('explore') ?? '';
  $('#mode-switch').innerHTML = `${picture}<span>${say('서울 탐색')}</span>`;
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
  const camera = { matrixWorldInverse: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] },
    projectionMatrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } };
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
    async ticker() { view.radioOpen(radio.channel); view.radioText(radio.text, ''); await frame(); },
    async log() {
      view.logOpen();
      for (let i = 0; i < 6; i++) { view.logLine(false); view.logText(lines[i] ?? '> ' + say('외부 조종 감지')); }
      await frame();
    },
    async bubble() {
      // 실제 기록에서 글자가 가장 많은 장을 띄운다. 짧은 견본으로 재서 영어·독일어의 겹침을 놓쳤다(2026-12-24).
      const page = [pack.memories, pack.places, pack.water].flatMap(Object.values).flatMap(lines => layPages(lines, pack.who))
        .reduce((most, each) => each.line.text.length > most.line.text.length ? each : most), { text } = page.line;
      view.talkOpen(page.title, page.line, 0, 12);
      view.talkText(text.length, 1, false);
      view.follow(camera, { x: 0, y: -11.5, z: 0 });
      for (let i = 0; i < 4; i++) { await frame(); view.follow(camera, { x: 0, y: -11.5, z: 0 }); }
      await frame();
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
    async abort() { run(); debrief.abort(); await frame(); },
  };
  await frame();
};

/** 화면 밖의 적이 네 변에 고루 있을 때 화살촉이 놓이는 자리와, 그 자리에 걸친 단추를 찾는다. */
function coveredArrows(shown) {
  const nodes = [...document.querySelectorAll(arrowKeepOut)].map(node => [node.id, boxOf(node)]).filter(([, box]) => box.width && box.height);
  const zones = new Float64Array(nodes.length * 4), width = screenWidth(), height = screenHeight(), phone = document.body.dataset.device === 'phone';
  let filled = 0;
  for (const [id, box] of nodes) filled = arrowZone(zones, filled, id, box);
  const buttons = [...document.querySelectorAll('#mode-switch, #battle-pause, .music-key, #fire-pad button, #battle-breach button, #battle-map, #battle-cam')].filter(shown).map(node => [node.id || node.className || node.dataset.touch, boxOf(node)]);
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
  add('mode', $('#mode-switch'));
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
  }
  // 눌러야 하는 것의 크기와 판 안의 넘침.
  const small = [], clipped = coveredArrows(shown);
  // 44px 은 손가락의 기준이다. 데스크톱에서는 시계의 단추만 잰다.
  for (const element of document.querySelectorAll(document.body.dataset.device === 'desktop' ? '#timeline button' : '.music-player button, .music-key, #timeline button, #battle-pause, #battle-breach button, #fire-pad button, .command-cell, .command-sound, .command-foot button, #mode-switch, #battle-debrief button, #argos-archive header button')) {
    if (!shown(element)) continue;
    const box = element.getBoundingClientRect();
    if (box.width < 43.5 || box.height < 43.5) small.push(`${element.className || element.id || element.dataset.touch} ${Math.round(box.width)}×${Math.round(box.height)}`);
  }
  const panel = $('#battle-debrief[open]');
  if (panel && panel.scrollHeight > panel.clientHeight + 1) clipped.push('결산 판 넘침 ' + (panel.scrollHeight - panel.clientHeight) + 'px');
  for (const text of panel?.querySelectorAll('button, dd, dt, li > *, h2, p') ?? []) if (text.scrollWidth > text.clientWidth + 1 && getComputedStyle(text).display !== 'inline') clipped.push('결산 글 넘침 ' + text.textContent);
  // 보이는 단추와 다이얼은 그 자리를 눌렀을 때 맨 위에 있어야 한다. 명령·멈춤·기록은 조작판을 덮고 연다.
  if (!shown($('#battle-command')) && !shown($('#argos-archive')) && !$('#battle-debrief[data-modal]')) {
    for (const element of document.querySelectorAll('.music-key, .music-player button:not(.music-list button), #timeline :is(button, .time-dial, .time-line), #battle-pause, #battle-breach button, #mode-switch, #battle-map > button, #fire-pad button, #stick-base')) {
      if (!shown(element) || (element.id !== 'stick-base' && getComputedStyle(element).pointerEvents === 'none')) continue;
      const box = element.getBoundingClientRect(), owner = element.id === 'stick-base' ? element.parentNode : element, over = new Set();
      for (const [x, y] of [[.5, .5], [.12, .5], [.88, .5], [.5, .12], [.5, .88]]) {
        const hit = document.elementFromPoint(box.x + box.width * x, box.y + box.height * y);
        if (hit && !owner.contains(hit) && !(owner.matches('.time-dial') && hit.closest('.time-play'))) over.add(hit.id || hit.className || hit.tagName);
      }
      if (over.size) clipped.push(`${element.id || element.className || element.dataset.touch} 위를 ${[...over].join('·')} 이(가) 덮음`);
    }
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
  const page = $('#argos-archive:not([hidden]) .argos-page');
  if (page && page.clientHeight < 120) clipped.push('기록 본문 좁음');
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
  return { out, small, clipped };
};
