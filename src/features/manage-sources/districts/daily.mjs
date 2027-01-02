// 정본: [자치구 소식 받기](../../../../SOURCE-PIPELINE-CANON.md#자치구-소식-받기)
// 예약된 일 여섯: `node daily.mjs <collect|publish|recover|check|search|backup> <보관 폴더> [--manual] [--no-upload] [--local <저장소 폴더>] [--most <옮길 글>]`
import { execFile } from 'node:child_process';
import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { openBook } from './addresses.mjs';
import { sendAlert } from './alert.mjs';
import { again, backup } from './backup.mjs';
import { carry } from './carry.mjs';
import { follow } from './changes.mjs';
import { collect } from './collect.mjs';
import { gather } from './gather.mjs';
import { list as riverPage, hangangOf, hangangRows } from './hangang.mjs';
import { heritage, heritageOf, list as heritageList } from './heritage.mjs';
import { centresOf } from './nearby.mjs';
import { build, eventTongues, foreign, placeTongues } from './pages.mjs';
import { rowsOf, sourcesOf } from './posts.mjs';
import { differs, upload } from './publish.mjs';
import { located, readEvents, readPlaces, saveEvents, savePlaces } from './records.mjs';
import { address as royalPage, readRoyal, withRoyal } from './royal.mjs';
import { healthOf, koreanDay, lastDue } from './rules.mjs';
import { searchFaults } from './search.mjs';
import { eventOf, placesOf, sheet } from './seoul-open.mjs';
import { hallsOf, marketsOf, showsOf, standard, withStandard } from './standard.mjs';
import { openStore } from './store.mjs';
import { translate } from './tongues.mjs';
import { yearlyOf } from './yearly.mjs';

export const origin = 'https://locationquest.rainmaker8492.workers.dev';
/** 하루에 옮기는 글의 한도. 한 번에 40개씩 물으므로 하루 다섯 번까지 부른다. */
export const mostTexts = 200;
/** 예약 시각(한국 시각). schedule.sh와 같다. */
export const times = { collect: { hour: 3 }, publish: { hour: 4, minute: 30 }, search: { hour: 0, weekday: 1 }, backup: { hour: 9, weekday: 0 } };
const sheets = [['OA-15486', 1000, '서울시 문화행사 정보'], ['OA-2269', 100, '서울시 공공서비스예약'], ['OA-21050', 200, '서울시 관광명소'], ['OA-21051', 100, '서울시 자연 관광'], ['OA-21052', 100, '서울시 문화 관광']];
/** 공공데이터포털 전국 표준데이터. 서울 행이 적힌 수보다 적으면 받지 않은 것으로 본다. */
const standards = [['15017323', 120, '전국 박물관미술관 정보 표준데이터'], ['15012894', 140, '전국 전통시장 표준데이터'], ['15013104', 80, '전국 문화축제 표준데이터'], ['15013106', 200, '전국 공연행사 표준데이터']];
const nap = ms => new Promise(done => setTimeout(done, ms)), minute = 60_000;

/** 안내 글 가운데 옮길 것. 주소와 글자가 없는 칸은 빼고, 화면에 싣지 않을 긴 글도 뺀다. */
export const placeTexts = places => places.flatMap(place => [place.hours, place.closed, place.way].map(field => field.de ? undefined : foreign(field.en))).filter(text => text && text.length < 400 && /[A-Za-z]{3}/u.test(text));
/** 영어 안내가 없거나 영어 칸에 한글이 섞인 칸의 한국어. 여기에서 세 언어로 옮긴다. */
export const koreanTexts = places => places.flatMap(place => [place.hours, place.closed, place.way].map(field => foreign(field.en) ? undefined : field.ko)).filter(text => text && text.length < 400 && !foreign(text));

