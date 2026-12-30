// 정본: [지도 전투](../../design/BATTLE-CANON.md#아르고스-기록)
// 아르고스의 이야기(game-map/src/battle/argos/story.js)를 난수를 고정한 작전 여러 판으로 돌리고, 화면에 낸 것과 저장한 값을 1분마다 적는다.
// 다시 적기: node verification/battle-argos/record.mjs
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import rules from '../../game-map/src/battle/argos/rules.json' with { type: 'json' };
import { createArgos } from '../../game-map/src/battle/argos/story.js';
import { loadTickerCopy } from '../../game-map/src/battle/copy/ticker.js';

const triggers = [...rules.combat.map(item => item.trigger), 'NO_SUCH'], countries = ['KOR', 'USA', 'JPN', 'CHN', 'RUS', 'GBR', 'FRA', 'GER', undefined];
const stops = rules.places.map(node => node.id), minute = 60000;

/** 한 판. `pace` 는 한 바퀴를 도는 데 걸리는 분, `heat` 는 전투가 잦은 정도, `speed` 는 달리는 빠르기, `skip` 은 장소를 지나칠 몫, `redeploy` 는 투입을 한 번 더 하는 때, `near` 는 신림동에 다가갔을 때의 거리, `sent` 는 운영 화면에서 받은 문구다. */
function play({ name, seed, minutes, pace, heat, storage, mark, speed = 1, skip = .1, redeploy, near = 900 }) {
  let s = seed, draws = 0;
  const random = () => { draws++; return (s = s * 48271 % 2147483647) / 2147483647; };
  let p = seed * 7 + 1;
  const dice = () => (p = p * 16807 % 2147483647) / 2147483647, chance = perMinute => dice() < perMinute * 50 / minute, pick = list => list[Math.floor(dice() * list.length)];
  const data = new Map(storage), out = [], seen = {};
  let hash = createHash('sha256'), time = 0;
  const say = (what, ...a) => { seen[what] = (seen[what] ?? 0) + 1; hash.update(JSON.stringify([time, what, a.filter(value => typeof value !== 'function')]) + ';'); };
  const view = Object.fromEntries(['record', 'logOpen', 'logLine', 'logText', 'logClose', 'talkOpen', 'talkText', 'talkClose', 'talkSignal', 'talkSpeak', 'radioOpen', 'radioText', 'radioClose', 'unlock'].map(key => [key, (...a) => say(key, ...a)]));
  let store = { getItem: key => data.get(key) ?? null, setItem(key, value) { data.set(key, value); say('저장', value); }, removeItem: key => data.delete(key) };
  // 게임의 저장소는 적을 것을 모아 두었다가 나중에 적는다(shared/storage.js).
  if (mark) store = { ...store, mark(key, serialize) { data.set(key, serialize()); say('모아 저장', data.get(key)); } };
  let argos, laps = 0, waiting = [];
  const make = reset => createArgos({ storage: store, reset, random, view, reboot: count => { say('다시 켬', count); if (dice() < .5) argos.place({ id: stops[0], phase: 'enter' }); waiting.push([time + 3000, () => argos.loop(count)]); }, euljiroReady: () => { say('을지로 준비'); waiting.push([time + 800, () => argos.routeSelected({ stops: ['을지로3가', '서강대교', '신림동'], km: 18.4 + laps, token: laps++ })]); }, routePrinted: token => say('길 찍음', token) });
  argos = make(false);
  argos.start(['> GIS', '> SEED']);
  argos.routeSelected({ stops: ['을지로3가', '신림동'], km: 12.3 });
  const lap = pace * minute / (stops.length + 1);
  let next = 1, at = 0;
  const line = label => { out.push(`${name} ${label} | ${hash.digest('hex').slice(0, 12)} 난수 ${draws} 장 ${argos.state.chapters.size} 들음 ${argos.state.heard.size} 바퀴 ${argos.state.loops} 기억 ${argos.state.recalled.length} 답 ${argos.state.nameCalls} ${Object.entries(seen).map(([key, n]) => key + n).join(' ')}`.trimEnd()); hash = createHash('sha256'); for (const key in seen) delete seen[key]; };
  for (time = 0; time <= minutes * minute; time += 50) {
    for (const each of waiting.filter(([when]) => when <= time)) { waiting.splice(waiting.indexOf(each), 1); each[1](); }
    if (time >= next * lap) {
      const id = stops[at % stops.length];
      if (dice() >= skip) { argos.place({ id, phase: 'enter' }); waiting.push([time + 2500, () => { argos.place({ id, phase: 'scanned' }); }], [time + 9000, () => argos.place({ id, phase: 'leave' })]); }
      at++; next++;
    }
    if (time % 500 === 0) argos.travel(9 * dice() * speed);
    if (time % 1000 === 0) argos.approachSillim(at % stops.length > stops.length - 3 ? near : 5000);
    if (chance(heat * 4)) argos.combat(pick(triggers), pick(countries));
    if (chance(heat * 5)) { const land = pick(countries); for (let i = 0; i < 1 + dice() * 5; i++) { argos.killed(land); argos.hostileUnit(land, pick(['tank', 'heli', undefined])); } }
    if (chance(heat * 3)) for (let i = 0; i < 1 + dice() * 9; i++) argos.struck(pick(countries));
    if (chance(heat * 3)) argos.fieldLog('궤도 ' + Math.floor(dice() * 4), dice() < .5);
    if (chance(.7)) argos.district(pick([...rules.empty.districts, '중구']));
    if (chance(.5)) argos.water(pick([{ kind: 'river' }, { kind: 'bridge', name: '서강대교' }, { kind: 'bridge', name: '마포대교' }, { kind: 'bridge', name: ' ' }, { kind: 'sea' }]));
    if (chance(.4)) argos.strikeRadio([['CH {JET}', '하나 {ARMY}'], ['CH 2', '둘']], { JET: 'F-35', ARMY: '공군' }, pick(countries), 'KOR');
    if (chance(.2)) for (const wait of [0, 400]) waiting.push([time + wait, () => argos.strikeRadio([['CH 3', '셋'], ['CH 4', '넷']], {}, 'USA')]);
    if (chance(.3)) argos.notice('타격 준비');
    if (chance(.2)) argos.routeSelected(pick([{ stops: ['홍대', '신림동'], km: 7.5 }, { stops: [], km: 3 }, { stops: ['홍대'], km: -1 }]));
    if (chance(.2)) argos.read(Math.floor(1 + dice() * 11), Math.floor(dice() * 900));
    if (chance(.08)) argos.hush();
    argos.step(time, time % (4 * minute) > 3.8 * minute);
    if (time && time % minute === 0) line(`${time / minute}분`);
    if (time === redeploy) { argos.deploy(['> 다시 투입'], false, 8000, false); line('다시 투입'); }
    if (time === Math.round(minutes * .4) * minute) { argos.deploy(['> 재출격'], false, 15200, true); line('재출격'); }
    if (time === Math.round(minutes * .6) * minute) { argos.persist(); argos = make(false); argos.start(['> 이어하기']); waiting = []; line('이어하기'); }
    if (time === Math.round(minutes * .8) * minute) { argos.deploy(['> 새 작전'], true, 9000, false); line('새 작전'); }
  }
  line('끝');
  const canFinish = argos.canFinish();
  out.push(`${name} 저장 | ${canFinish} ${createHash('sha256').update(data.get('lq:argos')).digest('hex').slice(0, 12)}`);
  make(true);
  out.push(`${name} 지운 뒤 | ${data.has('lq:argos')}`);
  return out;
}

