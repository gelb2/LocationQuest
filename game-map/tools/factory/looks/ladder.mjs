// 폴백 사다리: 명소마다, 항목마다 위에서부터 내려간다. 한 단계에서 나온 항목은 채우고 빈 항목만 다음 단계로 간다.
//   1 그 건물 정면 사진 · 2 그 건물 다른 사진(옆·뒤·멀리·배경·조감도) · 3 같은 단지·캠퍼스·기관 건물의 사진 · 4 항공 사진
//   5 정본 기록(국토교통부·브이월드 건축물대장·GIS건물통합정보, 서울시 열린데이터광장, 국토지리정보원, 도로명주소, 상가 업종) · 6 가까운 비슷한 명소의 값 · 7 종류 클래스
// 단계 1~4는 실제로 본 것이고, 5~7은 기록이다. 마지막에 빈 항목이 하나도 없어야 한다(7단계가 마지막으로 채운다).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { F, meters } from './lib.mjs';
import { ITEMS, ROOFS, STEPS } from './schema.mjs';

const SHARE = ['wallFinish', 'wallColor', 'window', 'ground', 'roof', 'entrance'];       // 건물마다 다른 층수·간판·특징은 이웃 값을 가져오지 않는다.
const NEIGHBOR = ['wallFinish', 'wallColor', 'window', 'ground'];
export const OBSERVED = 4;
export const isObserved = item => item && item.step <= OBSERVED;
const mark = (value, step, from, evidence) => ({ value, step, from, evidence });

/** 단계 3: 같은 단지·캠퍼스·기관의 다른 건물에서 실제로 본(1~2단계) 값. 지은 해가 가까운 건물을 먼저 본다. */
export function fromGroup(unit, record, peers) {
  const mates = peers.filter(p => p.unit.id !== unit.id && p.unit.group && p.unit.group === unit.group).sort((a, b) => Math.abs((a.unit.year ?? 0) - (unit.year ?? 0)) - Math.abs((b.unit.year ?? 0) - (unit.year ?? 0)) || meters(a.unit, unit) - meters(b.unit, unit));
  const filled = [];
  for (const name of SHARE) { if (record.items[name]) continue; const peer = mates.find(p => p.record.items[name]?.step <= 2); if (peer) { record.items[name] = mark(peer.record.items[name].value, 3, { kind: '같은 단지·기관', peer: peer.unit.id, peerStep: peer.record.items[name].step, file: peer.record.items[name].from?.file }, `${peer.unit.name}의 사진에서 본 값`); filled.push(name); } }
  return filled;
}

/** 단계 5: 정본 기록. 건축물대장 구조·층수, 지붕, 도로명주소 출입구, 이름. */
export function fromLedger(unit, record, ledger) {
  const filled = [], put = (name, value, source, evidence, step = 5) => { if (!record.items[name]) { record.items[name] = mark(value, step, { kind: '정본 기록', source }, evidence); filled.push(name); } };
  const text = `${unit.structureText ?? ''} ${unit.structure ?? ''}`;
  if (/벽돌|조적/u.test(text)) put('wallFinish', 'brick', '건축물대장 표제부 구조', text.trim());
  else if (/석조|돌/u.test(text)) put('wallFinish', 'stone', '건축물대장 표제부 구조', text.trim());
  else if (/목구조|목조/u.test(text)) put('wallFinish', 'wood', '건축물대장 표제부 구조', text.trim());
  if (Number.isInteger(unit.floors) && unit.floors >= 1) put('floors', unit.floors, 'GIS건물통합정보·건축물대장 층수', `지도 자료의 층수 ${unit.floors}`);
  const roof = ledger.roofShape && ROOFS.includes(ledger.roofShape) ? ledger.roofShape : 'flat';
  if (!record.items.roof) { if (ledger.roofColor) put('roof', { shape: roof, color: ledger.roofColor }, '국토지리정보원·브이월드 항공 사진(roofs.py)', '지붕색을 항공 사진에서 읽음', 4); else put('roof', { shape: roof }, '건축물대장 지붕', ledger.roofShape ?? 'flat'); }
  else if (!record.items.roof.value.color && ledger.roofColor) record.items.roof.value.color = ledger.roofColor;
  const door = ledger.entrance; if (door) put('entrance', { kind: door.canopy ? 'canopy' : door.steps > 2 ? 'steps' : 'door', note: `도로명주소 출입구 ${door.wall}번 벽` }, '도로명주소 건물·출입구', JSON.stringify(door));
  const label = ledger.sign ?? unit.name; if (label && !unit.generic) put('sign', { text: label.replace(/\s*\(.*\)\s*/u, '').slice(0, 16) }, '명단 이름·상가 업종', label);
  return filled;
}