/** 하루치 번역. 공식 영어·일본어 이름이 있는 행사는 독일어만 옮긴다. 행사, 외국어 이름이 없는 장소, 안내 글 차례로 한도까지 옮긴다. 한도에 닿거나 부르지 못하면 기억에 넣지 않아, 화면은 원문을 보이고 다음 날 다시 옮긴다. */
export async function translateDay({ events, places, memory, most = mostTexts, tell, askApp, fetcher, sleep, apiKey, model, aiCalls, day, maxDailyCalls, maxDailyTokens }) {
  const total = { calls: 0, texts: 0, input: 0, output: 0, asked: 0, failed: 0, left: 0, bad: {} };
  const official = events.filter(event => event.names?.en), named = event => event.names?.en && event.names.ja;
  for (const [texts, wanted] of [[[...events.flatMap(event => [!named(event) && event.title, event.place]), ...places.map(({ name }) => !name.en && name.ko), ...koreanTexts(places)].filter(Boolean), eventTongues], [[...official.map(event => event.names.en), ...placeTexts(places)], placeTongues]]) {
    const remainingCalls = !aiCalls && maxDailyCalls !== undefined ? Math.max(0, maxDailyCalls - total.calls) : maxDailyCalls;
    const remainingTokens = !aiCalls && maxDailyTokens !== undefined ? Math.max(0, maxDailyTokens - total.input - total.output) : maxDailyTokens;
    const done = await translate(texts, wanted, memory, { most: most - total.asked, tell, askApp, fetcher, sleep, apiKey, model, aiCalls, day, maxDailyCalls: remainingCalls, maxDailyTokens: remainingTokens });
    for (const key of ['calls', 'texts', 'input', 'output', 'asked', 'failed', 'left']) total[key] += done[key] ?? 0;
    if (done.capped) total.capped = true;
    if (done.skipped) total.skipped = done.skipped;
    for (const [why, count] of Object.entries(done.bad)) total.bad[why] = (total.bad[why] ?? 0) + count;
  }
  return total;
}

/** 예약된 일이 모두 온전한지. 보관을 시작하기 앞의 예정은 보지 않는다. */
export function healthNow(store) {
  const at = store.now(), born = store.note('born') ?? at;
  const of = (name, last) => { const due = lastDue(at, times[name]); return due < born && !last ? { ok: true, code: 'healthy', message: '' } : healthOf(last, due); };
  const run = store.lastRun('scheduled');
  return { at: new Date(at).toISOString(), day: run?.day, collect: of('collect', run), publish: of('publish', store.job.last('publish')), search: of('search', store.job.last('search')), backup: of('backup', store.job.last('backup')) };
}

