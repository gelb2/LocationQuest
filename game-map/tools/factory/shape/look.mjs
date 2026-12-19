#!/usr/bin/env node
// 외벽과 지붕의 겉모습 검사: 정해진 설정이 한 재료·한 색에 쏠리지 않았는지, 옆집과 같은 외벽인지, 지붕색이 항공 사진과 다른지 세고 저절로 고친다.
//   node look.mjs --tiles=<조각,…> [--check <지도의 buildings 폴더>] [--write <장부>]
// 검사 → 고침 → 검사를 최대 세 번 한다. 고치는 것은 근거 없이 나눈 건물뿐이다. OSM 벽 재료(1), 대장의 외벽 낱말(2), 한옥, 같은 단지 아파트는 그대로 둔다.
// --check는 고치지 않고 이미 지도에 실린 설정을 잰다.
//   brick  대장의 구조가 벽돌인 저층 건물 가운데 벽돌 외벽의 비율이 사진에서 센 비율보다 낮다(조각과 주택·상가마다)
//   pale   저층 건물의 흰색·베이지·밝은 회색 외벽이 사진에서 센 비율의 위쪽 한계(95%)를 넘는다(조각마다)
//   next   가장 가까운 건물(30m 안)과 외벽 번호가 같다
//   roof   항공 사진에서 잰 지붕색과 지도의 지붕색이 크게 다르다
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { hashId } from '../../../src/mapped/spatial.js';
import { jitterColor, structureText } from './classify.mjs';
import { readFacts } from './decide.mjs';
import { BRICK_PRESETS, FAMILY_OF_FINISH, FAMILY_VARIANTS, facadeCandidates, presetIndex } from './facade.mjs';
import { readJson, writeJson } from './io.mjs';
import { F, OUT, factsFile } from './paths.mjs';
import { FACADE_PRESETS } from './shared.mjs';

const args = Object.fromEntries(process.argv.slice(2).flatMap((word, i, all) => word.startsWith('--') ? [word.includes('=') ? [word.slice(2, word.indexOf('=')), word.slice(word.indexOf('=') + 1)] : [word.slice(2), all[i + 1]]] : []));
const reference = JSON.parse(readFileSync(new URL('look-reference.json', import.meta.url))), share = ({ seen, of }) => seen / of;
/** 사진 표본의 크기를 생각한 위쪽 한계(한쪽 95%). */
const ceiling = ({ seen, of }) => share({ seen, of }) + 1.645 * Math.sqrt(share({ seen, of }) * (1 - share({ seen, of })) / of);
const rgb = hex => [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16)), apart = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
const isPale = index => { const c = rgb(FACADE_PRESETS[index].color), high = Math.max(...c), low = Math.min(...c); return low >= 140 && high - low < 48; };
const BRICK = /벽돌|조적|연와/, glass = index => FAMILY_OF_FINISH[FACADE_PRESETS[index].finish] === 'glass';

function load(tile) {
  const facts = readJson(factsFile(tile)).buildings, file = args.check ? null : readJson(join(OUT, `${tile}.json.gz`)), why = args.check ? null : readJson(join(OUT, `${tile}.why.json.gz`));
  const settings = args.check ? JSON.parse(gunzipSync(readFileSync(join(args.check, 'tiles', `${tile}-${JSON.parse(readFileSync(join(args.check, 'current.json'))).tiles[tile]}.json.gz`)))).buildings : file.buildings;
  const tones = join(F, 'sources/roofs/tiles', `${tile}.json.gz`), roofs = existsSync(tones) ? readJson(tones).roofs : {};
  const rows = [];
  for (const [key, entry] of Object.entries(facts)) {
    const s = settings[key], index = s?.facade?.preset ? presetIndex(s.facade.preset) : undefined;
    if (!s || s.keep || index === undefined) continue;
    const c = readFacts(key, entry), rule = why?.[key]?.facade?.split('/')[0] ?? facadeCandidates(entry, c.cls ? c : { ...c, cls: 'house', inferred: true }).rule;
    const complex = c.cls === 'apartment' && c.floors >= 5, aerial = roofs[key] && Math.max(...rgb(roofs[key])) >= 64 ? roofs[key] : null;
    rows.push({ key, tile, entry, s, index, c, fixed: ['1', '2', '2h'].includes(rule) || Boolean(s.model) || complex || index === 48, complex, low: c.floors <= 7 && !c.light && ['house', 'apartment', 'commerce', 'office', 'other', 'care', null].includes(c.cls), home: c.cls === 'house' || c.cls === 'apartment', brickBuilt: c.floors <= 5 && BRICK.test(structureText(entry)) && ['house', 'apartment', 'commerce', 'office', 'other', 'care'].includes(c.cls), center: entry.id?.center, aerial, osmRoof: Boolean(entry.colours?.roof) });
  }
  return { tile, file, why, rows };
}

