// 정본: [방문 통계](../OPERATOR-SECURITY-CANON.md#방문-통계)
// 방문 통계 화면과 공개 API에서 읽은 값을 판정한다. 브라우저와 서버는 check-live-visits.mjs 가 다룬다.

import { snapshotKeys, validSnapshot } from '../src/shared/server/visits/snapshot.mjs';

const sum = values => values.reduce((total, value) => total + value, 0);
const day = (at, back = 0) => new Date(at + 9 * 3_600_000 - back * 86_400_000).toISOString().slice(0, 10);
export const seoulDays = (at, count) => Array.from({ length: count }, (_, i) => day(at, i));

/** 화면에서 그대로 부른다. 숫자의 쉼표와 단위를 뺀다. 표는 새 날짜가 먼저다. */
export function readScreen(root) {
  const number = node => Number(node.textContent.replace(/[^\d]/gu, ''));
  const tiles = [...root.querySelectorAll('.visit-tiles li strong')].map(number);
  if (tiles.length !== 5) return;
  const shares = [...root.querySelectorAll('.visit-three > section')].map(part => [...part.querySelectorAll('strong')].map(number));
  const [driver, name, heavy] = [...root.querySelector('.visit-pair section table').querySelectorAll('td')].map(number);
  const rows = [...root.querySelectorAll('.visit-table tbody tr')].map(row => {
    const [opens, browsers, players, explore, battle, often] = [...row.querySelectorAll('td')].map(number);
    return { day: row.querySelector('th').textContent, opens, browsers, players, explore, battle, heavy: often };
  });
  return { dau: tiles[0], wau: tiles[1], mau: tiles[2], opens: tiles[3], browsers: tiles[4], shares, driver, name, heavy, days: rows };
}

/** 한 기간의 화면에서 맞지 않는 값. `count` 는 기간의 날 수다. */
export function wrongCounts(report, count, at) {
  const wrong = [], must = (right, text) => { if (!right) wrong.push(`최근 ${count}일: ${text}`); };
  const { days, dau, wau, mau } = report, of = key => days.map(row => row[key]);
  must(JSON.stringify(of('day')) === JSON.stringify(seoulDays(at, count)), `날짜가 한국 시간 ${day(at)}부터 하루씩 거슬러 ${count}줄이 아니다(${of('day')[0]}부터 ${days.length}줄)`);
  if (wrong.length) return wrong;
  must(report.opens === sum(of('opens')), `방문 ${report.opens}이 날짜별 합 ${sum(of('opens'))}과 다르다`);
  must(report.heavy === sum(of('heavy')), `50번 이상 연 브라우저 ${report.heavy}가 날짜별 합 ${sum(of('heavy'))}과 다르다`);
  must(report.browsers <= sum(of('browsers')) && report.browsers >= Math.max(...of('browsers')), `순 브라우저 ${report.browsers}가 하루의 가장 큰 값보다 작거나 날짜별 합보다 크다`);
  for (const [i, name] of ['기기', '유입', '국가'].entries()) must(sum(report.shares[i]) === report.opens, `${name}별 합 ${sum(report.shares[i])}이 방문 ${report.opens}과 다르다`);
  for (const row of days) {
    must(row.players <= row.browsers && row.players <= row.explore + row.battle, `${row.day}에 모드에 들어간 브라우저 ${row.players}가 순 브라우저나 모드에 들어간 횟수보다 많다`);
    must(row.heavy * 50 <= row.opens, `${row.day}에 50번 이상 연 브라우저 ${row.heavy}개의 방문이 그날 방문 ${row.opens}보다 많다`);
  }
  must(dau === days[0].players, `DAU ${dau}가 오늘 줄의 ${days[0].players}와 다르다`);
  must(dau <= wau && wau <= mau, `DAU ${dau}, WAU ${wau}, MAU ${mau}의 크기 차례가 맞지 않는다`);
  for (const [name, value, length] of [['WAU', wau, 7], ['MAU', mau, 30]]) if (count >= length) {
    const players = of('players').slice(0, length);
    must(value >= Math.max(...players) && value <= sum(players), `${name} ${value}가 하루의 가장 큰 값보다 작거나 날짜별 합보다 크다`);
  }
  return wrong;
}