/** 보관 폴더 하나로 하는 일. */
export async function open(folder, options = {}) {
  const path = name => join(folder, name), read = async (name, none) => JSON.parse(await readFile(path(name), 'utf8').catch(() => JSON.stringify(none)));
  const write = async (name, value) => { await writeFile(path(name + '.part'), JSON.stringify(value)); await rename(path(name + '.part'), path(name)); };
  await mkdir(folder, { recursive: true });
  const store = options.store ?? openStore(path('districts.sqlite')), tell = options.tell ?? (line => console.log(line)), sleep = options.sleep ?? nap, today = () => koreanDay(store.now());
  if (!store.note('born')) {
    const moved = carry(store, await read('sources.json', {}), sourcesOf(today()), today());
    for (const name of ['memory', 'past']) { const old = await read(name + '.json', null); if (old && !store.note(name)) store.note(name, old); }
    store.note('born', store.now());
    if (moved) tell(`앞선 자료 ${moved}건을 첫 판본으로 옮겼다`);
  }
  const where = options.local ? { where: ['--local', '--persist-to', options.local] } : {};
  const uploadOpts = options.r2Client ? { ...where, r2Client: options.r2Client } : where;
  const feeds = options.feeds ?? sheets.map(([id, least, name]) => ({ id, name, list: 'https://datafile.seoul.go.kr/bigfile/iot/sheet/json/download.do?infId=' + id, read: () => sheet(id, least), save: rows => write(id + '.json', rows) })).concat(
    standards.map(([id, least, name]) => ({ id: 'std-' + id, name, list: `https://www.data.go.kr/data/${id}/standard.do`, read: () => standard(id, least), save: rows => write(`std-${id}.json`, rows) })),
    { id: 'hangang', name: '서울특별시 미래한강본부', list: riverPage, empty: true, count: ({ events }) => events.length, read: async page => hangangRows(page, await read('hangang.json', {}), today()), save: found => write('hangang.json', found) },
    { id: 'heritage', name: '국가유산청 행사 목록', list: heritageList, empty: true, read: () => heritage(today()), save: rows => write('heritage.json', rows) },
    { id: 'royal', name: '궁능유적본부 관람시간', list: royalPage, async read(page) { const { text, failed } = await page(royalPage); if (failed) throw new Error(failed); return readRoyal(text); }, save: rows => write('royal.json', rows) });

  /** 바깥의 감시가 볼 상태를 올린다. 올리지 못해도 하던 일은 간다. */
  async function report() {
    const health = healthNow(store);
    await write('health.json', health);
    if (!options.dry) await upload(new Map([['/seoul-events/health.json', JSON.stringify(health)]]), path('state'), uploadOpts).catch(error => tell('상태를 올리지 못함: ' + error.message));
    return health;
  }
  /** 도는 수집이 끝나기를 기다린다. 맥이 깨어나 밀린 일이 한꺼번에 시작하면 수집이 먼저 간다. 서버 실행기는 R2 잠금으로 직렬화되어 있어 기다리지 않는다. */
  async function settled() {
    if (process.env.LQ_SERVER_MODE === '1') return store.lastRun('scheduled');
    for (let waited = 0; ; waited += 15_000) {
      const run = store.lastRun('scheduled'), here = run?.day === today();
      if (here && !store.alive(run) || !here && waited >= 3 * minute || waited > 240 * minute) return run;
      await sleep(15_000);
    }
  }
  async function asJob(name, work) {
    const id = store.job.begin(name, today());
    if (!id) { tell(`${name}: 이미 돌고 있다`); return undefined; }
    try { const problems = await work() ?? []; store.job.end(id, problems.length ? 'failed' : 'succeeded', problems.join(' / ').slice(0, 1000)); if (problems.length) tell('문제 ' + problems.join('\n문제 ')); return !problems.length; }
    catch (error) { store.job.end(id, 'failed', error.message.slice(0, 1000)); tell(`${name} 실패: ${error.message}`); return false; }
  }

  async function gathered() {
    const day = today(), trigger = options.manual ? 'manual' : 'scheduled', key = options.manual ? 'manual:' + new Date(store.now()).toISOString() : 'scheduled:' + day;
    const going = collect(store, { key, day, trigger, sources: sourcesOf(day, options.only), feeds, visit: options.visit, sleep, tell });
    if (!options.manual) await report();
    const done = await going;
    if (done.busy) tell('다른 수집이 돌고 있다'); else if (done.done) tell('오늘 수집은 이미 온전하다');
    else { const { status, discovered, changed, unchanged, error_count: wrong, completed_sources: ok, expected_sources: all } = done.run, counts = Object.entries(done.asked).sort((a, b) => b[1] - a[1]); tell(`수집 ${status} · 원천 ${ok}/${all} · 새 글 ${discovered} 바뀐 글 ${changed} 그대로 ${unchanged} 오류 ${wrong} · 요청 ${counts.reduce((sum, [, count]) => sum + count, 0)} · 가장 많은 곳 ${counts[0]?.join(' ')}`); }
    if (!options.manual) await report();
    return done.run?.status === 'succeeded' || Boolean(done.done);
  }

  const publish = () => asJob('publish', async () => {
    const day = today(), problems = [], allSources = sourcesOf(day), sources = allSources.filter(source => !source.naming);
    const [rows, bookings, sight, nature, culture] = await Promise.all(sheets.map(([id]) => read(id + '.json', []))), received = store.note('feed:OA-15486')?.day;
    if (!received || !rows.length || !sight.length) throw new Error('서울시 자료를 한 번도 받지 못했습니다');
    const state = { sources: Object.fromEntries(sources.map(source => [source.id, { rows: rowsOf(store, source, day) }])) };
    const [halls, markets, festivals, shows, palaces, royal] = await Promise.all([...standards.map(([id]) => 'std-' + id), 'heritage', 'royal'].map(id => read(id + '.json', []))), refused = {}, drop = reason => { refused[reason] = (refused[reason] ?? 0) + 1; };
    const river = await read('hangang.json', {}), parks = hangangOf(river, day, drop), extra = [...parks, ...heritageOf(palaces, day, drop), ...showsOf('15013104', festivals, day, drop), ...showsOf('15013106', shows, day, drop)];
    const { events: found, off: called, dropped } = gather(state, rows, day, { bookings, extra }), { events: followed, past } = follow(found, store.note('past') ?? {}, day), book = openBook(path('address-book.sqlite'));
    // 관광 자료의 자리를 먼저 찾아야 표준데이터의 같은 곳을 알아본다. 원본 좌표가 없는 시장은 그 뒤에 찾는다.
    const spots = located(store, withStandard(located(store, withRoyal(placesOf({ sight, nature, culture }), royal, day), book), [...hallsOf(halls, day), ...marketsOf(markets)]), book);
    const kept = { events: saveEvents(store, followed, called, day), places: savePlaces(store, spots, day) };
    book?.close();
    const { events, off } = readEvents(store), places = readPlaces(store);
    const yearly = yearlyOf(rows, day, [...events, ...off]), centres = centresOf(rows.map(eventOf).filter(event => !event.reason));
    const memory = store.note('memory') ?? {}, translated = await translateDay({
      events: [...events, ...off, ...yearly],
      places,
      memory,
      most: options.most,
      askApp: options.askApp,
      fetcher: options.geminiFetcher,
      sleep,
      apiKey: options.geminiApiKey,
      model: options.geminiModel,
      aiCalls: store.aiCalls,
      day,
      maxDailyCalls: options.maxDailyCalls,
      maxDailyTokens: options.maxDailyTokens,
      tell,
    });
    store.note('memory', memory); store.note('past', past);
    if (translated.failed) problems.push(`번역 호출 ${translated.failed}번 실패. 남은 글은 원문으로 보이고 다음 날 다시 옮깁니다`);
    const files = build({ events, off, yearly, centres, places, memory, day, received, origin }), last = store.lastRun();
    problems.push(...searchFaults(files, origin).slice(0, 5).map(line => '검색 정보: ' + line));
    const record = Object.fromEntries([...allSources, ...feeds].map(({ id, name, by }) => {
      const now = store.get('SELECT s.status, s.listed, s.message, r.day FROM run_sources s JOIN runs r ON r.id = s.run_id WHERE s.source_id = ? ORDER BY s.run_id DESC LIMIT 1', id), good = store.get(`SELECT r.day FROM run_sources s JOIN runs r ON r.id = s.run_id WHERE s.source_id = ? AND s.status = 'succeeded' ORDER BY s.run_id DESC LIMIT 1`, id);
      return [id, { name: name ?? (typeof by === 'string' ? by : by?.ko), fresh: good?.day, checked: now?.day, failed: now?.status === 'failed' ? now.message || '끝까지 읽지 못함' : undefined, listed: now?.listed ?? 0, open: Object.values(state.sources[id]?.rows ?? {}).length, problems: id === 'hangang' && river.problems?.length ? river.problems : undefined }];
    }));
    // 여러 공원에서 여는 행사도 글 하나로 센다. 계절 시설은 따로 받는 안내라 목록의 수에 넣지 않는다.
    if (record.hangang) record.hangang.open = new Set(parks.filter(event => !event.off && event.address.includes('/eventMng/')).map(({ address }) => address)).size;
    const asked = Object.values(store.note('asked') ?? {}).reduce((sum, count) => sum + count, 0);
    const failed = Object.entries(record).filter(([, one]) => one.failed).map(([id, one]) => `${id}: ${one.failed}`).concat((river.problems ?? []).map(line => '한강 행사 ' + line));
    const ai = { day, ...store.aiCalls.dailyUsage(day) };
    const status = { ran: new Date(store.now()).toISOString(), received, asked, run: last && { status: last.status, discovered: last.discovered, changed: last.changed, unchanged: last.unchanged, errors: last.error_count }, events: events.length, moved: events.filter(event => event.before).length, off: off.length, yearly: yearly.length, places: places.length, spots: places.filter(place => place.at).length, kept, dropped: { ...dropped, ...refused }, translated, ai, sources: record, problems: [...failed, ...problems],
      districts: Object.fromEntries(Object.entries(Object.groupBy(events, event => event.district)).map(([id, list]) => [id, list.length])), citywide: events.filter(event => event.wide).length };
    files.set('/status.json', JSON.stringify(status));
    if (!options.dry) {
      await upload(files, path('out'), uploadOpts);
      if (!options.local) problems.push(...(await differs(files, origin, options.get)).map(line => '올린 뒤 다름: ' + line));
    }
    await write('status.json', status);
    tell(`행사 ${events.length} 장소 ${places.length} 새 번역 ${translated.texts}(남음 ${translated.left}) 파일 ${files.size}${failed.length ? '\n받지 못한 곳 ' + failed.join('\n받지 못한 곳 ') : ''}`);
    return problems;
  });

  const jobs = {
    collect: gathered,
    async publish() { await settled(); const ok = await publish(); await report(); return ok !== false; },
    /** 온전하지 않은 것만 이어서 한다. 온전하면 아무것도 하지 않는다. */
    async recover() {
      await settled(); await sleep(5000);
      let health = healthNow(store), resumed = false;
      if (!health.collect.ok) { tell('수집을 잇는다: ' + health.collect.message); await gathered(); resumed = true; health = healthNow(store); }
      if (resumed || !health.publish.ok) await publish();
      health = await report();
      return health.collect.ok && health.publish.ok;
    },
    async check() {
      await settled();
      const health = await report(), names = { collect: '수집', publish: '화면', search: '검색 점검', backup: '백업' }, bad = Object.entries(names).filter(([name]) => !health[name].ok).map(([name, said]) => `${said}: ${health[name].message}`);
      tell(bad.length ? bad.join('\n') : '모두 온전하다');
      if (bad.length && !options.dry) {
        const notify = options.sendAlert ?? sendAlert;
        await notify({ title: 'LocationQuest 자치구 소식', body: bad.join('\n').slice(0, 1000), dedupeKey: `districts-check-${today()}`, level: 'error' }, { tell });
        if (!process.env.LQ_SERVER_MODE && process.platform === 'darwin') {
          await new Promise(done => execFile('/usr/bin/osascript', ['-e', 'on run said', '-e', 'display notification (item 1 of said) with title "LocationQuest 자치구 소식"', '-e', 'end run', bad.join('\n').slice(0, 300)], done));
        }
      }
      return !bad.length;
    },
    search: async () => {
      const ok = await asJob('search', async () => {
        const root = join(path('out'), 'districts');
        let files = new Map();
        const names = await readdir(root, { recursive: true }).catch(() => []);
        for (const name of names) if (/\.(?:html|json|xml)$/u.test(name) && name !== 'status.json') files.set('/' + relative('.', name), await readFile(join(root, name), 'utf8'));
        if (!files.size) {
          const { events, off } = readEvents(store), places = readPlaces(store);
          const received = store.note('feed:OA-15486')?.day;
          if (!events.length && !places.length && !received) throw new Error('올린 화면이 없습니다');
          const builtDay = store.job.last('publish')?.day ?? store.lastRun('scheduled')?.day ?? today();
          const rows = await read('OA-15486.json', []);
          const yearly = yearlyOf(rows, builtDay, [...events, ...off]);
          const centres = centresOf(rows.map(eventOf).filter(event => !event.reason));
          const memory = store.note('memory') ?? {};
          files = build({ events, off, yearly, centres, places, memory, day: builtDay, received: received ?? builtDay, origin });
        }
        return [...searchFaults(files, origin), ...await differs(files, origin, options.get)].slice(0, 20);
      });
      await report();
      return ok;
    },
    async backup() {
      for (const wait of [...again, 0]) {
        const ok = await asJob('backup', async () => { const { file, rows } = await backup(store, path('backups'), today()); tell(`백업 ${file} · ${rows}행 대조`); });
        if (ok !== false || !wait) { await report(); return ok !== false; }
        await sleep(wait);
      }
    },
  };
  return { store, jobs, health: () => healthNow(store), close: () => store.close() };
}

if (import.meta.main ?? process.argv[1] === new URL(import.meta.url).pathname) {
  const [name, folder, ...rest] = process.argv.slice(2), after = flag => rest.includes(flag) ? rest[rest.indexOf(flag) + 1] : undefined;
  if (!folder || !['collect', 'publish', 'recover', 'check', 'search', 'backup'].includes(name)) throw new Error('할 일(collect, publish, recover, check, search, backup)과 보관 폴더를 적으세요');
  const only = after('--only')?.split(',').map(part => part.trim()).filter(Boolean);
  const desk = await open(folder, { manual: rest.includes('--manual'), dry: rest.includes('--no-upload'), local: after('--local'), most: after('--most') && Number(after('--most')), only: only?.length ? only : undefined });
  console.log(`${new Date().toISOString()} ${name}`);
  try { if (!await desk.jobs[name]()) process.exitCode = 1; } finally { desk.close(); }
}
