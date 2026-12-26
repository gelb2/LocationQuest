// 정본: [자치구 소식 받기](../../../../SOURCE-PIPELINE-CANON.md#자치구-소식-받기)
// 서울 25개 구의 문화재단과 구청 목록을 받아 사실만 남긴다: node collect.mjs <보관 파일> [구 …]
import { createHash } from 'node:crypto';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { calledOff, coreOf, factsOf, kindOf, titleOf } from './facts.mjs';
import { reader } from './fetch.mjs';
import { listed, listedJson, plain, wholeTitle } from './page.mjs';
import config from './sources.json' with { type: 'json' };

const most = 12, together = 8;
const digest = text => createHash('sha256').update(text).digest('hex').slice(0, 16);
export const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', dateStyle: 'short' }).format(new Date());

/** 상세 글에서 본문만 남긴다. 제목이 처음 나온 뒤부터가 본문이다. */
function body(html, title) {
  const text = plain(html).replaceAll('\n', ' '), key = title.replace(/\s*(?:…|\.\.\.).*$/u, '').slice(0, 24);
  const at = key ? text.lastIndexOf(key, text.length * 0.8) : -1, first = key ? text.indexOf(key, 400) : -1;
  const from = first >= 0 ? first : at;
  return from < 0 ? '' : text.slice(from, from + 6000);
}

const compact = text => text.replace(/[^\p{L}\p{N}]/gu, '');
const holds = (text, title) => compact(text).includes(compact(title.replace(/\s*(?:…|\.\.\.).*$/u, '')).slice(0, 24));
const daysFrom = (from, to) => Math.round((Date.parse(to) - Date.parse(from ?? '2000-01-01')) / 86_400_000);
const word = title => /취소/u.test(title) ? 'cancelled' : 'postponed';

/** 싣고 있는 행사의 글을 다시 읽는다. 글이 없어졌으면 null, 읽지 못했으면 앞서 받은 것에 까닭만 적는다. */
async function again(old, page, day) {
  const detail = await page(old.address);
  if (/^HTTP 4(?:04|10)$|^다른 누리집/u.test(detail.failed ?? '')) return null;
  if (detail.failed) return { ...old, note: detail.failed };
  if (!holds(plain(detail.text), old.title)) return null;
  const { note, ...row } = old, called = plain(detail.text).split('\n').find(line => line.length < 160 && calledOff(line) && holds(line, old.title));
  if (called) return { ...row, read: day, off: word(called), offBy: 'title' };
  const more = old.from === 'detail' ? factsOf(body(detail.text, old.title)) : {};
  return { ...row, read: day, ...(more.start && { start: more.start, end: more.end }) };
}

const known = facts => Object.fromEntries(Object.entries(facts).filter(([, value]) => value !== undefined));

