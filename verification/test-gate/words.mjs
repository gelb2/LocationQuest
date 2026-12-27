// 정본: [검증 범위](../../PRD.md#검증-범위)
// 사용자가 준 글과 게임의 한국어 글을 줄마다 견준다. 한 글자라도 다르거나 빠지면 실패다. 봐주는 목록은 없다(사용자 지시 2026-12-27).
//   node words.mjs <작업 사본> [기록할.json] [운영판의 작업 사본]
// 원문은 공개 저장소에 두지 않는다. 자료 폴더의 originals/said.jsonl(사용자가 친 말과 붙여 넣은 글)과 originals/files.json(사용자가 자리를 알려 준 파일)에서 읽고, 화면에는 셈과 자리만 적는다.
// 사용자가 시킨 변경만 같은 글로 본다. 우리말을 다른 우리말로 바꾼 것은 모두 실패다.
//   낱말: originals/edits.json에 그 말의 번호와 함께 적은 것(그 말에 실제로 있어야 한다). 뒤에 준 글이 앞의 글을 이긴다.
//   영어: "국문 영어 혼합된 건 원하지 않는다"(2026-12-23)에 따라 영어 낱말 자리만 우리말로 바꾼 것. 둘레의 우리말, 숫자, 기호는 그대로여야 한다. 바꾼 짝을 모두 적어 감독이 읽게 한다.
//         바로 앞 우리말의 뜻풀이인 괄호 영어를 지운 것도 같다(감독 결정 2026-12-27). 예: 환각(HALLUCINATION) → 환각.
//   기호: 가림 글자 ㅁ은 ■, 붙여 넣을 때의 백틱과 바깥 따옴표·대괄호는 글이 아니다.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { dataFolder } from './data.mjs';
import { elsewhere } from './rules.mjs';

