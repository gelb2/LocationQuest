// 정본: [음악 플레이어](../../game-mode/README.md#음악-플레이어)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { parseYouTube, removeYouTube, saveYouTube, youtubeItems, youtubeStore, youtubeTrack } from '../../game-mode/src/ui/youtube-link.mjs';
import { audioFile, fileRecord, fileTrack, storedFiles } from '../../game-mode/src/ui/user-files.mjs';
import { videoSource } from '../../game-mode/src/ui/video-frame.js';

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
  for (const file of ['music-player.js', 'local-file.js', 'video-frame.js']) assert.ok(!/gameAudioContext|DynamicsCompressor/.test(read('../../game-mode/src/ui/' + file)), file);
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
async function player(t, { saved = {}, records = new Map() } = {}) {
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
    localStorage: storage, indexedDB: database(records), matchMedia: () => ({ matches: false }), innerWidth: 1280, innerHeight: 720 });
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const home = new Element(), mounted = mountMusicPlayer(home, { collapsed: true });
  await settle(); await settle();
  const { dock, key } = mounted;
  const list = dock.querySelector('.music-list'), title = dock.querySelector('.music-title');
  const rows = () => list.children.filter(row => row.className !== 'music-add');
  const adding = list.children.find(row => row.className === 'music-add'), form = adding.children[2];
  const paste = address => { form.children[0].value = address; form.dispatchEvent(new Event('submit', { cancelable: true })); };
  const press = action => { dock.closest = () => ({ dataset: { do: action } }); click(dock); };
  const tell = (event, info, frame = frames.at(-1)) => window.dispatchEvent(Object.assign(new Event('message'), {
    source: frame.contentWindow, origin: 'https://www.youtube.com', data: JSON.stringify({ event, info })
  }));
  const sent = (func, frame = frames.at(-1)) => frame.commands.filter(command => command.func === func);
  return { ...mounted, key, dock, title, rows, adding, form, paste, press, tell, sent, frames, audios, storage, records, note: dock.querySelector('.music-status') };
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