/** 단계 6: 1~4단계에서 본 값이 있는 가까운 명소 가운데 같은 종류, 비슷한 해(15년), 비슷한 높이(±40%). 가까운 건물부터. */
export function fromNeighbors(unit, record, peers) {
  const like = peers.filter(p => p.unit.id !== unit.id && p.unit.kind === unit.kind && meters(p.unit, unit) < 1200 && (!p.unit.year || !unit.year || Math.abs(p.unit.year - unit.year) <= 15) && (!p.unit.heightM || !unit.heightM || Math.abs(p.unit.heightM / unit.heightM - 1) <= .4)).sort((a, b) => meters(a.unit, unit) - meters(b.unit, unit)), filled = [];
  for (const name of NEIGHBOR) { if (record.items[name]) continue; const peer = like.find(p => isObserved(p.record.items[name])); if (peer) { record.items[name] = mark(peer.record.items[name].value, 6, { kind: '가까운 비슷한 명소', peer: peer.unit.id, peerStep: peer.record.items[name].step, meters: Math.round(meters(peer.unit, unit)) }, `${peer.unit.name}(${Math.round(meters(peer.unit, unit))}m)의 값`); filled.push(name); } }
  return filled;
}

/** 단계 7: 종류 클래스의 값. 값은 landmark.js의 클래스가 정하므로 look에는 넣지 않고 어느 클래스인지만 적는다. */
export function fromClass(unit, record) {
  const filled = []; for (const name of ITEMS) if (!record.items[name]) { record.items[name] = mark({ class: unit.kind }, 7, { kind: '종류 클래스', source: 'landmark.js ' + unit.kind }, `${unit.kind} 클래스의 ${name}`); filled.push(name); }
  return filled;
}

/** 정본 기록 읽기: 지붕(roofs.json·건축물대장), 출입구(shape). 구역 하나에 한 번 읽는다. */
export function loadLedger(zone, units) {
  const roofs = existsSync(join(F, 'landmarks/roofs.json')) ? JSON.parse(readFileSync(join(F, 'landmarks/roofs.json'), 'utf8')) : {}, shapes = new Map(), facts = new Map(), out = new Map();
  const tile = (map, dir, id) => { if (!map.has(id)) { const f = join(F, dir, id + '.json.gz'); map.set(id, existsSync(f) ? JSON.parse(gunzipSync(readFileSync(f))).buildings : {}); } return map.get(id); };
  for (const u of units) { const s = tile(shapes, 'shape', u.tile)[u.key], f = tile(facts, 'facts', u.tile)[u.key]; out.set(u.key, { roofColor: roofs[u.key] ?? null, roofShape: f?.roof?.use ?? s?.roof?.shape ?? null, entrance: s?.entrance ? { wall: s.entrance.wall, canopy: !!s.entrance.canopy, steps: s.entrance.steps ?? 0 } : null }); }
  return out;
}

export const stepName = n => `${n}단계 ${STEPS[n]}`;
/** 항목 × 단계 표(몇 건물이 어느 단계에서 채웠는가). */
export function stepTable(records) {
  const table = Object.fromEntries(ITEMS.map(name => [name, { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 빈칸: 0 }]));
  for (const r of records) for (const name of ITEMS) { const item = r.items[name]; if (!item) table[name].빈칸++; else table[name][item.step]++; }
  return table;
}