/** 가장 가까운 이웃. 조각을 넘는 이웃도 본다. */
function neighbours(rows) {
  const cell = 30, grid = new Map(), put = row => { const key = row.center.map(v => Math.floor(v / cell)).join(); if (!grid.has(key)) grid.set(key, []); grid.get(key).push(row); };
  const placed = rows.filter(row => row.center); placed.forEach(put);
  for (const row of placed) {
    const [x, y] = row.center.map(v => Math.floor(v / cell)); row.near = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const other of grid.get(`${x + dx},${y + dy}`) ?? []) if (other !== row) { const d = Math.hypot(other.center[0] - row.center[0], other.center[1] - row.center[1]); if (d <= reference.neighbourM) row.near.push({ d, other }); }
    row.near.sort((a, b) => a.d - b.d || (a.other.key < b.other.key ? -1 : 1));
  }
}

function inspect(tiles) {
  const faults = [];
  for (const { tile, rows } of tiles) {
    for (const [group, own] of [['주택', rows.filter(r => r.brickBuilt && r.home && !r.complex)], ['상가', rows.filter(r => r.brickBuilt && !r.home)]]) {
      const brick = own.filter(r => BRICK_PRESETS.has(r.index)).length, need = Math.ceil(own.length * share(reference.brickShown));
      if (own.length >= reference.groupMin && brick < need) faults.push({ kind: 'brick', tile, group, count: need - brick, value: +(brick / own.length).toFixed(2), want: share(reference.brickShown), own });
    }
    const low = rows.filter(r => r.low && !r.complex), pale = low.filter(r => isPale(r.index)), most = Math.floor(low.length * ceiling(reference.pale));
    if (low.length >= reference.groupMin && pale.length > most) faults.push({ kind: 'pale', tile, count: pale.length - most, value: +(pale.length / low.length).toFixed(2), want: +ceiling(reference.pale).toFixed(2), own: pale });
    const same = rows.filter(r => { const next = r.near?.[0]?.other; return next && next.index === r.index && !r.fixed && !(r.complex && next.complex); });
    if (same.length) faults.push({ kind: 'next', tile, count: same.length, value: +(same.length / rows.length).toFixed(3), want: 0, own: same });
    const roof = rows.filter(r => r.aerial && r.s.roof?.color && !r.osmRoof && apart(r.aerial, r.s.roof.color) > reference.roofDistance);
    if (roof.length) faults.push({ kind: 'roof', tile, count: roof.length, value: +(roof.length / rows.filter(r => r.aerial).length).toFixed(3), want: 0, own: roof });
  }
  return faults;
}

const order = own => [...own].sort((a, b) => hashId(a.key + ':look') - hashId(b.key + ':look') || (a.key < b.key ? -1 : 1));
const changed = new Map();
function repaint(row, index, why) {
  const { s } = row, next = FACADE_PRESETS[index];
  row.index = index; s.facade.preset = next.name;
  if (s.facade.color) s.facade.color = jitterColor(next.color, hashId(`${row.key}:hue`));
  // 1층 마감이 새 벽과 같아지면 1층을 따로 칠하지 않는다.
  if (s.facade.levels?.some(level => FACADE_PRESETS[presetIndex(level.preset)]?.finish === next.finish)) delete s.facade.levels;
  changed.set(row.key, why);
}
const choices = row => { const { list } = facadeCandidates(row.entry, row.c.cls ? row.c : { ...row.c, cls: row.c.shops ? 'commerce' : 'house', inferred: true }); return [...new Set(list)]; };
const around = row => new Set((row.near ?? []).slice(0, 4).map(each => each.other.index));
function repair(faults) {
  for (const fault of faults) {
    if (fault.kind === 'roof') for (const row of fault.own) { row.s.roof.color = row.aerial; changed.set(row.key, 'roof'); }
    if (fault.kind === 'brick') for (const row of order(fault.own.filter(r => !r.fixed && !BRICK_PRESETS.has(r.index))).slice(0, fault.count)) { const list = choices(row).filter(i => BRICK_PRESETS.has(i)), used = around(row), pool = list.filter(i => !used.has(i)); const pick = pool.length ? pool : list.length ? list : FAMILY_VARIANTS.brick; repaint(row, pick[hashId(row.key + ':brick') % pick.length], 'brick'); }
    if (fault.kind === 'pale') for (const row of order(fault.own.filter(r => !r.fixed)).slice(0, fault.count)) { const used = around(row), list = choices(row).filter(i => !isPale(i)), pool = list.filter(i => !used.has(i)), pick = pool.length ? pool : list.length ? list : [0, 2, 15, 16]; repaint(row, pick[hashId(row.key + ':pale') % pick.length], 'pale'); }
  }
}