/** 한 목록을 읽는다. `before`는 앞서 받은 결과라, 목록의 글이 그대로인 상세는 다시 받지 않는다. */
export async function readSource(source, page, before = {}, day = today()) {
  const [year, month] = day.split('-');
  source = { ...source, list: source.list.replaceAll('{year}', year).replaceAll('{month}', month) };
  const answer = await page(source.list);
  if (answer.failed) return { ...before, failed: answer.failed, checked: day };
  const rows = (source.json ? listedJson : listed)(answer.text, source).filter(row => row.title);
  if (!rows.length && !source.empty) return { ...before, failed: '목록이 비었거나 모양이 바뀜', checked: day };
  const had = before.rows ?? {}, dropped = {}, kept = {};
  // 목록은 새 글이 위다. 취소 글보다 위에 있는 같은 이름의 글은 다시 연다고 알리는 글이라 취소로 보지 않는다.
  const notices = rows.map((row, at) => ({ at, core: coreOf(row.title), title: row.title })).filter(({ core, title }) => calledOff(title) && core.length >= 4);
  let asked = 0;
  for (const [at, row] of rows.entries()) {
    let title = titleOf(row.title);
    const seen = digest(row.title + '\n' + row.text.replace(/\s\d[\d,]*(?=\s|$)/gu, ''));
    const old = had[row.id], own = calledOff(row.title), notice = own ? row : notices.find(one => one.at < at && one.core === coreOf(row.title));
    if (notice) {
      dropped['취소되거나 미뤄짐'] = (dropped['취소되거나 미뤄짐'] ?? 0) + 1;
      kept[row.id] = old?.start ? { ...old, seen, off: word(notice.title), offBy: own ? 'title' : 'notice' } : { seen, title, address: row.address, from: 'list', reason: '취소되거나 미뤄짐' };
      continue;
    }
    if (old?.seen === seen) { kept[row.id] = old; continue; }
    const kind = kindOf(title, source.kind);
    let facts = factsOf(row.text, source.bare), from = 'list', note;
    if (!kind) facts = { reason: '방문객이 갈 행사가 아님' };
    else if (source.detail !== false && (!facts.start || !facts.place)) {
      if (asked >= most) { dropped['다음 날 받음'] = (dropped['다음 날 받음'] ?? 0) + 1; continue; }
      asked++;
      const detail = await page(row.address);
      if (detail.failed) note = detail.failed;
      else {
        const more = factsOf(body(detail.text, row.title));
        // 목록의 기간은 등록일이 아니라 이름표가 붙은 값이라 상세보다 앞선다.
        facts = facts.start ? { ...more, ...known(facts) } : { ...known(facts), ...more };
        if (facts.start) delete facts.reason;
        title = titleOf(wholeTitle(detail.text, row.title));
        from = 'detail';
      }
    }
    if (source.prefix && facts.place) facts.place = `${source.prefix} ${facts.place}`;
    if (facts.reason) dropped[facts.reason] = (dropped[facts.reason] ?? 0) + 1;
    kept[row.id] = { seen, title, kind, address: row.address, from, ...known(facts), ...(from === 'detail' && { read: day }), ...(note && { note }) };
    // 취소 글이 목록에서 밀려난 뒤에도 날짜가 그대로면 취소된 행사다.
    if (old?.offBy === 'notice' && old.start === facts.start && old.end === facts.end) Object.assign(kept[row.id], { off: old.off, offBy: 'notice' });
  }
  // 목록에 없는 행사는 뒤쪽으로 밀렸거나 지워진 것이다. 글이 남아 있으면 끝나는 날까지 싣는다. 상세에서 날짜를 읽은 행사는 이레마다 다시 읽는다.
  const here = address => { try { return new URL(address).origin === new URL(source.list).origin; } catch { return false; } };
  for (const [id, old] of Object.entries(had)) {
    if (!old.start || old.end < day) continue;
    const pushed = !kept[id];
    if (!pushed && !(kept[id] === old && !old.off && old.from === 'detail' && daysFrom(old.read, day) >= 7)) continue;
    if (asked >= most) { kept[id] ??= old; continue; }
    const now = here(old.address) ? (asked++, await again(old, page, day)) : null;
    if (now) kept[id] = now;
    else { delete kept[id]; dropped['원천에서 사라짐'] = (dropped['원천에서 사라짐'] ?? 0) + 1; }
  }
  return { checked: day, fresh: day, rows: kept, dropped, listed: rows.length, asked };
}

export async function collect(file, only = []) {
  const old = JSON.parse(await readFile(file, 'utf8').catch(() => '{}')), sources = { ...old.sources }, readers = new Map();
  const jobs = Map.groupBy(config.districts.filter(({ id }) => !only.length || only.includes(id)).flatMap(gu => gu.sources), source => new URL(source.list).origin);
  const queue = [...jobs];
  await Promise.all(Array.from({ length: together }, async () => {
    for (let next; (next = queue.shift());) {
      const [origin, list] = next, visit = readers.get(origin) ?? reader(origin);
      readers.set(origin, visit);
      for (const source of list) {
        sources[source.id] = await readSource(source, visit.page, sources[source.id]);
        const { failed, listed: count = 0, asked = 0, rows = {} } = sources[source.id];
        console.log(source.id.padEnd(20), failed ?? `목록 ${count} · 상세 ${asked} · 날짜 확인 ${Object.values(rows).filter(row => row.start).length}`);
      }
    }
  }));
  const text = JSON.stringify({ sources: Object.fromEntries(Object.entries(sources).sort()) }, null, 1);
  await writeFile(file + '.part', text); await rename(file + '.part', file);
  const asked = [...readers.values()].reduce((sum, visit) => sum + visit.count, 0);
  console.log('요청', asked);
  return { sources, asked };
}

if (import.meta.main ?? process.argv[1] === new URL(import.meta.url).pathname) await collect(process.argv[2], process.argv.slice(3));
