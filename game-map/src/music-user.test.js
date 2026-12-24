// 정본: [음악 플레이어](../../game-mode/README.md#음악-플레이어)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { parseYouTube, removeYouTube, saveYouTube, youtubeItems, youtubeStore, youtubeTrack } from '../../game-mode/src/ui/youtube-link.mjs';
import { audioFile, fileRecord, fileTrack, storeFile, storedFiles } from '../../game-mode/src/ui/user-files.mjs';
import { videoSource } from '../../game-mode/src/ui/video-frame.js';
import { account, tokenKey } from '../../game-mode/src/ui/youtube-account.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const tracks = JSON.parse(read('../../game-mode/src/ui/music-tracks.json'));
const ID = 'dQw4w9WgXcQ', LIST = 'PL0123456789abcdef';

/** 전역 값을 시험 동안만 바꾼다. */
function give(t, values) {
  for (const [name, value] of Object.entries(values)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => original ? Object.defineProperty(globalThis, name, original) : delete globalThis[name]);
  }
}
const shelf = (saved = {}) => {
  const values = new Map(Object.entries(saved));
  return { values, getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
};

test('유튜브 영상과 재생목록 주소에서 ID를 뽑는다', () => {
  for (const address of [`https://www.youtube.com/watch?v=${ID}`, `https://youtu.be/${ID}?t=3`, `youtu.be/${ID}`, `  https://m.youtube.com/shorts/${ID} `,
    `https://youtube.com/live/${ID}`, `https://music.youtube.com/watch?v=${ID}&feature=share`, `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube.com/watch?v=${ID}&list=RD${ID}`]) assert.deepEqual(parseYouTube(address), { kind: 'video', id: ID }, address);
  for (const address of [`https://www.youtube.com/playlist?list=${LIST}`, `https://www.youtube.com/watch?v=${ID}&list=${LIST}`, `https://youtu.be/${ID}?list=${LIST}`])
    assert.deepEqual(parseYouTube(address), { kind: 'playlist', id: LIST }, address);
});

test('가짜 도메인, 다른 주소 방식, 스크립트 문자열은 받지 않는다', () => {
  for (const address of ['', '음악', `https://youtube.com.example.com/watch?v=${ID}`, `https://evilyoutube.com/watch?v=${ID}`, `https://youtube.com@example.com/watch?v=${ID}`,
    `https://user:pw@youtube.com/watch?v=${ID}`, `https://youtube.com:8443/watch?v=${ID}`, `javascript:alert(1)//youtu.be/${ID}`, `data:text/html,youtu.be/${ID}`,
    '<script>alert(1)</script>', `https://www.youtube.com/watch?v="><img src=x>`, `https://www.youtube.com/watch?v=${ID}x`, 'https://www.youtube.com/playlist?list=WL',
    'https://www.youtube.com/playlist?list=PL<script>', 'https://www.youtube.com/@channel', `https://example.com/?u=https://youtu.be/${ID}`])
    assert.equal(parseYouTube(address), null, address);
});

test('액자 주소는 유튜브의 삽입 주소이고 조작 단추를 숨기지 않는다', () => {
  const video = new URL(videoSource({ kind: 'video', id: ID }, { origin: 'https://example.invalid', start: 41.7 }));
  assert.equal(video.origin + video.pathname, 'https://www.youtube.com/embed/' + ID);
  assert.equal(video.searchParams.get('start'), '41');
  assert.equal(video.searchParams.get('controls'), null);
  assert.equal(video.searchParams.get('autoplay'), null);
  const list = new URL(videoSource({ kind: 'playlist', id: LIST }, { origin: 'https://example.invalid', autoplay: true }));
  assert.deepEqual([list.pathname, list.searchParams.get('listType'), list.searchParams.get('list'), list.searchParams.get('autoplay')], ['/embed', 'playlist', LIST, '1']);
});

test('저장한 주소는 모르는 값을 남기고 빠진 제목은 종류 이름으로 보인다', t => {
  const storage = shelf({ [youtubeStore]: JSON.stringify({ v: 7, later: true, items: [{ kind: 'video', id: ID, mood: 'calm' }, { kind: 'channel', id: 'x' }, { kind: 'video', id: '../x' }, null] }) });
  give(t, { localStorage: storage });
  assert.deepEqual(youtubeItems(), [{ kind: 'video', id: ID, mood: 'calm' }]);
  assert.equal(youtubeTrack(youtubeItems()[0]).title, 'YouTube 영상');
  assert.equal(youtubeTrack({ kind: 'playlist', id: LIST, title: 3 }).title, 'YouTube 재생목록');
  assert.ok(saveYouTube({ kind: 'video', id: ID, title: '곡' }));
  assert.ok(saveYouTube({ kind: 'playlist', id: LIST }));
  const saved = JSON.parse(storage.values.get(youtubeStore));
  assert.deepEqual([saved.v, saved.later, saved.items.length, saved.items[0]], [7, true, 5, { kind: 'video', id: ID, mood: 'calm', title: '곡' }]);
  removeYouTube({ kind: 'video', id: ID });
  assert.deepEqual(youtubeItems(), [{ kind: 'playlist', id: LIST }]);
  for (const broken of ['{', 'null', '[1]', '"x"', '{"items":3}']) {
    storage.values.set(youtubeStore, broken);
    assert.deepEqual(youtubeItems(), [], broken);
  }
});

/** 파일 저장소만 흉내 낸다. */
function database(records, version = 1) {
  const later = run => { const request = {}; queueMicrotask(() => { request.result = run(); request.onsuccess?.(); }); return request; };
  const db = { version, objectStoreNames: { contains: () => true }, close() {},
    transaction() {
      const transaction = { objectStore: () => ({
        count: () => later(() => records.size),
        getAll: () => later(() => [...records.values()]),
        put: record => later(() => records.set(record.id, record)),
        delete: id => later(() => records.delete(id))
      }) };
      setImmediate(() => transaction.oncomplete());
      return transaction;
    } };
  return { open: () => later(() => db) };
}

test('기기 파일은 더한 차례로 되살리고, 저장소가 없거나 값이 빠진 줄은 넘긴다', async t => {
  assert.deepEqual(await storedFiles(), []);
  const blob = new Blob(['x']);
  give(t, { indexedDB: database(new Map([['b', { id: 'b', blob, added: 2 }], ['a', { id: 'a', name: '첫 곡', blob, added: 1, extra: 1 }], ['c', { id: 'c' }]]), 9) });
  const saved = await storedFiles();
  assert.deepEqual(saved.map(each => fileTrack(each).title), ['첫 곡', '음악 파일']);
  assert.equal(fileTrack(saved[0]).key, 'file:a');
  assert.equal(fileRecord({ name: 'my.song.mp3' }).name, 'my.song');
  assert.ok(audioFile({ name: 'a.m4a', type: '' }) && audioFile({ name: 'a', type: 'audio/mpeg' }));
  assert.ok(!audioFile({ name: 'a.txt', type: 'text/plain' }));
});

test('지도와 게임 모드의 보안 정책은 기기 파일의 blob 소리를 열고, 연결한 곡 때문에 바깥 연결을 늘리지 않는다', () => {
  const config = read('../../next.config.mjs');
  assert.match(config, /"media-src blob:", musicFrame/);
  assert.match(config, /"media-src 'self' blob:"/);
  // 구글 주소는 유튜브 계정의 클라이언트 ID가 있을 때만 연다. 주소와 파일로 연결한 곡은 바깥 연결이 없다.
  assert.match(config, /accountConnect = youtubeAccount \? ' https:\/\/www\.googleapis\.com https:\/\/oauth2\.googleapis\.com' : ''/);
  assert.equal(config.match(/googleapis\.com/g).length, 2);
});

test('영상 칸은 200px 이상이고, 음악이 효과음 장치를 쓰거나 줄이지 않는다', () => {
  assert.match(read('../../game-mode/src/ui/music-player.css'), /\.music-video iframe\{[^}]*height:200px/);
  for (const file of ['music-player.js', 'local-file.js', 'video-frame.js', ...readdirSync(new URL('../../game-mode/src/ui/music-player/', import.meta.url)).map(name => 'music-player/' + name)]) assert.ok(!/gameAudioContext|DynamicsCompressor/.test(read('../../game-mode/src/ui/' + file)), file);
});

class Element extends EventTarget {
  children = [];
  dataset = {};
  style = { setProperty() {}, removeProperty() {} };
  nodes = new Map();
  get firstElementChild() { return this.children[0]; }
  append(...items) { for (const item of items) item.parent = this; this.children.push(...items); }
  replaceChildren(...items) { this.children = items; }
  remove() { this.removed = true; if (this.parent) this.parent.children = this.parent.children.filter(each => each !== this); }
  setAttribute(name, value) { this[name] = value; }
  getAttribute(name) { return this[name] ?? null; }
  focus() {}
  getBoundingClientRect() { return { x: 0, y: 0, left: 0, top: 0, width: 304, height: 243 }; }
  querySelector(selector) {
    if (!this.nodes.has(selector)) {
      const node = new Element();
      if (selector === '.music-times') node.append(new Element(), new Element());
      this.nodes.set(selector, node);
    }
    return this.nodes.get(selector);
  }
}
const click = node => node.dispatchEvent(new Event('click'));
const settle = () => new Promise(done => setImmediate(done));

/** 실제 플레이어를 붙인다. 화면 요소, 소리 장치, 유튜브 응답만 대신한다. */
async function player(t, { saved = {}, records = new Map(), indexedDB = database(records) } = {}) {
  const hook = registerHooks({ resolve(id, context, next) {
    if (id === './music-player.css') return { shortCircuit: true, url: 'data:text/javascript,export {}' };
    return next(id, context);
  } });
  const { mountMusicPlayer } = await import('../../game-mode/src/ui/music-player.js').finally(() => hook.deregister());
  const window = Object.assign(new EventTarget(), {}), frames = [], audios = [], storage = shelf(saved);
  window.AudioContext = class { state = 'running'; destination = {}; currentTime = 0;
    addEventListener() {} async resume() { this.state = 'running'; } async suspend() { this.state = 'suspended'; }
    createGain() { return { gain: { value: 1 }, connect: to => to }; }
    createMediaElementSource() { return { connect: to => to }; }
  };
  const document = Object.assign(new EventTarget(), { hidden: false, body: new Element(), createElement(name) {
    const node = new Element();
    node.tag = name;
    if (name === 'iframe') {
      node.commands = [];
      node.contentWindow = { postMessage: data => node.commands.push(JSON.parse(data)) };
      frames.push(node);
    }
    if (name === 'audio') {
      Object.assign(node, { paused: true, ended: false, currentTime: 0, canPlayType: () => '', load() {}, removeAttribute() { delete this.src; },
        play() { this.paused = false; return Promise.resolve(); }, pause() { this.paused = true; } });
      audios.push(node);
    }
    return node;
  } });
  give(t, { window, document, addEventListener: window.addEventListener.bind(window), location: { origin: 'https://example.invalid' },
    localStorage: storage, indexedDB, matchMedia: () => ({ matches: false }), innerWidth: 1280, innerHeight: 720 });
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const home = new Element(), mounted = mountMusicPlayer(home, { collapsed: true });
  await settle(); await settle();
  const { dock, key } = mounted;
  const list = dock.querySelector('.music-list'), title = dock.querySelector('.music-title');
  const rows = () => list.children.filter(row => !['music-add', 'music-account'].includes(row.className));
  const adding = list.children.find(row => row.className === 'music-add'), form = adding.children[2];
  const paste = address => { form.children[0].value = address; form.dispatchEvent(new Event('submit', { cancelable: true })); };
  const press = action => { dock.closest = () => ({ dataset: { do: action } }); click(dock); };
  const tell = (event, info, frame = frames.at(-1)) => window.dispatchEvent(Object.assign(new Event('message'), {
    source: frame.contentWindow, origin: 'https://www.youtube.com', data: JSON.stringify({ event, info })
  }));
  const sent = (func, frame = frames.at(-1)) => frame.commands.filter(command => command.func === func);
  return { ...mounted, key, dock, list, title, rows, adding, form, paste, press, tell, sent, frames, audios, storage, records, note: dock.querySelector('.music-status') };
}

test('연결한 곡이 없으면 기본 곡만 있고, 주소를 붙이면 뒤에 더해져 보이는 액자에서 튼다', async t => {
  const { key, dock, title, rows, paste, frames, tell, storage, note, form } = await player(t);
  assert.deepEqual(rows().map(row => row.children[0].textContent), tracks.map(track => track.title));
  click(key);
  paste('<script>alert(1)</script>');
  assert.equal(note.textContent, '유튜브 영상이나 재생목록 주소를 넣어 주세요');
  assert.equal(rows().length, tracks.length);
  paste('https://youtu.be/' + ID);
  assert.equal(rows().length, tracks.length + 1);
  assert.equal(title.textContent, 'YouTube 영상');
  assert.equal(dock.dataset.video, '');
  assert.equal(form.hidden, true);
  assert.ok(frames.at(-1).src.startsWith('https://www.youtube.com/embed/' + ID + '?'));
  assert.equal(new URL(frames.at(-1).src).searchParams.get('autoplay'), '1');
  tell('onReady');
  tell('infoDelivery', { playerState: 1, videoData: { title: '<b>긴 곡</b>' } });
  assert.equal(dock.dataset.playing, 'true');
  assert.equal(title.textContent, '<b>긴 곡</b>');
  assert.equal(rows().at(-1).children[0].textContent, '<b>긴 곡</b>');
  assert.equal(JSON.parse(storage.values.get(youtubeStore)).items[0].title, '<b>긴 곡</b>');
  // 같은 주소를 다시 붙이면 줄이 늘지 않는다.
  paste('https://www.youtube.com/watch?v=' + ID);
  assert.equal(rows().length, tracks.length + 1);
});

test('접으면 영상이 멈추고, 펴도 저절로 틀지 않는다', async t => {
  const { key, dock, paste, tell, sent, fold, video } = await player(t);
  click(key);
  paste('youtu.be/' + ID);
  tell('onReady');
  tell('onStateChange', 1);
  assert.ok(video());
  fold();
  assert.equal(dock.hidden, true);
  assert.equal(sent('pauseVideo').length, 1);
  assert.equal(dock.dataset.playing, 'false');
  assert.ok(!video());
  // 접힌 동안 액자가 재생했다고 알리면 다시 멈춘다.
  tell('onStateChange', 3);
  tell('onStateChange', 1);
  assert.equal(sent('pauseVideo').length, 2);
  const played = sent('playVideo').length;
  click(key);
  assert.equal(sent('playVideo').length, played);
});

test('접힌 동안 이어 듣기는 영상 곡을 건너뛰고, 영상이 끝나면 다음 곡을 튼다', async t => {
  const { key, title, paste, tell, fold, frames, press } = await player(t);
  click(key);
  paste('youtu.be/' + ID);
  tell('onReady');
  tell('onStateChange', 1);
  tell('onStateChange', 0);
  assert.equal(title.textContent, tracks[0].title);
  // 마지막 기본 곡에서 접고 끝까지 들으면 영상 곡을 건너 첫 곡으로 간다.
  for (let i = 1; i < tracks.length; i++) press('next');
  fold();
  const builtin = frames.at(-1);
  tell('onReady', undefined, builtin);
  tell('onStateChange', 1, builtin);
  tell('onStateChange', 0, builtin);
  assert.equal(title.textContent, tracks[0].title);
});

test('저장한 곡을 되살려 고르고 지운다. 파일 곡은 접어도 이어진다', async t => {
  const records = new Map([['a', { id: 'a', name: '내 곡', blob: new Blob(['x'], { type: 'audio/mpeg' }), added: 1 }]]);
  const { key, dock, title, rows, audios, fold, storage, press, snapshot } = await player(t, { records, saved: {
    'lq-music-track': 'file:a', [youtubeStore]: JSON.stringify({ v: 1, items: [{ kind: 'video', id: ID, title: '저장한 영상' }] }) } });
  assert.deepEqual(rows().map(row => row.children[0].textContent), [...tracks.map(track => track.title), '저장한 영상', '내 곡']);
  assert.equal(title.textContent, '내 곡');
  click(key);
  press('play');
  const [audio] = audios;
  assert.ok(audio.src.startsWith('blob:'));
  audio.dispatchEvent(new Event('playing'));
  assert.equal(dock.dataset.playing, 'true');
  fold();
  assert.equal(audio.paused, false);
  assert.equal(snapshot().videoId, 'file:a');
  // 지우면 저장소에서도 빠지고 다른 곡으로 옮긴다.
  click(rows().at(-1).children.at(-1));
  await settle(); await settle();
  assert.equal(records.size, 0);
  assert.equal(audio.paused, true);
  assert.equal(title.textContent, '저장한 영상');
  click(rows().at(-1).children.at(-1));
  assert.deepEqual(JSON.parse(storage.values.get(youtubeStore)).items, []);
  assert.equal(rows().length, tracks.length);
  assert.ok(!('video' in dock.dataset));
});

test('파일을 고르면 저장하고, 소리 파일이 아니면 알린다', async t => {
  const { key, dock, title, rows, note, records } = await player(t);
  click(key);
  const picker = dock.querySelector('.music-file'), song = Object.assign(new Blob(['x'], { type: 'audio/mpeg' }), { name: '산책.mp3' });
  picker.files = [song, Object.assign(new Blob(['x'], { type: 'text/plain' }), { name: 'memo.txt' })];
  picker.dispatchEvent(new Event('change'));
  await settle(); await settle(); await settle();
  assert.equal(rows().length, tracks.length + 1);
  assert.equal(title.textContent, '산책');
  assert.equal(records.size, 1);
  assert.equal(note.textContent, '이 파일은 재생할 수 없습니다');
});

test('전차 말풍선은 유튜브 영상 칸과 겹치지 않는 자리에 앉는다', async () => {
  const { seatBubble } = await import('./battle/argos/talk-bubble.js');
  const none = { left: 0, right: 0, top: 0, bottom: 0 }, panel = { left: 277, right: 523, top: 136, bottom: 340, video: true };
  const seat = seatBubble({}, 400, 250, 300, 100, 844, 390, { ticker: none, log: none, feeds: none, panel });
  assert.ok(seat.top + 100 <= panel.top || seat.left + 300 <= panel.left || seat.left >= panel.right, JSON.stringify(seat));
});

test('언어를 바꾸면 플레이어의 단추 이름, 안내, 곡 줄이 함께 바뀐다', async t => {
  const { speak, turnBoth } = await import('./shared/copy/index.js');
  const { key, dock, adding, rows, paste, note } = await player(t);
  document.body.dataset.battle = 'seoul';
  give(t, { dispatchEvent: event => window.dispatchEvent(event) });
  const play = dock.querySelector('[data-do=play]'), mode = dock.querySelector('[data-do=mode]');
  const all = node => [node, ...node.children.flatMap(all)];
  document.querySelectorAll = selector => {
    const name = { '[data-say]': 'say', '[data-say-label]': 'sayLabel' }[selector];
    return name ? [key, dock, note, play, mode, title, ...all(dock.querySelector('.music-list'))].filter(node => node.dataset[name] !== undefined) : [];
  };
  const title = dock.querySelector('.music-title');
  click(key);
  paste('youtu.be/' + ID);
  paste('없는 주소');
  const read = () => [...adding.children.slice(0, 2).map(node => node.textContent), adding.children[2].children[1].textContent, adding.children[2].children[0]['aria-label'],
    key['aria-label'], play['aria-label'], mode['aria-label'], note.textContent, rows().at(-1).children[0].textContent, title.textContent, ...rows().at(-1).children.slice(1).map(node => node['aria-label'])];
  const korean = read();
  assert.ok(korean.filter(text => /[가-힣]/.test(text)).length >= 11, JSON.stringify(korean));
  try {
    for (const tongue of ['en', 'ja', 'de']) {
      await speak(tongue);
      const now = read();
      assert.ok(now.every(text => text && !/[가-힣]/.test(text)), tongue + ' ' + JSON.stringify(now));
    }
    // 탐색으로 나가면 한국어로, 다시 들어오면 고른 언어로 적는다.
    const german = read();
    delete document.body.dataset.battle; turnBoth();
    assert.deepEqual(read(), korean);
    await speak('ja');
    assert.deepEqual(read(), korean, '탐색에서는 언어가 바뀌어도 한국어다');
    await speak('de');
    document.body.dataset.battle = 'seoul'; turnBoth();
    assert.deepEqual(read(), german);
  } finally { await speak('ko'); }
  assert.deepEqual(read(), korean);
});

/** 계정 화면에서 이름(className)이 같은 것을 모두 찾는다. */
const within = (node, name) => [...node.className === name ? [node] : [], ...node.children.flatMap(child => within(child, name))];
/** 클라이언트 ID가 있는 플레이어의 계정 화면. `answers` 는 가짜 API 응답, `asked` 는 나간 요청. */
async function accountPlayer(t, { items = [], answers = {} } = {}) {
  account.clientId = 'client'; t.after(() => { account.clientId = ''; });
  const asked = [], session = shelf();
  give(t, { sessionStorage: session, fetch: async (address, options) => {
    const url = new URL(address);
    asked.push({ url, options });
    return { ok: true, status: 200, json: async () => answers[url.pathname.split('/').pop()]?.(url) ?? { items: [] } };
  } });
  const mounted = await player(t, { saved: items.length ? { [youtubeStore]: JSON.stringify({ v: 1, items }) } : {} });
  const view = mounted.list.children.find(row => row.className === 'music-account'), open = mounted.adding.children.at(-1);
  const tap = async name => { click(within(view, name)[0]); for (let i = 0; i < 6; i++) await settle(); };
  const show = async () => { click(open); for (let i = 0; i < 6; i++) await settle(); };
  /** 로그인에서 돌아온 것처럼 토큰을 받는다. */
  const signedIn = async () => {
    const { takeReturn } = await import('../../game-mode/src/ui/youtube-account.mjs');
    session.setItem(tokenKey, JSON.stringify({ token: 'secret', until: Date.now() + 3_600_000 }));
    takeReturn();
  };
  const stored = () => JSON.parse(mounted.storage.values.get(youtubeStore)).items;
  return { ...mounted, view, asked, tap, show, signedIn, stored };
}
const OTHER = 'abcdefghijk';
const lists = (...entries) => () => ({ items: entries.map(([id, title, privacyStatus = 'public']) => ({ id, snippet: { title }, contentDetails: { itemCount: 2 }, status: { privacyStatus } })) });
const videos = (...ids) => () => ({ pageInfo: { totalResults: ids.length }, items: ids.map(id => ({ id, contentDetails: { videoId: id }, status: { privacyStatus: 'public' } })) });

test('새로 연 화면의 연결 끊기는 저장한 목록을 지우고 구글 권한 관리에서 거두라고 알린다', async t => {
  const { key, view, show, tap, asked, rows, stored } = await accountPlayer(t, { items: [{ kind: 'playlist', id: LIST, title: '계정 목록', account: Date.now() }] });
  // 앞 시험이 남긴 연결이 있으면 먼저 끊는다.
  const { disconnect } = await import('../../game-mode/src/ui/youtube-account.mjs');
  await disconnect(); asked.length = 0;
  click(key);
  await show();
  await tap('music-account-off');
  assert.equal(asked.length, 0);
  assert.deepEqual(stored(), []);
  assert.equal(rows().length, tracks.length);
  assert.match(within(view, 'music-account-note')[0].textContent, /권한 관리에서 거두세요/);
  assert.equal(within(view, 'music-account-revoke')[0].href, 'https://myaccount.google.com/permissions');
});

test('유튜브 계정 화면은 전투에서만 고른 언어로 적는다', async t => {
  const { speak, turnBoth } = await import('./shared/copy/index.js');
  const { key, view, show } = await accountPlayer(t, { items: [{ kind: 'playlist', id: LIST, title: '계정 목록', account: Date.now() }] });
  give(t, { dispatchEvent: event => window.dispatchEvent(event) });
  document.querySelectorAll = () => [];
  const read = () => ['music-account-back', 'music-account-off', 'music-account-on'].map(name => within(view, name)[0].textContent);
  click(key);
  await show();
  try {
    await speak('en');
    assert.ok(read().every(text => /[가-힣]/.test(text)), JSON.stringify(read()));
    document.body.dataset.battle = 'seoul'; turnBoth();
    assert.ok(read().every(text => !/[가-힣]/.test(text)), JSON.stringify(read()));
    delete document.body.dataset.battle; turnBoth();
    assert.ok(read().every(text => /[가-힣]/.test(text)));
  } finally { await speak('ko'); }
});

test('휴대폰 영상 칸의 목록 단추 글자는 고른 언어를 따른다', async t => {
  const { speak, turnBoth } = await import('./shared/copy/index.js');
  const { title } = await player(t), css = read('./battle/battle.css');
  give(t, { dispatchEvent: event => window.dispatchEvent(event) });
  document.querySelectorAll = () => [];
  assert.match(css, /\.music-title::after \{ content: attr\(data-list\)/);
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /content: ?['"][^'"]*[가-힣]/);
  assert.equal(title.dataset.list, '목록');
  document.body.dataset.battle = 'seoul'; turnBoth();
  try {
    for (const tongue of ['en', 'ja', 'de']) { await speak(tongue); assert.ok(title.dataset.list && !/[가-힣]/.test(title.dataset.list), tongue); }
  } finally { await speak('ko'); }
});

test('계정 화면을 다시 읽으면 비공개 목록과 좋아요 목록의 영상 번호와 날짜를 함께 새로 적는다', async t => {
  const old = Date.now() - 86_400_000;
  const { key, show, signedIn, stored } = await accountPlayer(t, {
    items: [{ kind: 'playlist', id: 'LL', title: '좋아요', account: old, videos: [ID] }, { kind: 'playlist', id: LIST, title: '비공개', account: old, videos: [ID] }],
    answers: { playlists: lists([LIST, '비공개', 'private']), videos: videos(OTHER), playlistItems: videos(OTHER, ID) }
  });
  await signedIn();
  click(key);
  await show();
  assert.deepEqual(stored().map(item => [item.id, item.videos, item.account > old]), [['LL', [OTHER], true], [LIST, [OTHER, ID], true]]);
});

test('주소로 직접 더한 재생목록은 계정에서 다시 골라도 연결을 끊거나 30일이 지난 뒤 남는다', async t => {
  const { key, show, tap, signedIn, paste, rows, stored } = await accountPlayer(t, { answers: { playlists: lists([LIST, '계정 이름', 'private']), playlistItems: videos(ID) } });
  await signedIn();
  click(key);
  paste('https://www.youtube.com/playlist?list=' + LIST);
  await show();
  await tap('music-account-list');
  assert.deepEqual(stored()[0].videos, [ID]);
  assert.equal(rows().length, tracks.length + 1);
  // 30일이 지나면 계정에서 읽은 것만 빠진다.
  const kept = stored();
  t.mock.method(Date, 'now', () => kept[0].account + 31 * 86_400_000);
  assert.deepEqual(youtubeItems(), [{ kind: 'playlist', id: LIST, direct: true }]);
  Date.now.mock.restore();
  await show();
  await tap('music-account-off');
  assert.deepEqual(stored(), [{ kind: 'playlist', id: LIST, direct: true }]);
  assert.equal(rows().length, tracks.length + 1);
  assert.equal(rows().at(-1).children[0].textContent, 'YouTube 재생목록');
});

test('계정에서 먼저 고른 재생목록을 주소로도 더하면 직접 더한 곡이 된다', t => {
  give(t, { localStorage: shelf() });
  saveYouTube({ kind: 'playlist', id: LIST, title: '계정', account: Date.now() - 31 * 86_400_000 });
  assert.deepEqual(youtubeItems(), []);
  saveYouTube({ kind: 'playlist', id: LIST, title: '계정', account: Date.now() });
  saveYouTube({ kind: 'playlist', id: LIST }, true);
  assert.deepEqual(youtubeItems().map(item => item.direct), [true]);
});

const record = () => new Map([['a', { id: 'a', name: '내 곡', blob: new Blob(['x'], { type: 'audio/mpeg' }), added: 1 }]]);

test('재생 위치를 끄는 동안 파일 곡이 끝나면 놓은 자리에서 잇고, 끝에 놓으면 다음 곡으로 간다', async t => {
  const { key, dock, press, audios, title } = await player(t, { records: record(), saved: { 'lq-music-track': 'file:a' } });
  click(key);
  press('play');
  const [audio] = audios, range = dock.querySelector('.music-timeline input');
  audio.duration = 60;
  audio.dispatchEvent(new Event('durationchange'));
  audio.dispatchEvent(new Event('playing'));
  const drag = to => {
    range.dispatchEvent(new Event('pointerdown'));
    audio.ended = audio.paused = true; // 요소는 곡 끝에서 스스로 멈춘다.
    audio.dispatchEvent(new Event('ended'));
    range.value = to;
    range.dispatchEvent(new Event('pointerup'));
  };
  drag(30);
  assert.equal(audio.currentTime, 30);
  assert.equal(audio.paused, false);
  assert.equal(title.textContent, '내 곡');
  drag(60);
  assert.equal(title.textContent, tracks[0].title);
});

test('15초 동안 답하지 않은 영상은 걷어 내고, 재생을 다시 누르면 새 액자로 연다', async t => {
  const { key, dock, paste, press, frames, note, tell } = await player(t);
  click(key);
  paste('https://youtu.be/' + ID);
  const count = frames.length;
  t.mock.timers.tick(15001);
  assert.equal(note.textContent, 'YouTube 재생기를 열지 못했습니다');
  assert.ok(frames.at(-1).removed);
  press('play');
  assert.equal(frames.length, count + 1);
  tell('onReady');
  tell('onStateChange', 1);
  assert.equal(dock.dataset.playing, 'true');
});

test('기본 곡을 밖에서 멈추면 단추도 멈춤이 되고 한 번 눌러 다시 튼다', async t => {
  const { key, dock, press, tell, sent } = await player(t);
  click(key);
  press('play');
  tell('onReady');
  tell('onStateChange', 1);
  tell('onStateChange', 2);
  assert.equal(dock.dataset.playing, 'false');
  assert.equal(dock.querySelector('[data-do=play]')['aria-label'], '재생');
  // 밖에서 다시 틀면 멈추지 않고 재생 중으로 돌아온다.
  tell('onStateChange', 1);
  assert.equal(dock.dataset.playing, 'true');
  assert.equal(sent('pauseVideo').length, 0);
  tell('onStateChange', 2);
  const played = sent('playVideo').length;
  press('play');
  assert.equal(sent('playVideo').length, played + 1);
  assert.equal(sent('pauseVideo').length, 0);
});

test('위치를 옮길 때와 멈췄다 바로 틀 때 온 멈춤 알림은 재생을 끊지 않고, 곡 끝의 멈춤 뒤에도 다음 곡으로 잇는다', async t => {
  const { key, dock, press, tell, title } = await player(t);
  click(key);
  press('play');
  tell('onReady');
  tell('infoDelivery', { playerState: 1, duration: 100, currentTime: 5 });
  press('play'); press('play'); // 멈춤, 재생. 멈춤 알림이 늦게 온다.
  tell('onStateChange', 2);
  assert.equal(dock.querySelector('[data-do=play]')['aria-label'], '일시정지');
  tell('onStateChange', 1);
  const range = dock.querySelector('.music-timeline input');
  range.value = 50;
  range.dispatchEvent(new Event('input'));
  tell('onStateChange', 2);
  assert.equal(dock.querySelector('[data-do=play]')['aria-label'], '일시정지');
  tell('infoDelivery', { currentTime: 50 });
  tell('onStateChange', 1);
  tell('onStateChange', 2);
  tell('onStateChange', 0);
  assert.equal(title.textContent, tracks[1 % tracks.length].title);
  assert.equal(dock.querySelector('[data-do=play]')['aria-label'], '일시정지');
});

test('파일 저장소가 답하지 않으면 3초 뒤 실패로 넘기고, 고른 곡은 모두 바로 목록에 붙는다', async t => {
  const { key, dock, title, rows, note } = await player(t, { indexedDB: { open: () => ({}) } });
  t.mock.timers.tick(3000);
  click(key);
  const picker = dock.querySelector('.music-file');
  picker.files = ['하나.mp3', '둘.mp3'].map(name => Object.assign(new Blob(['x'], { type: 'audio/mpeg' }), { name }));
  picker.dispatchEvent(new Event('change'));
  assert.equal(rows().length, tracks.length + 2);
  assert.equal(title.textContent, '하나');
  for (let i = 0; i < 2; i++) { await settle(); t.mock.timers.tick(3000); }
  await settle();
  assert.equal(note.textContent, '저장하지 못했습니다');
});

test('파일 저장소는 답이 없을 때만 끊고, 늦게 열린 연결은 닫고, 큰 파일은 3초 넘게 적어도 기다린다', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let opening, transaction, count, closed = 0;
  const db = { objectStoreNames: { contains: () => true }, close: () => closed++, transaction: () => transaction = { objectStore: () => ({ count: () => count = {}, getAll: () => ({}), put: () => ({}) }) } };
  give(t, { indexedDB: { open: () => opening = {} } });
  const answer = request => { request.result = db; request.onsuccess(); };
  // 열리지 않는다.
  let asked = storedFiles();
  t.mock.timers.tick(3000);
  assert.deepEqual(await asked, []);
  answer(opening);
  assert.equal(closed, 1);
  // 열렸지만 답이 없다.
  asked = storedFiles(); answer(opening); await settle();
  t.mock.timers.tick(3000);
  assert.deepEqual(await asked, []);
  // 답은 하고 오래 적는다.
  asked = storeFile({ id: 'big' }); answer(opening); await settle();
  count.onsuccess();
  t.mock.timers.tick(20000);
  transaction.oncomplete();
  assert.equal(await asked, true);
  assert.equal(closed, 3);
});
