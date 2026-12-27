// 정본: [음악 플레이어](../../game-mode/README.md#음악-플레이어)
// 정식 사운드트랙(사용자 지시 2026-12-26): 납품한 파일 그대로, 곡마다 한 번만 받아 기기에 두고 통째로 튼다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { click, give, player, settle } from '../../verification/music-player/page.mjs';

const tracks = JSON.parse(readFileSync(new URL('../../game-mode/src/ui/music-tracks.json', import.meta.url), 'utf8')), songs = tracks.filter(track => track.audio);
const folder = new URL('../../game-mode/public/audio/ost/', import.meta.url), FOLDER = '/game-mode/audio/ost/';
/** 납품한 여섯 파일의 지문. 다시 인코딩하거나 자르거나 음량을 고치면 달라진다. */
const delivered = [
  ['Concrete and Caliber', 'd73325321113a99fa4a643654e82febf970fa9f97e82ef4650c592fd689e7149', 179.879],
  ['Concrete Sentinel', '07b46f7951cf865df00cf086060aa23e9e3844715b36eb0121db52f55ac8c537', 179.801],
  ['Piston Assembly', 'e611232193c80215913071c5d112ac9bab4d3741a37f3d40c9f83f2093fd7df8', 179.905],
  ['Concrete And Steel Siege', '09ee3c14014df9f230b4972d297e166ce76876780d042df2ff1170150e73b5a1', 178.625],
  ['Endless Return', '591ee3d300fd1ee5e3dc1b720fd6e9b4511594a9fe06d5166fd80f2eb83bf91a', 175.893],
  ['Twelve Minutes Remaining', 'edfb416a74157d1aebe33a7d2348a8826285b1c8b64b8a6f48b796e4dbad3fb0', 120.685],
];

test('사운드트랙 여섯 곡은 원제로 목록 맨 앞에 있고, 파일은 납품한 바이트 그대로다', () => {
  assert.deepEqual(tracks.slice(0, delivered.length), songs);
  assert.deepEqual(songs.map(({ title, seconds }) => [title, seconds]), delivered.map(([title, , seconds]) => [title, seconds]));
  assert.deepEqual(readdirSync(folder).sort(), songs.map(song => song.audio));
  songs.forEach(({ audio }, i) => {
    const print = createHash('sha256').update(readFileSync(new URL(audio, folder))).digest('hex');
    assert.equal(print, delivered[i][1], audio);
    assert.equal(audio, `ArgosOST0${i + 1}-${print.slice(0, 12)}.m4a`);
  });
});

// 플레이어의 모듈은 저장소를 한 번만 연다. 시험마다 같은 저장소를 비워 쓴다.
const kept = new Map(), box = { match: async url => kept.get(url)?.clone(), put: async (url, response) => { kept.set(url, response); }, delete: async url => kept.delete(url), keys: async () => [...kept.keys()].map(url => ({ url })) };
/** 기기의 저장소와 서버를 흉내 낸다. `asked` 는 서버에 간 요청이다. */
function device(t, { broken = false, forgets = false, old = [] } = {}) {
  const asked = [], fails = new Set();
  kept.clear();
  for (const name of old) kept.set(FOLDER + name, new Response(name));
  give(t, { caches: { open: async () => { if (broken) throw new Error('SecurityError'); return forgets ? { ...box, put: async () => {} } : box; } },
    fetch: async url => { asked.push(url); return fails.has(url) ? new Response('', { status: 404 }) : new Response(url); } });
  return { asked, fails };
}
const rest = async () => { for (let i = 0; i < 12; i++) await settle(); };
/** 새로 연 화면처럼 모듈을 새로 읽는다. */
let turn = 0;
const files = () => import('../../game-mode/src/ui/soundtrack.js?' + ++turn);

test('곡마다 한 번만 받고, 그 뒤로는 기기에 둔 파일을 읽는다', async t => {
  const { asked } = device(t, { old: ['ArgosOST01-000000000000.m4a'] });
  const { soundtrack, songOf } = await files();
  await Promise.all([soundtrack(), songOf(songs[0].audio), songOf(songs[0].audio)]);
  assert.deepEqual(asked.toSorted(), songs.map(song => FOLDER + song.audio));
  assert.deepEqual([...kept.keys()].toSorted(), songs.map(song => FOLDER + song.audio));
  const song = await songOf(songs[2].audio);
  assert.equal(await song.text(), FOLDER + songs[2].audio);
  // 다시 연 화면도 받지 않는다.
  await (await files()).soundtrack();
  assert.equal(asked.length, songs.length);
});