const old = JSON.stringify({ version: 1, visited: ['euljiro_3ga', 'nope'], scanned: ['euljiro_3ga', 'hongdae_daeheung', 'sillim_dong'], loops: 2, chapters: [1, 2, 99], heard: ['NEWS_INTRO_WASHINGTON', 'STAGE_1'], washingtonPending: true, nameCalls: 3, repliesDue: 2, reconPending: true, recalled: rules.memories.map(item => item.id), driven: 29000, kills: 95, reading: { chapter: 2, offset: 40 } });
// 장소·단계 방송에 간격과 재생 시간을 적어 둔 운영 문구.
const sent = [...rules.linked, ...rules.stages].map(({ id }, i) => ({ id, situation: id, gap: 8 + i, seconds: 4 + i }));
const plays = [
  { name: '처음', seed: 3, minutes: 20, pace: 4, heat: 1 },
  { name: '격전', seed: 11, minutes: 20, pace: 7, heat: 5, mark: true },
  { name: '한산', seed: 29, minutes: 20, pace: 3, heat: .1 },
  { name: '옛 기록', seed: 47, minutes: 20, pace: 5, heat: 2, storage: [['lq:argos', old]], redeploy: 9000 },
  { name: '깨진 기록', seed: 71, minutes: 10, pace: 2, heat: 1, storage: [['lq:argos', '{']] },
  { name: '행군', seed: 83, minutes: 40, pace: 90, heat: .3, speed: 8 },
  { name: '건너뛰기', seed: 101, minutes: 20, pace: 3, heat: .5, skip: .6 },
  { name: '운영 문구', seed: 131, minutes: 20, pace: 5, heat: 1, skip: 0, near: 3000, storage: [['lq:argos', old]], sent },
];
export async function scenes() {
  const out = [];
  for (const each of plays) {
    await loadTickerCopy(undefined, { fetch: async () => ({ ok: true, json: async () => ({ items: each.sent ?? [] }) }) });
    out.push(...play(each));
  }
  await loadTickerCopy(undefined, { fetch: async () => ({ ok: false }) });
  return out.join('\n') + '\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(process.argv[2] ?? new URL('golden.txt', import.meta.url), await scenes());
