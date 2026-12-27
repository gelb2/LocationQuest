// 정본: [음악 플레이어](../../design/BATTLE-CANON.md#음악-플레이어)
// 음악 플레이어(game-mode/src/ui/music-player.js)를 가짜 문서 위에 붙이고, 누름·유튜브 액자의 말·소리 장치의 말·시간마다 화면에 적은 것과 시킨 것을 적는다.
// 손으로 짠 판 뒤에 씨앗을 고정한 무작위 판을 이어 돌린다. 다시 적기: node verification/music-player/record.mjs
import { writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { El, take, told, wrote } from '../fake-page.mjs';

const tracks = [{ title: '첫 곡', videoId: 'aaaaaaaaaaa', seconds: 200 }, { title: '파일 곡', file: 'Song', seconds: 90, gain: 1.2 }, { title: '셋째 곡', videoId: 'ccccccccccc' }];
// 소리 장치, 보이는 영상 칸, 기기 저장소와 계정 화면은 부른 일만 적고, 되부름은 무대가 한다.
const engine = name => `export const ${name} = (a, b) => musicStage.engine('${name}', a, b);`;
const instead = {
  '/music-player.css': '', '/shared/icons.js': "export const ownIcon = () => '';", '/music-tracks.json': `export default ${JSON.stringify(tracks)};`,
  '/song-file.js': engine('songFile'), '/local-file.js': engine('localFile'), '/video-frame.js': engine('videoFrame'), '/youtube-panel.js': engine('youtubePanel'),
  '/youtube-account.mjs': 'export const takeReturn = () => musicStage.back;',
  '/user-files.mjs': "export const fileTrack = ({ id, name }) => ({ own: 'file', key: 'file:' + id, id, title: name }), audioFile = file => file.type === 'audio', fileRecord = file => ({ id: file.name, name: file.name }), storedFiles = () => musicStage.stored, storeFile = record => musicStage.store(record), removeFile = id => musicStage.said('파일 지움', id);",
  '/audio/mix.js': 'export const { mix, mixChanges, soundLevel } = musicStage.sound;',
};
registerHooks({ load(url, context, next) { const end = Object.keys(instead).find(each => url.endsWith(each)); return end ? { format: 'module', source: instead[end], shortCircuit: true } : next(url, context); } });
const mix = { music: .5, musicMute: false }, mixChanges = new EventTarget();
const stage = globalThis.musicStage = { said: wrote, sound: { mix, mixChanges, soundLevel: () => mix.musicMute ? 0 : mix.music } };

const HOST = 'https://www.youtube.com', ID = 'dQw4w9WgXcQ', LIST = 'PL' + 'x'.repeat(20);
const shown = /글 "|playing =|hidden =|시킴|액자에|나중|알림|저장|초점/;

/** 한 판. `act` 가 부른 `step` 마다 줄 하나가 남는다. */
async function play(name, { saved = {}, bounded = true, collapsed = false, recovery, recoverErrors = true, fine = true, coarse = false, device = 'pc', battle = false, hidden = false, records = [], back, noPanel = false }, act, each) {
  let clock = 1_000_000, timerId = 0, timers = new Map(), watchers = [];
  const heard = [], store = new Map(Object.entries(saved)), kept = {}, realDate = Date.now, realNow = performance.now, realRandom = Math.random;
  const body = new El('body'), home = new El('div'), size = { width: 1280, height: 720 }, boxes = new Map();
  const listen = on => (type, run, options = {}) => { const entry = { on, type, run, options }; heard.push(entry); options.signal?.addEventListener('abort', () => heard.splice(heard.indexOf(entry), 1)); };
  const fire = (on, type, event = {}) => { for (const entry of heard.filter(entry => entry.on === on && entry.type === type)) if (heard.includes(entry)) entry.run({ type, ...event }); };
  const frames = [], fake = {
    document: { body, hidden, activeElement: null, documentElement: { dataset: {}, lang: 'ko' }, addEventListener: listen('문서'), createElement(tag) {
      const el = new El(tag);
      if (tag === 'iframe') { el.self.contentWindow = { postMessage: data => { const { event, func, args } = JSON.parse(data); wrote('액자에', frames.indexOf(el), event, func ?? '', args ?? ''); } }; frames.push(el); }
      if (tag === 'aside') el.self.getBoundingClientRect = () => ({ x: 900, y: 80, left: 900, top: 80, right: 1204, bottom: 323, width: 304, height: 243 });
      if (tag === 'div') el.self.getBoundingClientRect = () => ({ x: 20, y: 60, left: 20, top: 60, right: 20 + (stage.space ?? 800), bottom: 560, width: stage.space ?? 800, height: 500 });
      if (tag === 'li') Object.assign(el.self, { offsetTop: 40, offsetHeight: 24 });
      return el;
    } },
    window: { dispatchEvent(event) { wrote('알림', event.type, event.detail ?? ''); fire('창', event.type, { detail: event.detail }); return true; } }, addEventListener: listen('창'),
    localStorage: { getItem: key => store.get(key) ?? null, setItem(key, value) { if (stage.full) throw new Error('꽉 참'); wrote('저장', key, value); store.set(key, String(value)); }, removeItem(key) { wrote('저장 지움', key); store.delete(key); } },
    location: { origin: 'https://example.invalid', search: '' }, navigator: { onLine: true }, innerWidth: size.width, innerHeight: size.height,
    matchMedia: query => ({ matches: /coarse/.test(query) ? coarse : /fine/.test(query) ? fine : false, addEventListener() {} }),
    MutationObserver: class { constructor(run) { watchers.push(run); } observe() {} },
    setTimeout: (run, ms) => { timers.set(++timerId, { run, at: clock + ms }); wrote('나중에', ms); return timerId; }, clearTimeout: id => { if (timers.delete(id)) wrote('나중에 할 일 지움'); },
    setInterval: (run, ms) => { timers.set(++timerId, { run, at: clock + ms, every: ms }); wrote('되풀이', ms); return timerId; }, clearInterval: id => { if (timers.delete(id)) wrote('되풀이 지움'); },
  };
  for (const key in fake) { kept[key] = Object.getOwnPropertyDescriptor(globalThis, key); Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: fake[key] }); }
  Date.now = () => clock; performance.now = () => clock; Math.random = () => .5;
  body.dataset.device = device; if (battle) body.setAttribute('data-battle', '');
  Object.assign(mix, { music: .5, musicMute: false });
  const engines = {}, stored = [];
  Object.assign(stage, { back, full: false, space: 800, stored: new Promise(done => { stage.give = () => done(records); }), store: async record => { wrote('파일 저장', record.id); return !stage.full; } });
  stage.engine = (kind, a, b) => {
    const calls = b ?? a, box = b ? a : undefined;
    engines[kind] = calls;
    const act = (what, back) => (...args) => { wrote('시킴', kind, what, ...args.map(v => v?.title ?? v)); return back?.(); };
    if (kind === 'youtubePanel') return noPanel ? undefined : { dismiss: act('접음'), show: act('폄') };
    return Object.defineProperty({ play: act('튼다'), unlock: act('깨운다'), halt: act('멈춘다', () => stage.haltAt), drop: act('걷는다'), seek: act('옮긴다'), replay: act('다시 튼다'), prepare: act('마련한다'), level: kind === 'videoFrame' ? act('크기') : 0 },
      'level', kind === 'videoFrame' ? { value: act('크기') } : { set: value => wrote('시킴', kind, '크기', value) });
  };
  const { mountMusicPlayer } = await import('../../game-mode/src/ui/music-player.js');
  take(/$^/);
  const player = mountMusicPlayer(home, { bounded, collapsed, recovery, recoverErrors }), { dock, key } = player;
  const at = sought => dock.querySelector(sought), list = at('.music-list'), range = at('.music-timeline input');
  const settle = async () => { for (let i = 0; i < 12; i++) await null; };
  await settle();
  const state = () => `${dock.dataset.playing} ${told(at('.music-title').text)} ${range.value} ${told(player.snapshot() ?? '-')} ${dock.hidden ? '접힘' : '폄'}${list.hidden ? '' : ' 목록'}${player.video() ? ' 영상' : ''} ${engines.songFile.held() ? ' 파일 차지' : ''}${engines.songFile.again() ? ' 한 곡' : ''}${engines.localFile.busy() ? ' 곡 차지' : ''} 듣기 ${heard.length} 시계 ${timers.size}`;
  /** 누른 자리에서 상자까지 올라가며 듣는다. */
  const press = (el, type = 'click', more = {}) => {
    if (!el) return wrote('없는 단추', type);
    let stopped = false;
    for (let node = el.self; node; node = node.parent?.self ?? node.parent) {
      const event = new Event(type, { cancelable: true });
      event.stopPropagation = () => { stopped = true; };
      for (const [key, value] of Object.entries({ target: el, button: 0, pointerId: 1, ...more })) Object.defineProperty(event, key, { value });
      node.dispatchEvent(event);
      if (event.defaultPrevented) wrote('기본 동작 막음');
      if (stopped) { wrote('여기서 그침', node.path()); break; }
    }
  };
  const t = {
    player, dock, key, at, list, range, engines, home, body, frames, press, fire, store, mix: change => { Object.assign(mix, change); mixChanges.dispatchEvent(new Event('change')); },
    do: what => press(at(`[data-do=${what}]`)), rows: () => list.childNodes.filter(row => !row.classes.has('music-add')), row: i => { const rows = t.rows(); return rows[(i % rows.length + rows.length) % rows.length]; },
    tell: (event, info, more = {}) => fire('창', 'message', { origin: HOST, source: frames.at(-1)?.contentWindow, data: JSON.stringify({ event, info }), ...more }),
    ready() { frames.at(-1)?.dispatchEvent(new Event('load')); t.tell('onReady'); }, state: (playerState, more) => t.tell('infoDelivery', { playerState, ...more }), time: (currentTime, more) => t.tell('infoDelivery', { currentTime, ...more }),
    paste(address) { at('.music-address').childNodes[0].value = address; press(at('.music-address'), 'submit'); }, files(...files) { const picker = at('.music-file'); picker.files = files; press(picker, 'change'); },
    hide(on) { fake.document.hidden = on; fire('문서', 'visibilitychange'); }, battle(on) { if (on) body.setAttribute('data-battle', ''); else body.removeAttribute('data-battle'); for (const run of watchers) run(); },
    low(height) { globalThis.innerHeight = height; }, room(width) { stage.space = width; }, resize() { fire('창', 'resize'); }, give() { stage.give(); }, full(on) { stage.full = on; }, halted(at) { stage.haltAt = at; },
    wait(ms) { const until = clock + ms; for (;;) { const [id, next] = [...timers].filter(([, each]) => each.at <= until).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0] ?? []; if (!next) break; clock = next.at; if (next.every) next.at += next.every; else timers.delete(id); next.run(); } clock = until; },
    async step(label, run) { try { await run?.(); } catch (error) { wrote('오류', error.message); } await settle(); each(`${name} · ${label}`, state(), take(shown, 5).line); },
  };
  try { await t.step('붙임'); await act(t); }
  finally {
    Date.now = realDate; performance.now = realNow; Math.random = realRandom; stage.haltAt = undefined;
    for (const key in fake) if (kept[key]) Object.defineProperty(globalThis, key, kept[key]); else delete globalThis[key];
  }
}