test('주소로 바로 연 지도와 전투도 곡을 로딩 막 안에서 받는다', async () => {
  const { soundtrack } = await import('../../game-mode/src/ui/soundtrack.js');
  assert.equal(typeof soundtrack, 'function');
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
  assert.match(read('../../game-mode/src/ui/music-player.js'), /export \{ soundtrack \};/);
  // 지도는 넷째 값이 끝난 뒤에 막을 걷는다. 첫 화면은 boot.audioReady 가 같은 곡을 기다린다.
  assert.match(read('./main.js'), /startMappedExplorer\(configuration, boot, cover, playerCode && playerCode\.then\(\(\{ soundtrack \}\) => boot \? undefined : soundtrack\(\)\)/);
  assert.match(read('./mapped/explorer.js'), /await Promise\.all\(\[together\.starts, together\.flat, music\]\)/);
});

test('저장소가 막힌 기기는 화면을 닫을 때까지 메모리에 두고, 못 받은 곡은 다음에 다시 받는다', async t => {
  const { asked, fails } = device(t, { broken: true });
  fails.add(FOLDER + songs[1].audio);
  const { soundtrack, songOf } = await files();
  await soundtrack();
  await songOf(songs[0].audio); await songOf(songs[0].audio);
  assert.equal(asked.length, songs.length);
  await assert.rejects(songOf(songs[1].audio), /404/);
  fails.clear();
  await songOf(songs[1].audio); await songOf(songs[1].audio);
  assert.equal(asked.filter(url => url === FOLDER + songs[1].audio).length, 3);
});

/** 전투 화면의 플레이어. */
async function battle(t, given) {
  const watchers = [];
  give(t, { MutationObserver: class { constructor(run) { watchers.push(run); } observe() {} } });
  const page = await player(t, { ...given, bounded: true });
  return { ...page, enter: async on => { page.enter(on); for (const run of watchers) run(); await rest(); } };
}

test('넣었다고 답하고 남기지 않는 저장소에서도 한 화면에서는 한 번만 받는다', async t => {
  const { asked } = device(t, { forgets: true }), { songOf, soundtrack } = await files();
  await soundtrack();
  assert.equal(asked.length, songs.length);
  await soundtrack();
  assert.equal(await (await songOf(songs[1].audio)).text(), FOLDER + songs[1].audio);
  assert.equal(asked.length, songs.length);
});

test('전투의 처음 곡은 1번이고 탐색의 처음 곡은 그대로이며, 고른 곡은 화면마다 따로 기억한다', async t => {
  device(t);
  const { title, rows, enter, press, storage } = await battle(t);
  assert.equal(title.textContent, 'lofi hip hop radio — Lofi Girl');
  await enter(true);
  assert.equal(title.textContent, 'Concrete and Caliber');
  assert.deepEqual(rows().slice(0, songs.length).map(row => row.children[0].textContent), songs.map(song => song.title));
  // 공식 곡에는 지우기 단추도 유튜브 링크도 없다.
  assert.deepEqual(rows().slice(0, songs.length).map(row => row.children.length), songs.map(() => 1));
  click(rows()[2].children[0]);
  press('play');
  assert.equal(title.textContent, 'Piston Assembly');
  assert.deepEqual([storage.values.get('lq-music-track-battle'), storage.values.get('lq-music-track')], [songs[2].audio, undefined]);
  await enter(false);
  assert.equal(title.textContent, 'lofi hip hop radio — Lofi Girl');
  await enter(true);
  assert.equal(title.textContent, 'Piston Assembly');
});

test('고르면 통째로 받은 파일을 틀고, 옮기고 되풀이하고 다시 골라도 새로 받지 않는다', async t => {
  const { asked } = device(t);
  const { audios, title, rows, enter, press, dock, frames } = await battle(t);
  await enter(true);
  const before = asked.length;
  click(rows()[1].children[0]);
  await rest();
  const [audio] = audios, range = dock.querySelector('.music-timeline input');
  assert.ok(audio.src.startsWith('blob:'));
  assert.equal(audio.paused, false);
  audio.dispatchEvent(new Event('playing'));
  assert.equal(dock.dataset.playing, 'true');
  assert.equal(frames.length, 0);
  assert.equal(dock.querySelector('.music-times').children[1].textContent, '2:59');
  range.value = 100; range.dispatchEvent(new Event('input'));
  assert.equal(audio.currentTime, 100);
  // 울리는 곡을 처음부터 다시 틀면 WebKit은 playing 을 보내지 않는다.
  audio.readyState = 4;
  press('restart');
  await rest();
  assert.deepEqual([audio.currentTime, dock.dataset.playing], [0, 'true']);
  // 한 곡 반복은 같은 파일을 처음부터 다시 튼다.
  press('mode');
  const src = audio.src;
  audio.dispatchEvent(new Event('ended'));
  await rest();
  assert.deepEqual([title.textContent, audio.src, audio.currentTime], ['Concrete Sentinel', src, 0]);
  // 전체 반복은 다음 곡으로 넘어간다.
  press('mode'); press('mode');
  audio.dispatchEvent(new Event('ended'));
  await rest();
  assert.equal(title.textContent, 'Piston Assembly');
  click(rows()[1].children[0]);
  await rest();
  assert.equal(title.textContent, 'Concrete Sentinel');
  assert.equal(asked.length, before);
  assert.equal(new Set(asked).size, asked.length);
});

test('요소가 끝났다고 알려도 남은 소리가 다 나온 뒤에 다음 곡으로 넘기고, 그 사이 멈추면 넘기지 않는다', async t => {
  device(t);
  const { audios, title, rows, enter, press } = await battle(t);
  await enter(true);
  click(rows()[1].children[0]);
  await rest();
  const [audio] = audios, src = audio.src, wait = async ms => { t.mock.timers.tick(ms); await rest(); };
  window.leftover = 1e-4;
  audio.dispatchEvent(new Event('ended'));
  await wait(60);
  assert.deepEqual([title.textContent, audio.src], ['Concrete Sentinel', src]);
  press('play');
  window.leftover = 0;
  await wait(60);
  assert.equal(title.textContent, 'Concrete Sentinel');
  press('play');
  window.leftover = 1e-4;
  audio.dispatchEvent(new Event('ended'));
  await wait(60);
  window.leftover = 0;
  await wait(60);
  assert.equal(title.textContent, 'Piston Assembly');
});

test('마지막 곡 다음에는 끝이 없는 방송을 건너뛴다', async t => {
  device(t);
  const { audios, title, rows, enter, press, tell } = await battle(t);
  await enter(true);
  click(rows()[songs.length - 1].children[0]);
  await rest();
  audios[0].dispatchEvent(new Event('ended'));
  await rest();
  assert.equal(title.textContent, 'Machinery Force — EDLISE (Dust Front OST)');
  tell('onReady'); tell('onStateChange', 1); tell('onStateChange', 0);
  await rest();
  assert.equal(title.textContent, 'Concrete and Caliber');
  press('play');
});

test('받는 동안 멈추고 옮기면 그 자리에서 틀고, 받지 못하면 알린 뒤 다시 누를 때 받는다', async t => {
  const { asked, fails } = device(t);
  const { audios, enter, press, rows, dock, note } = await battle(t);
  await enter(true);
  kept.clear(); asked.length = 0;
  fails.add(FOLDER + songs[3].audio);
  click(rows()[3].children[0]);
  assert.equal(note.textContent, '불러오는 중');
  await rest();
  assert.equal(note.textContent, '재생할 수 없습니다');
  fails.clear();
  press('play');
  const range = dock.querySelector('.music-timeline input');
  range.value = 60; range.dispatchEvent(new Event('input'));
  await rest();
  assert.deepEqual([audios[0].currentTime, audios[0].paused], [60, false]);
  assert.equal(asked.length, 2);
});

test('깨진 파일은 버리고 다시 누를 때 새로 받는다', async t => {
  const { asked } = device(t);
  const { audios, enter, press, note } = await battle(t);
  await enter(true);
  press('play');
  await rest();
  const before = asked.length;
  audios[0].dispatchEvent(new Event('error'));
  await rest();
  assert.equal(note.textContent, '재생할 수 없습니다');
  assert.ok(!kept.has(FOLDER + songs[0].audio));
  press('play');
  await rest();
  assert.equal(asked.length, before + 1);
  assert.equal(audios[0].paused, false);
});
