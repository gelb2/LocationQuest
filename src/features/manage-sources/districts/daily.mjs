// 정본: [자치구 소식 받기](../../../../SOURCE-PIPELINE-CANON.md#자치구-소식-받기)
// 하루 한 번: 받기 → 합치기 → 번역 → 화면 → 올리기. `node daily.mjs <보관 폴더> [--no-upload] [--local <저장소 폴더>]`
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { collect } from './collect.mjs';
import { follow } from './changes.mjs';
import { gather } from './gather.mjs';
import { build, eventTongues, placeTongues } from './pages.mjs';
import { differs, upload } from './publish.mjs';
import { searchFaults } from './search.mjs';
import { placesOf, sheet } from './seoul-open.mjs';
import { translate } from './tongues.mjs';

export const origin = 'https://locationquest.rainmaker8492.workers.dev';
/** 하루에 옮기는 글의 한도. 한 번에 40개씩 물으므로 하루 다섯 번까지 부른다. */
export const mostTexts = 200;
const koreanDay = now => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', dateStyle: 'short' }).format(now);

/** 안내 글 가운데 옮길 것. 주소와 글자가 없는 칸은 빼고, 화면에 싣지 않을 긴 글도 뺀다. */
export const placeTexts = places => places.flatMap(place => [place.hours.en, place.closed.en, place.way.en]).filter(text => text && text.length < 400 && /[A-Za-z]{3}/u.test(text));

/** 하루치 번역. 공식 영어·일본어 이름이 있는 행사는 독일어만 옮긴다. 행사가 먼저고 한도가 남으면 안내 글을 옮긴다. 한도에 닿거나 부르지 못하면 기억에 넣지 않아, 화면은 원문을 보이고 다음 날 다시 옮긴다. */
export async function translateDay({ events, places, memory, most = mostTexts, tell, askApp }) {
  const total = { calls: 0, texts: 0, input: 0, output: 0, asked: 0, failed: 0, left: 0, bad: {} };
  const official = events.filter(event => event.names?.en), named = event => event.names?.en && event.names.ja;
  for (const [texts, wanted] of [[events.flatMap(event => [!named(event) && event.title, event.place]).filter(Boolean), eventTongues], [[...official.map(event => event.names.en), ...placeTexts(places)], placeTongues]]) {
    const done = await translate(texts, wanted, memory, { most: most - total.asked, tell, askApp });
    for (const key of ['calls', 'texts', 'input', 'output', 'asked', 'failed', 'left']) total[key] += done[key] ?? 0;
    for (const [why, count] of Object.entries(done.bad)) total.bad[why] = (total.bad[why] ?? 0) + count;
  }
  return total;
}

async function daily(folder, options) {
  const path = name => join(folder, name), read = async (name, none) => JSON.parse(await readFile(path(name), 'utf8').catch(() => JSON.stringify(none)));
  const write = async (name, value) => { await writeFile(path(name + '.part'), JSON.stringify(value)); await rename(path(name + '.part'), path(name)); };
  await mkdir(folder, { recursive: true });
  const day = koreanDay(new Date()), last = await read('status.json', {}), problems = [];
  /** 서울시 자료 하나. 받지 못하면 앞서 받은 것을 쓴다. */
  const open = async (id, least) => {
    try { const rows = await sheet(id, least); await write(id + '.json', rows); return rows; }
    catch (error) { problems.push(`${id}: ${error.message}`); return read(id + '.json', []); }
  };
  const [{ asked }, rows, bookings, sight, nature, culture] = await Promise.all([collect(path('sources.json')),
    open('OA-15486', 1000), open('OA-2269', 100), open('OA-21050', 200), open('OA-21051', 100), open('OA-21052', 100)]);
  const received = problems.some(problem => problem.startsWith('OA-15486')) ? last.received : day;
  if (!received || !rows.length || !sight.length) throw new Error('서울시 자료를 한 번도 받지 못했습니다: ' + problems.join(', '));
  const state = await read('sources.json', {}), { events: found, off, dropped } = gather(state, rows, day, { bookings }), { events, past } = follow(found, await read('past.json', {}), day), places = placesOf({ sight, nature, culture });
  const memory = await read('memory.json', {}), translated = await translateDay({ events: [...events, ...off], places, memory, most: options.most, tell: line => console.log(line) });
  await write('memory.json', memory); await write('past.json', past);
  if (translated.failed) problems.push(`번역 호출 ${translated.failed}번 실패. 남은 글은 원문으로 보이고 다음 날 다시 옮깁니다`);
  const files = build({ events, off, places, memory, day, received, origin });
  problems.push(...searchFaults(files, origin).slice(0, 5).map(line => '검색 정보: ' + line));
  const sources = Object.fromEntries(Object.entries(state.sources).map(([id, { fresh, checked, failed, listed, rows: kept = {} }]) => [id, { fresh, checked, failed, listed, open: Object.values(kept).filter(row => row.start && row.end >= day).length }]));
  const status = { ran: new Date().toISOString(), received, asked, events: events.length, moved: events.filter(event => event.before).length, off: off.length, places: places.length, dropped, translated, sources, problems,
    districts: Object.fromEntries(Object.entries(Object.groupBy(events, event => event.district)).map(([id, list]) => [id, list.length])), citywide: events.filter(event => event.wide).length };
  files.set('/status.json', JSON.stringify(status));
  if (!options.dry) {
    await upload(files, path('out'), options.local ? { where: ['--local', '--persist-to', options.local] } : {});
    if (!options.local) problems.push(...(await differs(files, origin)).map(line => '올린 뒤 다름: ' + line));
  }
  await write('status.json', status);
  console.log(`행사 ${events.length} 장소 ${places.length} 새 번역 ${translated.texts}(남음 ${translated.left}) 파일 ${files.size}${problems.length ? '\n문제 ' + problems.join('\n문제 ') : ''}`);
  if (problems.length) process.exitCode = 1;
}

if (import.meta.main ?? process.argv[1] === new URL(import.meta.url).pathname) {
  const [folder, ...rest] = process.argv.slice(2), after = name => rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined;
  if (!folder) throw new Error('보관 폴더를 적으세요');
  await daily(folder, { dry: rest.includes('--no-upload'), local: after('--local'), most: after('--most') && Number(after('--most')) });
}