/** 옆집과 같은 외벽을 한 채씩 바꾸고, 바꿀 때마다 그 건물과 그 건물을 이웃으로 둔 건물을 바로 다시 본다. 비율을 고친 뒤 마지막에 돈다.
 * 새 번호는 둘레 건물의 지금 번호를 뺀다. 벽돌은 벽돌끼리 바꾸고 밝은 벽을 늘리지 않아 비율 기준이 깨지지 않는다. */
function settle(rows) {
  const backs = new Map();
  for (const row of rows) { const next = row.near?.[0]?.other; if (next) backs.set(next, [...(backs.get(next) ?? []), row]); }
  const same = row => { const next = row.near?.[0]?.other; return next && next.index === row.index && !(row.complex && next.complex); };
  const queue = order(rows.filter(row => same(row) && !row.fixed)), tries = new Map();
  while (queue.length) {
    const row = queue.shift();
    if (!same(row)) continue;
    // 이 건물이 근거로 정해졌으면 옆 건물을 바꾼다.
    const move = row.fixed ? row.near[0].other : row, count = tries.get(move) ?? 0;
    if (move.fixed || count >= 6) continue;
    tries.set(move, count + 1);
    // 이 건물을 가장 가까운 이웃으로 둔 건물의 번호까지 피해야 고치자마자 다시 같아지지 않는다.
    const touching = new Set([move.near[0].other, ...(backs.get(move) ?? [])].map(each => each.index)), wide = new Set([...around(move), ...touching]), list = choices(move), kin = FAMILY_VARIANTS[FAMILY_OF_FINISH[FACADE_PRESETS[move.index].finish]] ?? [];
    const keep = i => i !== move.index && BRICK_PRESETS.has(i) === BRICK_PRESETS.has(move.index) && (!isPale(i) || isPale(move.index)) && (!glass(i) || move.c.floors >= 5 || list.includes(i));
    const others = Object.values(FAMILY_VARIANTS).flat().filter(i => i !== 48 && i !== 38);
    const pool = [[list, wide], [kin, wide], [list, touching], [kin, touching], [others, wide], [others, touching]].map(([from, used]) => from.filter(i => keep(i) && !used.has(i))).find(each => each.length);
    if (!pool) continue;
    repaint(move, pool[hashId(`${move.key}:next${count}`) % pool.length], 'next');
    queue.push(...[move, ...(backs.get(move) ?? [])].filter(each => same(each) && !each.fixed));
  }
}

// 조각 경계의 건물은 대조표 두 조각에 있다: 한 번만 센다(자기 자신이 옆집이 되지 않는다).
const tiles = args.tiles.split(',').map(load), seen = new Set();
for (const tile of tiles) tile.rows = tile.rows.filter(({ key }) => !seen.has(key) && seen.add(key));
const all = tiles.flatMap(tile => tile.rows), sum = faults => Object.fromEntries(['brick', 'pale', 'next', 'roof'].map(kind => [kind, faults.filter(f => f.kind === kind).reduce((n, f) => n + f.count, 0)]));
neighbours(all);
let faults = inspect(tiles);
const first = faults, rounds = [sum(faults)];
if (!args.check) for (let round = 0; round < 3 && faults.length; round++) { repair(faults); settle(all); faults = inspect(tiles); rounds.push(sum(faults)); }
const plain = ({ own, ...fault }) => ({ ...fault, keys: own.slice(0, 5).map(row => row.key) }), total = counts => Object.values(counts).reduce((a, b) => a + b, 0);
if (!args.check) {
  const now = new Map(all.map(row => [row.key, row.s]));
  for (const { tile, file, why, rows } of tiles) {
    // 이웃 조각에 걸친 건물은 그 건물이 속한 조각에서 정한 값과 같아야 한다.
    for (const key of Object.keys(file.buildings)) if (now.has(key)) file.buildings[key] = now.get(key);
    for (const { key } of rows) if (changed.has(key) && why[key]) why[key].look = changed.get(key);
    writeJson(join(OUT, `${tile}.json.gz`), file); writeJson(join(OUT, `${tile}.why.json.gz`), why);
  }
}
const result = { v: 1, '처음 잡힌 수': total(rounds[0]), '저절로 고친 수': total(rounds[0]) - total(rounds.at(-1)), '남은 수': total(rounds.at(-1)), rounds, left: faults.map(plain), first: first.map(plain) };
if (args.write) writeJson(args.write, result);
const { left, first: _, ...short } = result;
console.log(JSON.stringify({ ...short, 남은조각: [...new Set(left.map(fault => fault.tile))] }));
process.exit(args.check && result['남은 수'] ? 1 : 0);