const video = { kind: 'video', id: ID, title: '내 영상' }, playlist = { kind: 'playlist', id: LIST, title: '내 목록' }, youtube = items => ({ 'lq-music-youtube': JSON.stringify({ v: 1, items }) });
/** 손으로 짠 판. */
async function told_(each) {
  const game = (name, given, act) => play(name, given, act, each);
  await game('기본 곡', {}, async t => {
    await t.step('저장소', () => t.give()); await t.step('재생', () => t.do('play')); await t.step('액자', () => t.ready()); await t.step('시작', () => t.state(1, { duration: 210 })); await t.step('시각', () => t.time(12.4)); await t.step('기다림', () => t.state(3)); await t.step('다시', () => t.state(1));
    await t.step('멈춤', () => t.do('play')); await t.step('멈췄다고', () => t.state(2)); await t.step('이어', () => t.do('play')); await t.step('밖에서 멈춤', () => { t.state(1); t.state(2); }); await t.step('밖에서 틂', () => t.state(1)); await t.step('밖에서 멈추고 끝', () => { t.state(2); t.state(0); });
    await t.step('파일 곡', () => t.engines.songFile.playing()); await t.step('파일 시각', () => t.engines.songFile.time(30)); await t.step('파일 기다림', () => t.engines.songFile.waiting()); await t.step('15초', () => t.wait(15000)); await t.step('다시', () => t.do('play')); await t.step('파일 막힘', () => t.engines.songFile.blocked()); await t.step('파일 끊김', () => { t.do('play'); t.halted(31); t.engines.songFile.interrupted(); t.halted(undefined); }); await t.step('처음부터', () => { t.do('play'); t.engines.songFile.playing(); t.do('restart'); }); await t.step('파일 끝', () => t.engines.songFile.ended()); await t.step('셋째', () => { t.ready(); t.state(1); });
    await t.step('한 곡 반복', () => t.do('mode')); await t.step('끝', () => t.state(0)); await t.step('끝 되풀이', () => t.state(0)); await t.step('한 번', () => { t.do('mode'); t.state(1); }); await t.step('목록 끝', () => t.state(0)); await t.step('1.4초', () => t.wait(1400)); await t.step('다음', () => t.do('next')); await t.step('건너뜀', () => t.do('skip'));
  });
  await game('오류', {}, async t => {
    await t.step('답 없음', () => { t.do('play'); t.wait(15000); }); await t.step('다시', () => { t.do('play'); t.ready(); t.state(1); t.time(1); t.time(40); }); await t.step('오류 5', () => t.tell('onError', 5)); await t.step('0초', () => t.time(0)); await t.step('옮김', () => t.time(40.2)); await t.step('재생', () => t.state(1)); await t.step('다시 오류', () => t.tell('onError', 5));
    await t.step('지도 누름', () => { t.do('play'); t.ready(); t.fire('창', 'pointerup', { isTrusted: true, target: t.body }); }); await t.step('막힘', () => t.tell('onAutoplayBlocked')); await t.step('못 믿을 누름', () => t.fire('창', 'pointerup', { isTrusted: false, target: t.body })); await t.step('플레이어 누름', () => t.fire('창', 'pointerup', { isTrusted: true, target: t.dock })); await t.step('진짜 누름', () => t.fire('창', 'keydown', { isTrusted: true, target: t.body })); await t.step('이어짐', () => { t.state(1); for (let i = 0; i < 9; i++) { t.wait(1000); t.time(41 + i); } }); await t.step('셋째 오류', () => t.tell('onError', '5')); await t.step('오류 150', () => t.tell('onError', 150)); await t.step('6초', () => t.wait(6000)); await t.step('숨김', () => t.hide(true));
    await t.step('다른 곳의 말', () => { t.hide(false); t.do('play'); t.fire('창', 'message', { origin: 'https://evil.invalid', data: '{}' }); t.tell('onReady', null, { source: {} }); t.fire('창', 'message', { origin: HOST, source: t.frames.at(-1).contentWindow, data: '{' }); t.tell('onStateChange', 1); }); await t.step('생방송', () => { t.ready(); t.tell('infoDelivery', { playerState: 1, currentTime: 9, videoData: { isLive: true } }); t.do('restart'); }); await t.step('생방송 오류', () => t.tell('onError', 5));
  });
  // 오류 뒤에 곡이 5초 넘게 이어져야 다음 오류도 복구한다. 끼어든 일이 있으면 처음부터 다시 센다.
  const between = { 이어짐: () => {}, '짧은 진행': 3, '기다림이 끼어듦': t => { t.state(3); t.state(1); }, '끄는 중': t => { t.press(t.range, 'pointerdown'); t.wait(500); t.time(t.last += .5); t.press(t.range, 'pointerup'); }, '창을 숨김': t => { globalThis.document.hidden = true; t.time(t.last); globalThis.document.hidden = false; }, 옮김: t => { t.range.value = t.last; t.press(t.range, 'input'); }, '뒤로 간 시각': t => t.time(1), 막힘: t => { t.tell('onAutoplayBlocked'); t.do('play'); t.state(1); }, 멈춤: t => { t.do('play'); t.do('play'); t.state(1); }, '멈춘 채 시각': t => { t.state(2); t.time(t.last += .4); t.state(1); }, '다음 곡': t => { t.do('next'); t.do('next'); t.do('next'); t.ready(); t.state(1); t.last = 0; } };
  for (const [name, cut] of Object.entries(between)) await game(`복구 뒤 ${name}`, {}, async t => {
    const go = count => { for (let i = 0; i < count; i++) { t.wait(1000); t.time(t.last += 1); } };
    await t.step('복구', () => { t.do('play'); t.ready(); t.state(1, { duration: 200 }); t.time(1); t.time(40); t.tell('onError', 5); t.time(0); t.time(40); t.state(1); t.last = 40; });
    await t.step('진행', () => { go(3); if (typeof cut === 'function') { cut(t); go(3); } }); await t.step('오류', () => t.tell('onError', 5)); await t.step('더 진행', () => { t.do('play'); t.state(1); go(9); }); await t.step('다시 오류', () => t.tell('onError', 5));
  });
  await game('옮기기', { saved: { 'lq-music-mode': 'one', 'lq-music-track': 'ccccccccccc' } }, async t => {
    await t.step('재생', () => { t.do('play'); t.ready(); t.state(1, { duration: 100 }); t.time(10); }); await t.step('끌기', () => { t.press(t.range, 'pointerdown'); t.range.value = 60; t.press(t.range, 'input'); t.time(11); }); await t.step('끄는 중 끝', () => t.state(0)); await t.step('놓음', () => t.press(t.range, 'pointerup')); await t.step('옛 시각', () => t.time(12)); await t.step('옮긴 자리', () => t.time(60.5)); await t.step('뒤로 간 시각', () => t.time(20)); await t.step('키로 옮김', () => { t.range.value = 30; t.press(t.range, 'input'); t.wait(16000); t.time(12); }); await t.step('떠남', () => t.press(t.range, 'blur')); await t.step('멈추고 옮김', () => { t.do('play'); t.range.value = 5; t.press(t.range, 'input'); }); await t.step('한 곡 되풀이', () => { t.do('play'); t.state(1); t.state(0); });
    await t.step('음소거', () => t.mix({ musicMute: true })); await t.step('소리', () => t.mix({ musicMute: false, music: .8 })); await t.step('0', () => t.mix({ music: 0 })); await t.step('게임 음악', () => t.fire('창', 'lq:music', { detail: 'game' })); await t.step('알려 줌', () => t.player.syncPlayback()); await t.step('접음', () => t.player.fold()); await t.step('폄', () => t.press(t.key)); await t.step('접는 단추', () => t.press(t.key)); await t.step('숨김', () => { t.hide(true); t.state(1); });
  });
  for (const [name, given] of [['이어 듣기', { videoId: 'aaaaaaaaaaa', seconds: 33, playing: true, live: false, duration: 200 }], ['복구 중 이어 듣기', { videoId: 'aaaaaaaaaaa', seconds: 33, playing: true, live: false, duration: 200, recovering: true }], ['멈춘 곡', { videoId: 'Song', seconds: 12, playing: false, live: false, duration: 90 }], ['생방송', { videoId: 'ccccccccccc', seconds: 0, playing: true, live: true, duration: 0 }], ['없는 곡', { videoId: 'zzz', seconds: 3, playing: true, live: false, duration: 1 }], ['기기 파일', { videoId: 'file:노래', seconds: 21, playing: true, live: false, duration: 80 }], ['목록', { videoId: 'list:' + LIST, seconds: 9, playing: true, live: false, duration: 60, index: 3 }]]) {
    for (const hidden of [false, true]) await game(`${name}${hidden ? ' 숨은 창' : ''}`, { recovery: given, hidden, records: [{ id: '노래', name: '노래' }], saved: youtube([video, playlist]) }, async t => { await t.step('저장소', () => t.give()); await t.step('준비', () => t.ready()); await t.step('시작', () => t.state(1)); await t.step('시각', () => t.time(33.2)); await t.step('누름', () => { t.hide(false); t.fire('창', 'pointerup', { isTrusted: true, target: t.body }); }); await t.step('옮긴 뒤', () => { t.time(2); t.state(1); t.time(33.4); }); await t.step('6초', () => t.wait(6000)); });
  }
  await game('연결한 곡', { saved: youtube([video, playlist]), records: [{ id: '노래', name: '노래' }] }, async t => {
    await t.step('저장소', () => t.give()); const { videoFrame: v, localFile: f, youtubePanel: p } = t.engines;
    await t.step('목록 폄', () => t.do('list')); await t.step('영상 고름', () => t.press(t.row(3).childNodes[0])); await t.step('영상 재생', () => { v.ready(); v.playing(); }); await t.step('영상 시각', () => { v.time(20, 300, 0); v.title('들은 제목'); v.title('들은 제목'); }); await t.step('영상 기다림', () => v.waiting()); await t.step('영상 끝', () => v.ended()); await t.step('목록 곡', () => { v.playing(); v.time(8, 50, 4); v.title('첫 영상'); v.title('둘째 영상'); }); await t.step('목록 멈춤', () => v.paused()); await t.step('액자에서 틂', () => { globalThis.document.activeElement = { blur: () => wrote('초점 뺌') }; v.playing(); }); await t.step('영상 오류', () => v.failed(150)); await t.step('끊긴 오류', () => { globalThis.navigator.onLine = false; v.failed(undefined); globalThis.navigator.onLine = true; v.failed(undefined); }); await t.step('영상 막힘', () => v.blocked());
    await t.step('낮은 화면에서 목록', () => { t.do('play'); v.playing(); t.low(300); t.do('list'); }); await t.step('가린 채 재생', () => t.do('play')); await t.step('목록 접음', () => t.do('list')); await t.step('높은 화면', () => { t.low(720); t.do('play'); v.playing(); }); await t.step('접음', () => t.press(t.key)); await t.step('접힌 채 틂', () => { v.playing(); t.do('play'); }); await t.step('폄', () => t.press(t.key));
    await t.step('파일', () => { t.do('next'); t.do('play'); f.playing(); f.duration(77); f.time(5); }); await t.step('파일 옮김', () => { t.range.value = 40; t.press(t.range, 'input'); }); await t.step('파일 멈춤', () => { t.halted(41); t.do('play'); t.halted(); }); await t.step('파일 실패', () => { t.do('play'); f.waiting(); f.failed(); }); await t.step('파일 막힘', () => { t.do('play'); f.blocked(); }); await t.step('접힌 동안 끝', () => { t.do('play'); f.playing(); t.press(t.key); f.ended(); }); await t.step('접힌 채 셋째 끝', () => { t.do('next'); t.do('next'); t.do('play'); t.ready(); t.state(1); t.state(0); });
    await t.step('파일 한 곡 반복', () => { t.press(t.key); t.press(t.row(5).childNodes[0]); t.do('mode'); f.playing(); f.time(9); f.ended(); }); await t.step('영상 한 곡 반복', () => { t.press(t.row(3).childNodes[0]); v.playing(); v.ended(); }); await t.step('파일 끊김', () => { t.press(t.row(5).childNodes[0]); f.interrupted(); });
    await t.step('듣는 곡 지움', () => { t.press(t.row(4).childNodes[0]); t.press(t.row(4).childNodes[2]); }); await t.step('앞 곡 지움', () => t.press(t.row(3).childNodes[2])); await t.step('파일 지움', () => t.press(t.row(3).childNodes[1]));
    await t.step('주소 칸', () => t.press(t.at('.music-add-video'))); await t.step('틀린 주소', () => { t.paste('<b>'); t.wait(4000); }); await t.step('영상 주소', () => t.paste('https://youtu.be/' + ID)); await t.step('같은 주소', () => t.paste('https://www.youtube.com/watch?v=' + ID)); await t.step('저장 못 함', () => { t.full(true); t.paste('https://www.youtube.com/playlist?list=' + LIST); t.full(false); }); await t.step('글쇠', () => { t.press(t.at('.music-address').childNodes[0], 'keydown', { code: 'KeyW' }); t.press(t.range, 'keydown', { code: 'KeyW' }); t.press(t.range, 'keyup', { code: 'ArrowUp' }); });
    await t.step('계정 곡', () => p.play({ kind: 'playlist', id: 'PL' + 'y'.repeat(20), title: '계정 목록', account: true, videos: [ID] })); await t.step('계정 곡 새로', () => { p.renew({ kind: 'playlist', id: 'PL' + 'y'.repeat(20) }); p.renew({ kind: 'video', id: 'zzzzzzzzzzz' }); p.shown(); }); await t.step('직접 더한 계정 곡', () => p.play({ ...video, account: true })); await t.step('연결 끊음', () => p.forget()); await t.step('저장 못 한 계정 곡', () => { t.full(true); p.play({ ...playlist, account: true }); t.full(false); }); await t.step('다시 끊음', () => p.forget());
    await t.step('파일 추가', () => { t.press(t.at('.music-add-file')); t.files({ type: 'audio', name: '새 곡' }, { type: 'text', name: '글' }); }); await t.step('파일 둘', () => { t.do('play'); t.files({ type: 'audio', name: '둘' }, { type: 'audio', name: '새 곡' }); }); await t.step('꽉 찬 저장소', () => { t.full(true); t.files({ type: 'audio', name: '셋' }); }); await t.step('고른 것 없음', () => { t.full(false); t.files(); });
  });
  await game('자리', { saved: { 'lq-music-position': '{"x":40,"y":900}', 'lq-battle-music-position': '{"x":130,"y":-4}', ...youtube([video]) } }, async t => {
    const handle = t.at('.music-handle'), drag = (type, x, y, more) => t.press(handle, type, { clientX: x, clientY: y, ...more });
    await t.step('끎', () => { drag('pointerdown', 910, 90); drag('pointermove', 500, 300); }); await t.step('다른 손가락', () => { drag('pointermove', 5, 5, { pointerId: 2 }); drag('pointerup', 5, 5, { pointerId: 2 }); }); await t.step('놓음', () => drag('pointerup', 500, 300)); await t.step('끊김', () => { drag('pointerdown', 910, 90); drag('pointermove', 20, 20); drag('pointercancel', 20, 20); }); await t.step('오른쪽 단추', () => drag('pointerdown', 1, 1, { button: 2 })); await t.step('밖으로', () => { drag('pointerdown', 910, 90); drag('pointermove', 5000, -900); drag('lostpointercapture', 1, 1); }); await t.step('방향키', () => { t.press(handle, 'keydown', { key: 'ArrowLeft' }); t.press(handle, 'keydown', { key: 'ArrowDown' }); t.press(handle, 'keydown', { key: 'a' }); });
    await t.step('전투', () => t.battle(true)); await t.step('전투에서 끎', () => { drag('pointerdown', 910, 90); drag('pointermove', 300, 200); drag('pointerup', 300, 200); }); await t.step('전투 방향키', () => t.press(handle, 'keydown', { key: 'ArrowUp' })); await t.step('좁은 전투', () => { t.room(100); t.resize(); drag('pointerdown', 910, 90); drag('pointermove', 300, 200); drag('pointerup', 300, 200); t.room(800); }); await t.step('처음 자리', () => t.press(handle, 'keydown', { key: 'Home' })); await t.step('전투 목록', () => { t.press(t.row(3).childNodes[0]); t.engines.videoFrame.playing(); t.do('list'); }); await t.step('전투에서 영상 옮김', () => { t.do('list'); t.press(handle, 'keydown', { key: 'ArrowRight' }); }); await t.step('지도로', () => t.battle(false)); await t.step('창 크기', () => t.resize()); await t.step('접고 창 크기', () => { t.press(t.key); t.resize(); t.battle(true); }); await t.step('처음 자리 지도', () => { t.battle(false); t.press(t.key); t.press(handle, 'keydown', { key: 'Home' }); }); await t.step('놓은 자리에서 계정 화면', () => { t.press(handle, 'keydown', { key: 'ArrowLeft' }); t.engines.youtubePanel.shown(); t.battle(true); t.engines.youtubePanel.shown(); t.battle(false); }); await t.step('반만 깨진 자리', () => { t.store.set('lq-music-position', '{"x":3}'); t.resize(); t.store.set('lq-music-position', '{"y":3}'); t.resize(); }); await t.step('누름이 새지 않음', () => { for (const type of ['pointerdown', 'pointerup', 'mousedown', 'touchstart', 'wheel']) t.press(t.dock, type); });
  });
  await game('휴대폰 전투', { device: 'phone', battle: true, coarse: true, fine: false, saved: { 'lq-music-open': '1', 'lq-music-track': 'yt:' + ID, ...youtube([video]) } }, async t => { await t.step('좁아짐', () => { t.do('play'); t.room(150); t.battle(true); }); await t.step('낮아짐', () => { t.room(800); t.press(t.key); t.low(300); t.battle(true); }); await t.step('지도', () => { t.low(400); t.battle(false); t.press(t.key); }); });
  for (const [name, given] of [['상자 없는 판', { bounded: false, recoverErrors: false }], ['접힌 판', { collapsed: true }], ['거친 손가락', { coarse: true, fine: false }], ['닫아 둔 판', { saved: { 'lq-music-open': '0' } }], ['깨진 값', { saved: { 'lq-music-position': '{', 'lq-music-mode': '없음', 'lq-music-open': '1' } }], ['계정에서 돌아옴', { back: { failed: false }, collapsed: true }], ['계정 없는 돌아옴', { back: { failed: true }, noPanel: true }], ['고른 파일 곡', { saved: { 'lq-music-track': 'file:노래' }, records: [{ id: '노래', name: '노래' }] }]])
    await game(name, given, async t => { await t.step('저장소', () => t.give()); await t.step('마우스', () => { t.press(t.dock, 'pointerenter'); t.press(t.dock, 'pointerenter'); }); await t.step('재생', () => { t.do('play'); t.ready(); t.state(1); t.time(5); t.time(3); }); await t.step('오류', () => t.tell('onError', 5)); await t.step('목록', () => t.do('list')); await t.step('전투', () => t.battle(true)); });
}