const squeeze = s => s.replace(/\s+/g, '');
/** 줄 머리의 기호와 말한 이의 이름은 게임이 따로 둔다. 글 안의 글자는 하나도 빼지 않는다. */
export const bare = s => {
  let t = squeeze(s).replaceAll('ㅁ', '■').replace(/\{[A-Z_]+\}/g, '{}').replace(/^own\('(.*)'\),?$/, '$1').replace(/^[>\-*]+/, '');
  if ((t.match(/["“”]/g) ?? []).length % 2) t = t.replace(/^["“]|["”]$/, ''); // 여러 줄에 걸친 바깥 따옴표의 한쪽
  return t.replace(/^\[\{\}\](?=.)/, '').replace(/^\[([^\][]+)\]:?(?=.)/, '$1:').replace(/^\[([^\][]+)\]$/, '$1').replace(/^(user|sys|self):/i, '');
};
/** 원문의 영어 낱말 자리만 비워 둔 틀. 자리마다 숫자는 남아 있어야 한다. 영어가 없거나 우리말이 너무 적으면 틀을 만들지 않는다. */
export function mould(given, gloss = true) {
  const text = given.replace(/^[>\s]*(USER|SYS|SELF)\s*:/i, '').replace(/^\s*\[([^\][]+)\]\s*$/, '$1').replace(/\{[A-Z_]+\}/g, '{}');
  const word = String.raw`[A-Za-z0-9_./+\-]*[A-Za-z][A-Za-z0-9_./+\-]*`, holes = [], parts = [];
  let from = 0;
  for (const m of text.matchAll(new RegExp(`(?:[0-9][0-9,.]*\\s+)?${word}(?:\\s+${word})*`, 'g'))) { parts.push(text.slice(from, m.index)); holes.push(m[0]); from = m.index + m[0].length; }
  parts.push(text.slice(from));
  const fixed = parts.map((s, i) => i ? squeeze(s) : bare(s));
  if (!holes.length || fixed.join('').replace(/[^가-힣]/g, '').length < 2) return null;
  const pattern = new RegExp('^' + fixed.map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.{1,40}?)') + '$'), digits = s => s.replace(/\D/g, '');
  const same = key => { const m = pattern.exec(key); return m && holes.every((h, i) => digits(h.replace(/zero/gi, '0')) === digits(m[i + 1])) ? holes.map((h, i) => [h, m[i + 1]]) : null; };
  const glosses = /(?<=[가-힣]\s*)\([A-Za-z0-9 ._+\-]*[A-Za-z][A-Za-z0-9 ._+\-]*\)/g, dropped = text.match(glosses);
  if (!gloss || !dropped) return same;
  const plain = text.replace(glosses, ''), without = mould(plain, false) ?? (key => key === bare(plain) ? [] : null);
  return key => { const swaps = same(key) ?? without(key); return swaps && (swaps.length === holes.length ? swaps : [...swaps, ...dropped.map(d => [d, '지움'])]); };
}
const korean = s => /[가-힣]/.test(s);
export function literals(line) {
  return [...line.matchAll(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/g)].map(m => (m[1] ?? m[2]).replace(/\\n/g, ' ').replace(/\\(.)/g, '$1')).filter(s => korean(s) && squeeze(s).length > 3);
}
/** 붙여 넣은 글에서 게임에 들어갈 줄. 코드로 준 것은 따옴표 안을, 글로 준 것은 줄 전체를 본다. `sure`면 비슷한 줄이 게임에 없어도 빠진 것으로 센다. */
export function linesOf(text) {
  const found = [];
  for (const [at, line] of text.split('\n').entries()) {
    const t = line.trim(), code = /^(['"[{]|text:|channel:|own\(|"(text|channel)")/.test(t) ? literals(t) : [];
    if (code.length) for (const s of code) found.push({ at, text: s, sure: /^(>|\[)/.test(s) || /text|channel/.test(t.slice(0, 10)) || t.startsWith("['") });
    else if (korean(t)) { const s = t.replace(/^\d+\)\s*/, '').replace(/^\[[A-Z]{3}\]\s*/, '').replace(/^- /, ''); const ticked = [...s.matchAll(/`([^`]+)`/g)].map(m => m[1]).filter(x => korean(x) && squeeze(x).length > 7), shell = s.replace(/^\{(.*)\}$/, '$1').replace(/^["“](.*)["”]$/, '$1'); for (const text of ticked.length ? ticked : [shell]) found.push({ at, text, sure: t.startsWith('>') || /^\[[A-Z]{3}\] /.test(t) }); }
  }
  return found.filter(({ text: s }) => bare(s).length > 3);
}
const walk = (value, at, out) => {
  if (typeof value === 'string') for (const [i, line] of value.split('\n').entries()) out.push([at + (i ? '#' + i : ''), line]);
  else if (value && typeof value === 'object') {
    if (typeof value.channel === 'string' && typeof value.text === 'string') out.push([at, value.channel + ':' + value.text]);
    if (Array.isArray(value) && value.length === 2 && value.every(v => typeof v === 'string')) out.push([at, value.join(':')]);
    for (const [key, v] of Object.entries(value)) walk(v, at ? at + '.' + key : key, out);
  }
  return out;
};
export async function gameLines(root) {
  const { argos } = await import(pathToFileURL(join(root, 'game-map/src/shared/copy/ko.js')).href), zero = JSON.parse(readFileSync(join(root, 'game-map/src/battle/argos/zero-day.json'), 'utf8'));
  return [...walk(argos, 'argos', []), ...walk(zero, 'zero-day', [])].filter(([at, s]) => !elsewhere(at.replace(/\.hongdae_daeheung/g, '')) && korean(s)).map(([at, s]) => ({ at, text: s, key: bare(s) }));
}
const grams = s => { const g = new Set(); for (let i = 0; i < s.length - 1; i++) g.add(s.slice(i, i + 2)); return g; };
function matcher(lines) {
  const keys = new Set(lines.map(l => l.key)), all = lines.map(l => l.key).join('\u0001'), pairs = lines.map(l => [l, grams(l.key)]), hangul = s => s.replace(/[^가-힣]/g, ''), spoken = lines.map(l => [l, grams(hangul(l.key))]);
  const closest = (key, among) => { const g = grams(key); let best = { score: 0 }; for (const [line, h] of among) { let n = 0; for (const x of g) if (h.has(x)) n++; const score = 2 * n / (g.size + h.size); if (score > best.score) best = { score, line }; } return best; };
  return { has: key => keys.has(key) || all.includes(key), near: key => closest(key, pairs), place: key => hangul(key).length > 5 ? closest(hangul(key), spoken) : { score: 0 } };
}

/** 사용자의 글마다 같은 줄, 다른 줄, 빠진 줄. */
export function compareWords(given, lines) {
  const game = matcher(lines), rows = [], english = new Map(); let same = 0, turned = 0;
  for (const source of given) {
    const mine = source.lines.map(line => {
      const key = bare(line.text); if (game.has(key)) return { ...line, key, has: true };
      const fits = mould(line.text); for (const l of fits ? lines : []) { const swaps = fits(l.key); if (swaps) return { ...line, key, has: true, swaps, where: l.at }; }
      const near = game.near(key), halves = key.split('...').filter(Boolean); if (!line.sure && halves.length > 1 && lines.some(l => halves.every(h => l.key.includes(h)))) return { ...line, key, has: true }; // 지시문이 가운데를 '...'로 줄인 것
      return !line.sure && near.score >= .55 && key.includes(near.line.key) ? { ...line, key, has: true } : { ...line, key, near }; // 시키는 말 안에 게임의 줄이 통째로 들어 있는 것
    });
    // 게임에 들어간 글인지는 그 글의 다른 줄로 안다. 셋도 맞거나 비슷하지 않으면 게임의 글이 아니라 지시나 대화다.
    if (!source.whole && mine.filter(l => l.has || l.near.score >= .7).length < 3) continue;
    for (const l of mine) if (l.swaps) { turned++; for (const [from, to] of l.swaps) if (squeeze(from) !== to) english.set(squeeze(from) + ' → ' + to, l.where); } else if (l.has) same++; else if (source.whole || l.sure || l.near.score >= .55) {
      const place = l.near.score >= .55 ? l.near : game.place(l.key), found = place.score >= .55;
      rows.push({ source: source.id, given: source.at, line: l.at + 1, kind: found ? '다름' : '빠짐', where: found ? place.line.at : null, original: l.text, game: found ? place.line.text : null, key: l.key });
    }
  }
  // 같은 자리에 뒤에 준 글이 그대로 들어 있으면 앞의 글은 사용자가 바꾼 것이다.
  const when = (at, line) => at + '#' + String(line).padStart(6, '0'), later = new Map(); for (const source of given) for (const { text, at } of source.lines) { const key = bare(text), now = when(source.at, at); if (!later.has(key) || later.get(key) < now) later.set(key, now); }
  const text = new Map(lines.map(l => [l.at, l.key]));
  const replaced = (key, given) => [...later].some(([given2, at]) => at > given && key.endsWith(given2) && given2.length > key.length * .7);
  const kept = rows.filter(r => !(r.where && (replaced(text.get(r.where), when(r.given, r.line)) || rows.some(o => o.where === r.where && o.given > r.given)))), other = r => /daeheung/.test(r.where ?? '') || /대흥|DAEHEUNG/i.test(r.original);
  return { same, turned, english: [...english].map(([pair, where]) => ({ pair, where })), rows: kept.filter(r => !other(r)), aside: kept.filter(other) };
}
export function givenTexts(folder) {
  const said = readFileSync(join(folder, 'originals/said.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(r => !/^<(agent|cross-session)-message|^\[LocationQuest|^<command/.test(r.text));
  const read = name => existsSync(join(folder, 'originals', name)) ? JSON.parse(readFileSync(join(folder, 'originals', name), 'utf8')) : [], edits = read('edits.json');
  const heard = id => said.find(r => r.id === id) ?? (() => { throw new Error(`사용자가 한 말에 없는 번호: ${id}`); })();
  const edit = (s, at) => edits.reduce((s, e) => heard(e.said).at >= at ? s.replaceAll(e.from, e.to) : s, s);
  for (const e of edits) if (!heard(e.said).text.includes(e.from) || !heard(e.said).text.includes(e.to)) throw new Error(`${e.said}에서 사용자가 말하지 않은 고침`);
  return [...said.filter(r => !elsewhere(r.text.includes('대흥동 노드 분리') ? 'daeheung' : '')).map(r => ({ id: r.id, at: r.at, lines: linesOf(edit(r.text, r.at)) })),
    ...read('files.json').map(f => { if (!heard(f.said).text.includes(f.path)) throw new Error(`사용자가 알려 준 파일이 아님: ${f.said}`); const at = heard(f.said).at; return { id: f.said, at, whole: true, lines: readFileSync(f.path, 'utf8').split('\n').map((s, i) => ({ at: i, text: s, sure: true })).filter(l => korean(l.text) && !(l.at < (f.from ?? 1) - 1)) }; })];
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [root, out, production] = process.argv.slice(2), given = givenTexts(dataFolder()), { same, turned, english, rows, aside } = compareWords(given, await gameLines(resolve(root)));
  const before = production && new Set(compareWords(given, await gameLines(resolve(production))).rows.map(r => r.key + r.game));
  for (const r of rows) { r.production = before ? before.has(r.key + r.game) : null; delete r.key; }
  if (out) writeFileSync(out, JSON.stringify({ same, turned, english, rows, aside }, null, 1));
  const by = {}; for (const r of rows) { const k = `${r.source} ${r.given.slice(0, 10)} ${r.kind}${r.production === false ? ' (운영판에 없던 것)' : ''}`; by[k] = (by[k] ?? 0) + 1; }
  console.log(`원문과 같은 줄 ${same}, 영어 낱말만 우리말로 바꾼 줄 ${turned}(바꾼 짝 ${english.length}), 다르거나 빠진 줄 ${rows.length}${before ? `, 그 가운데 운영판에 없던 것 ${rows.filter(r => !r.production).length}` : ''}`);
  for (const [k, n] of Object.entries(by)) console.log(' ', k, n);
  process.exit(rows.length ? 1 : 0);
}