/** 지난 날의 값은 어느 기간으로 열어도 같다. 오늘은 계산한 시각이 달라 견주지 않는다. */
export function wrongBetween(reports) {
  const known = new Map(), wrong = [];
  for (const [count, { days }] of reports) for (const row of days.slice(1)) {
    const text = JSON.stringify(row);
    if ((known.get(row.day) ?? text) !== text) wrong.push(`${row.day}의 값이 최근 ${count}일 화면에서 다르다`);
    known.set(row.day, text);
  }
  return wrong;
}

/** 검사 창이 첫 화면을 한 번 열고 일반모드에 들어간 뒤 늘어야 하는 값. 다른 방문이 함께 들어오므로 그 이상이면 맞다. */
export function missedVisit(before, after) {
  return [['opens', '방문'], ['browsers', '순 브라우저'], ['players', '모드에 들어간 브라우저'], ['explore', '일반모드에 들어간 횟수']]
    .filter(([key]) => after.days[0][key] < before.days[0][key] + 1).map(([key, name]) => `오늘의 ${name}가 ${before.days[0][key]}에서 늘지 않았다`);
}

const signal = { id: /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u, step: /^(open|explore|battle)$/u, device: /^(phone|tablet|desktop)$/u, source: /^(direct|search|social|internal|other)$/u, auto: /^(true|false)$/u };
/** 지도가 보내는 신호에 정한 칸만 있는지 본다. */
export function wrongSignal(text) {
  const sent = JSON.parse(text);
  const extra = snapshotKeys.some(key => key in sent);
  if (extra && !validSnapshot(sent)) return ['방문별 누적값의 형식이나 범위가 맞지 않는다'];
  return Object.entries(sent).filter(([key, value]) => !snapshotKeys.includes(key) && !signal[key]?.test(String(value))).map(([key]) => `방문 신호의 ${key} 칸이 정한 값이 아니다`)
    .concat(Object.keys(signal).filter(key => !(key in sent)).map(key => `방문 신호에 ${key} 칸이 없다`));
}

const banned = [['접속 주소(IPv4)', /(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\d.])/u], ['접속 주소(IPv6)', /(?<![\w:])(?:[0-9a-f]{1,4}:){4,7}[0-9a-f]{1,4}(?![\w:])/iu],
  ['브라우저 이름 전체', /Mozilla\/\d/u], ['브라우저의 무작위 번호', /\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/iu], ['브라우저 번호의 해시', /(?<![0-9a-z])[0-9a-f]{32}(?![0-9a-z])/iu], ['위치', /(?<![\d.])(?:3[3-9]|12[4-9]|13[01])\.\d{4,}/u]];
/** 저장하지 않기로 한 값의 이름. 찾은 값은 돌려주지 않는다. */
export const bannedValues = text => banned.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string';
const names = value => Array.isArray(value) && value.every(text);
const rows = value => Array.isArray(value) && value.every(record);
const legs = value => record(value) && Object.values(value).every(metres => Array.isArray(metres) && metres.every(Number.isFinite));

// 지도 코스 조절 정본에 따라 공개 파일에 실제로 실리는 칸만 검사한다.
const fields = {
  argos: { origin: text, autoPlan: text, autoSeconds: Number.isInteger, plans: record, waves: rows,
    places: rows, courses: rows, hidden: names, legs },
  tours: { tours: rows, removed: names },
  sights: { events: rows, places: rows },
};

/** 게임이 읽는 코스 파일의 판본과 값의 형식을 확인한다. 비어 있거나 오래된 발행본은 선택 칸이 없어도 된다. */
export function wrongCourse(name, body) {
  if (!Object.hasOwn(fields, name)) return [`${name}: 모르는 코스다`];
  const wrong = [], content = body?.content, allowed = fields[name];
  if (!record(body) || body.v !== 1 || !Number.isSafeInteger(body.revision) || body.revision < 0 || !record(content)) {
    wrong.push('판본과 값이 없다');
  }
  if (record(body)) for (const key of Object.keys(body)) {
    if (!['v', 'revision', 'content'].includes(key)) wrong.push(`모르는 칸 ${key}이 있다`);
  }
  if (record(content)) for (const [key, value] of Object.entries(content)) {
    if (!Object.hasOwn(allowed, key)) wrong.push(`모르는 칸 ${key}이 있다`);
    else if (!allowed[key](value)) wrong.push(`${key} 칸의 형식이 다르다`);
  }
  return wrong.map(message => `${name}: ${message}`);
}