/** 씨앗을 고정한 무작위 판. 한 줄에 다섯 번씩 묶는다. 어긋나면 그 판의 줄을 풀어 본다. */
async function wander(each) {
  for (let seed = 1; seed <= 90; seed++) {
    let a = seed * 0x9E3779B1 | 0;
    const roll = n => { a = a + 0x6D2B79F5 | 0; let v = Math.imul(a ^ a >>> 15, 1 | a); v = v + Math.imul(v ^ v >>> 7, 61 | v) ^ v; return ((v ^ v >>> 14) >>> 0) % n; }, of = list => list[roll(list.length)];
    const names = ['aaaaaaaaaaa', 'Song', 'ccccccccccc', 'yt:' + ID, 'list:' + LIST, 'file:노래'], given = { saved: { ...youtube([video, playlist]), 'lq-music-track': of(names), 'lq-music-mode': of(['all', 'one', 'once']) }, records: [{ id: '노래', name: '노래' }], bounded: roll(4) > 0, recoverErrors: roll(3) > 0, coarse: roll(3) === 0, device: of(['pc', 'phone']), battle: roll(3) === 0,
      recovery: roll(3) === 0 ? { videoId: of(names), seconds: 10 + roll(40), playing: roll(3) > 0, live: roll(6) === 0, duration: 100, index: roll(3), recovering: roll(3) === 0 } : undefined };
    let lines = [], count = 0;
    await play(`헤맴 ${seed}`, given, async t => {
      const engines = ['songFile', 'localFile', 'videoFrame'], near = () => Number(t.range.value) || 0;
      const acts = [() => t.do('play'), () => t.do('play'), () => t.do('next'), () => t.do('restart'), () => t.do('mode'), () => t.do('list'), () => t.press(t.key), () => t.ready(), () => t.ready(), () => t.state(1), () => t.state(1), () => t.state(of([0, 2, 3])), () => t.state(of([1, 2]), { currentTime: near() + roll(3) - .5 }), () => t.time(near() + 1), () => t.time(roll(90)), () => t.tell('onError', of([5, '5', 100, 150])), () => t.tell('onError', 5), () => t.tell('onAutoplayBlocked'), () => t.tell('infoDelivery', { videoData: { isLive: roll(2) === 0 }, duration: 50 + roll(99) }),
        () => t.wait(of([200, 1000, 6000, 15000])), () => t.wait(1000), () => { for (let i = 0; i < 7; i++) { t.wait(1000); t.time(near() + 1); } }, () => t.engines[of(engines)].playing(), () => t.engines[of(engines)].playing(), () => t.engines[of(engines)].ended(), () => t.engines[of(engines)].time(roll(80), 90, roll(4)), () => t.engines[of(engines)].waiting(), () => t.engines[of(engines)].failed(of([2, 5, 101, undefined])), () => t.engines[of(engines)].blocked(), () => t.engines[of(['songFile', 'localFile'])].interrupted(), () => t.engines.videoFrame.paused(), () => t.engines.videoFrame.title(of(['가', '나'])),
        () => t.press(t.row(roll(9)).childNodes[0]), () => t.press(t.row(roll(9)).childNodes[0]), () => { const row = t.row(3 + roll(5)); t.press(row.childNodes[row.childNodes.length - 1]); }, () => t.press(t.range, 'pointerdown'), () => { t.range.value = roll(80); t.press(t.range, 'input'); }, () => t.press(t.range, of(['pointerup', 'blur', 'change'])), () => t.hide(roll(2) === 0), () => t.hide(false), () => t.battle(roll(2) === 0), () => t.low(of([300, 720])), () => t.room(of([150, 800])), () => t.fire('창', 'lq:music', { detail: 'game' }), () => t.fire('창', of(['pointerup', 'keydown']), { isTrusted: true, repeat: roll(4) === 0, target: of([t.body, t.body, t.dock]) }),
        () => t.mix({ music: of([0, .3, .9]), musicMute: roll(3) === 0 }), () => t.player.fold(), () => t.player.syncPlayback(), () => t.paste(of(['x', 'https://youtu.be/' + ID, 'https://youtu.be/bbbbbbbbbbb'])), () => t.engines.youtubePanel.play({ ...playlist, account: true, title: '계정' }), () => t.engines.youtubePanel.forget(), () => t.files({ type: of(['audio', 'text']), name: of(['갑', '을']) }), () => t.press(t.dock, 'pointerenter'), () => t.give(), () => t.full(roll(4) === 0), () => t.halted(of([undefined, 17])), () => { const h = t.at('.music-handle'); t.press(h, 'pointerdown', { clientX: 910, clientY: 90 }); t.press(h, 'pointermove', { clientX: roll(900), clientY: roll(600) }); t.press(h, of(['pointerup', 'pointercancel']), { clientX: 0, clientY: 0 }); }];
      for (let i = 0; i < 70; i++) { const k = roll(acts.length); await t.step(String(k), acts[k]); }
    }, (label, state, line) => {
      lines.push(state + line); count++;
      if (count % 5 === 0) { each(`헤맴 ${seed} · ${count}`, take.brief(lines)); lines = []; }
    });
  }
}

export async function sessions() {
  const out = [], each = (...parts) => out.push(parts.join(' | '));
  await told_(each); await wander(each);
  return out.join('\n') + '\n';
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(process.argv[2] ?? new URL('golden.txt', import.meta.url), await sessions());
