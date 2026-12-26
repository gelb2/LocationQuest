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

const known = facts => Object.fromEntries(Object.entries(facts).filter(([, value]) => value !== undefined));

/** 한 목록을 읽는다. `before`는 앞서 받은 결과라, 목록의 글이 그대로인 상세는 다시 받지 않는다. */
export async function readSource(source, page, before = {}, day = today()) {
  const [year, month] = day.split('-');
  source = { ...source, list: source.list.replaceAll('{year}', year).replaceAll('{month}', month) };
  const answer = await page(source.list);
  if (answer.failed) return { ...before, failed: answer.failed, checked: day };
  const rows = (source.json ? listedJson : listed)(answer.text, source).filter(row => row.title);
  if (!rows.length && source.empty) return { checked: day, fresh: day, rows: {}, dropped: {}, listed: 0, asked: 0 };
  if (!rows.length) return { ...before, failed: '목록이 비었거나 모양이 바뀜', checked: day };
  const had = before.rows ?? {}, dropped = {}, kept = {};
  const off = new Set(rows.filter(row => calledOff(row.title)).map(row => coreOf(row.title)));
  let asked = 0;
  for (const row of rows) {
    let title = titleOf(row.title);
    const seen = digest(row.title + '\n' + row.text.replace(/\s\d[\d,]*(?=\s|$)/gu, ''));
    if (had[row.id]?.seen === seen) { kept[row.id] = had[row.id]; continue; }
    const kind = kindOf(title, source.kind);
    let facts = factsOf(row.text, source.bare), from = 'list', note;
    if (off.has(coreOf(row.title))) facts = { reason: '취소되거나 미뤄짐' };
    else if (!kind) facts = { reason: '방문객이 갈 행사가 아님' };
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
    kept[row.id] = { seen, title, kind, address: row.address, from, ...known(facts), ...(note && { note }) };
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
