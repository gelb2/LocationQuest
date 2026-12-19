#!/usr/bin/env node
// 쏠림 검사: 구역의 결과를 실제 거리의 건물 종류와 맞대고, 같은 외벽이 이웃에 줄지어 반복되는 비율을 잰다.
//   node survey.mjs --zone cheongnyangni [--shape <결과 폴더>] [--json <파일>]
import { join } from 'node:path';
import { facadePreset } from './shared.mjs';
import { OUT, factsFile, parseTile, tileBounds, zoneTiles } from './paths.mjs';
import { readJson, writeJson } from './io.mjs';
import { namesOf, structureText, subKind, useClass, yearOf } from './classify.mjs';
import { buildingStyleOld } from './old-style.mjs';

const args = process.argv.slice(2);
const take = (name) => args.flatMap((a, i) => (a === name ? [args[i + 1]] : []))[0];
const zone = take('--zone');
const shapeDir = take('--shape') ?? OUT;
const tiles = zoneTiles(zone);

function boxOf(parts) {
  const pts = parts.flat();
  if (!pts.length) return null;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

// ---- 읽기: 구역의 조각에 속한 건물만 센다(이웃에서 걸친 복사본은 센 적 있는 건물이라 뺀다).
const rows = [];
for (const tile of tiles) {
  const facts = readJson(factsFile(tile)).buildings;
  const shape = readJson(join(shapeDir, `${tile}.json.gz`)).buildings;
  const why = readJson(join(shapeDir, `${tile}.why.json.gz`));
  const [col, row] = parseTile(tile);
  const b = tileBounds(col, row);
  const cx = (b.west + b.east) / 2, cy = (b.north + b.south) / 2;
  for (const key of Object.keys(facts)) {
    const e = facts[key];
    const parts = (e.x?.ring ?? []).filter((r) => r.length >= 4);
    const abs = parts.map((ring) => ring.map(([x, z]) => [cx + x, cy - z]));
    rows.push({ tile, key, e, s: shape[key], why: why[key], abs, box: boxOf(abs) });
  }
}
const missing = rows.filter((r) => !r.s).length;
const presetOf = (r) => r.s.facade.preset;
const finishOf = (r) => facadePreset(presetOf(r)).finish;

// ---- 실제 거리의 건물 종류: 대조표의 용도·구조·이름·층수·높이로 가른다.
const NAME = {
  market: /시장|상가|마트|프라자|플라자|몰$/,
  office: /구청|주민센터|동사무소|경찰|소방|우체국|세무서|법원|검찰|청사|시청|교육청|공단|보건소/,
  university: /대학|캠퍼스/,
  station: /역$|역사|터미널|환승/,
};
function realKind(r) {
  const e = r.e;
  const use = e.use?.use ?? '';
  const cls = useClass(use);
  const F = e.floors?.use ?? 1, H = e.height?.use ?? 0;
  const names = [e.name?.use, ...(e.name?.seen ?? []).map((x) => x[1])].filter((v) => typeof v === 'string').join(' ');
  const structure = structureText(e);
  if (/목/.test(structure) && e.roof?.material === 'tile' && F <= 2) return '한옥(목구조 기와)';
  if (cls === 'apartment' && (F >= 40 || H >= 120)) return '초고층 주상복합(40층 이상)';
  if (cls === 'apartment' && F >= 10) return '아파트 단지(10층 이상)';
  if (cls === 'apartment' && F <= 5) return '연립·다세대(5층 이하)';
  const sub = subKind(e, cls, F, e.id?.areaM2 ?? 0);
  if (sub === 'station') return '역사(800㎡ 이상 또는 3층 이상)';
  if (sub === 'small') return '역 출입구·역무 시설';
  if (sub === 'garage') return '차고·정비';
  if (sub === 'parking') return '주차장';
  if (sub === 'university') return '대학 건물';
  if (cls === 'education') return '학교·연구시설';
  if (cls === 'office' && NAME.office.test(names)) return '관공서';
  if (cls === 'office' && F >= 10) return '업무빌딩(10층 이상)';
  if (cls === 'commerce' && (NAME.market.test(names) || /판매/.test(use)) && F <= 4) return '시장·판매시설(4층 이하)';
  if (cls === 'commerce' && /벽돌|조적|블록/.test(structure) && F <= 5) return '벽돌 상가(5층 이하)';
  if (cls === 'commerce') return '근린·상가(그 밖)';
  if (cls === 'house') return '단독·다가구주택';
  if (cls === 'industrial') return '공장·창고·주차';
  if (cls === 'religion') return '종교시설';
  if (cls === 'care' || cls === 'culture') return '의료·문화·운동';
  if (cls === 'office') return '업무·공공(10층 미만)';
  return '용도 자료 없음';
}

// 그 종류의 실제 거리에서 기대하는 마감 계열. 이 표는 대조용이고 규칙은 쓰지 않는다.
const EXPECT = {
  '한옥(목구조 기와)': ['hanok'],
  '초고층 주상복합(40층 이상)': ['tower', 'glass', 'stone-large'],
  '아파트 단지(10층 이상)': ['tower'],
  '연립·다세대(5층 이하)': ['brick', 'tile', 'mosaic', 'stucco', 'stucco-line', 'concrete', 'stone-large', 'long-brick', 'wood', 'terracotta'],
  '대학 건물': ['stone-large', 'stone-rough', 'stucco', 'stucco-line', 'brick', 'stone', 'tile'],
  '관공서': ['concrete', 'stone-large', 'tile', 'stone', 'brick', 'mosaic', 'stucco-line', 'glass'],
  '업무빌딩(10층 이상)': ['glass', 'tile', 'stone', 'stone-large'],
  '시장·판매시설(4층 이하)': ['tile', 'mosaic', 'brick', 'concrete', 'stone-large', 'metal-cassette', 'stucco-line', 'stucco', 'panel'],
  '벽돌 상가(5층 이하)': ['brick', 'tile', 'mosaic', 'concrete', 'stone-large', 'stone', 'stucco-line', 'long-brick'],
  '역사(800㎡ 이상 또는 3층 이상)': ['glass', 'stone-large', 'metal-cassette'],
  '역 출입구·역무 시설': ['tile', 'mosaic', 'metal-cassette', 'concrete'],
  '차고·정비': ['metal-rib', 'panel', 'concrete', 'metal-cassette'],
  '주차장': ['concrete', 'louver'],
};

const table = new Map();
for (const r of rows) {
  if (!r.s) continue;
  const kind = realKind(r);
  if (!table.has(kind)) table.set(kind, { n: 0, finish: new Map(), preset: new Map() });
  const t = table.get(kind);
  t.n += 1;
  t.finish.set(finishOf(r), (t.finish.get(finishOf(r)) ?? 0) + 1);
  t.preset.set(presetOf(r), (t.preset.get(presetOf(r)) ?? 0) + 1);
}
const pct = (a, b) => (b ? Number(((100 * a) / b).toFixed(1)) : 0);
const top = (map, n, total) => [...map.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n).map(([k, v]) => `${k} ${pct(v, total)}%`).join(', ');

// ---- 분포
const decided = rows.filter((r) => r.s);
const total = decided.length;
const count = new Map();
for (const r of decided) count.set(presetOf(r), (count.get(presetOf(r)) ?? 0) + 1);
const sorted = [...count.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
const entropy = -sorted.reduce((s, [, v]) => s + (v / total) * Math.log(v / total), 0);
const oldCount = new Map();
for (const r of decided) {
  const e = r.e;
  const style = buildingStyleOld({ id: r.key, use: e.use?.use ?? '', structure: e.structure?.use ?? '', floors: e.floors?.use ?? 1, year: yearOf(e), point: e.id?.center ?? [0, 0] });
  oldCount.set(style, (oldCount.get(style) ?? 0) + 1);
}
const oldTop = Math.max(...oldCount.values());

// ---- 줄지어 반복: 윤곽 사이가 2m 이하인 건물을 이웃으로 본다.
const CELL = 40, TOUCH = 2;
const grid = new Map();
const cellsOf = (box) => {
  const out = [];
  for (let x = Math.floor((box[0] - TOUCH) / CELL); x <= Math.floor((box[2] + TOUCH) / CELL); x += 1) for (let y = Math.floor((box[1] - TOUCH) / CELL); y <= Math.floor((box[3] + TOUCH) / CELL); y += 1) out.push(`${x},${y}`);
  return out;
};
const via14 = decided.map((r) => /^14a/.test(r.why?.facade ?? ''));
decided.forEach((r, i) => { if (r.box) for (const k of cellsOf(r.box)) { if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); } });
function segDist(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t);
}
function gap(a, b) {
  let best = Infinity;
  for (const [A, B] of [[a, b], [b, a]]) for (const ring of A.abs) for (const p of ring) for (const rb of B.abs) for (let i = 1; i < rb.length; i += 1) {
    const d = segDist(p, rb[i - 1], rb[i]);
    if (d < best) best = d;
  }
  return best;
}
const edges = [];
decided.forEach((r, i) => {
  if (!r.box) return;
  const cand = new Set();
  for (const k of cellsOf(r.box)) for (const j of grid.get(k) ?? []) if (j > i) cand.add(j);
  for (const j of cand) {
    const o = decided[j];
    if (r.box[0] - TOUCH > o.box[2] || r.box[2] + TOUCH < o.box[0] || r.box[1] - TOUCH > o.box[3] || r.box[3] + TOUCH < o.box[1]) continue;
    if (gap(r, o) <= TOUCH) edges.push([i, j]);
  }
});
function measure(labels) {
  let same = 0;
  const parent = labels.map((_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  for (const [i, j] of edges) if (labels[i] === labels[j]) { same += 1; parent[find(i)] = find(j); }
  const size = new Map();
  for (let i = 0; i < labels.length; i += 1) size.set(find(i), (size.get(find(i)) ?? 0) + 1);
  const inRun = (min) => labels.filter((_, i) => size.get(find(i)) >= min).length;
  return { same, sameRate: pct(same, edges.length), run4: pct(inRun(4), labels.length), run6: pct(inRun(6), labels.length), longest: Math.max(...size.values()) };
}
function shuffled(labels, seed) {
  const out = [...labels];
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = out.length - 1; i > 0; i -= 1) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
const pairKinds = { with14a: [0, 0], without14a: [0, 0] };
for (const [i, j] of edges) { const k = via14[i] || via14[j] ? 'with14a' : 'without14a'; pairKinds[k][0] += 1; if (decided[i].s.facade.preset === decided[j].s.facade.preset) pairKinds[k][1] += 1; }
const mean = (list, key) => Number((list.reduce((s, x) => s + x[key], 0) / list.length).toFixed(1));
const colorBucket = (r) => `${presetOf(r)}#${(r.s.facade.color ?? facadePreset(presetOf(r)).color).slice(1, 5)}`;
const keep = decided.map((r) => !['hanok', 'tower'].includes(finishOf(r)));
const labels = { preset: decided.map(presetOf), finish: decided.map(finishOf), color: decided.map(colorBucket), preset_nohanok: decided.map((r, i) => (keep[i] ? presetOf(r) : `x${i}`)) };
const real = Object.fromEntries(Object.keys(labels).map((k) => [k, measure(labels[k])]));
const random = {};
for (const key of Object.keys(labels)) random[key] = [];
Object.keys(labels).forEach((key, ki) => { for (let k = 0; k < 20; k += 1) random[key].push(measure(shuffled(labels[key], 1000 * (ki + 1) + k))); });

// ---- 출력
const out = { zone, tiles: tiles.length, buildings: rows.length, withoutSettings: missing, presetsUsed: sorted.length };
const L = [];
L.push(`# 쏠림 검사 ${zone}: 조각 ${tiles.length}개, 건물 ${rows.length}채, 설정 없는 건물 ${missing}채`, '');
L.push(`## 1. 외벽 분포 (50종 가운데 ${sorted.length}종 사용)`);
L.push(`가장 많은 외벽 ${sorted[0][0]} ${pct(sorted[0][1], total)}%, 상위 5종 합 ${pct(sorted.slice(0, 5).reduce((s, [, v]) => s + v, 0), total)}%, 상위 10종 합 ${pct(sorted.slice(0, 10).reduce((s, [, v]) => s + v, 0), total)}%, 정규화 엔트로피 ${(entropy / Math.log(50)).toFixed(3)}`);
L.push(`지금 지도의 12종 팔레트로 같은 건물을 정하면 ${oldCount.size}종, 가장 많은 것 ${pct(oldTop, total)}%`, '');
L.push('| 외벽 | 건수 | 비율 |', '| --- | ---: | ---: |');
for (const [name, n] of sorted.slice(0, 25)) L.push(`| ${name} | ${n} | ${pct(n, total)}% |`);
out.top = sorted.slice(0, 25);
out.share = { first: pct(sorted[0][1], total), top5: pct(sorted.slice(0, 5).reduce((s, [, v]) => s + v, 0), total), top10: pct(sorted.slice(0, 10).reduce((s, [, v]) => s + v, 0), total), entropy: Number((entropy / Math.log(50)).toFixed(3)) };
out.oldPalette = { used: oldCount.size, topShare: pct(oldTop, total) };
L.push('', '## 2. 실제 거리의 건물 종류와 결과', '| 실제 종류(대조표 기준) | 건수 | 많이 나온 마감 | 기대 계열에 든 비율 |', '| --- | ---: | --- | ---: |');
out.kinds = {};
for (const [kind, t] of [...table.entries()].sort((a, b) => b[1].n - a[1].n)) {
  const want = EXPECT[kind];
  const hit = want ? [...t.finish.entries()].filter(([f]) => want.includes(f)).reduce((s, [, v]) => s + v, 0) : null;
  L.push(`| ${kind} | ${t.n} | ${top(t.finish, 4, t.n)} | ${want ? `${pct(hit, t.n)}%` : '-'} |`);
  out.kinds[kind] = { n: t.n, finish: [...t.finish.entries()].sort((a, b) => b[1] - a[1]), expected: want ? pct(hit, t.n) : null };
}
L.push('', '## 3. 이웃에 줄지어 반복되는 비율', `이웃 쌍(윤곽 사이 ${TOUCH}m 이하) ${edges.length}쌍. 무작위는 같은 분포의 건물 위치를 20번 섞은 평균이다.`);
L.push('| 기준 | 같은 외벽인 이웃 쌍 | 4채 이상 연속에 든 건물 | 6채 이상 연속에 든 건물 | 가장 긴 연속 |', '| --- | ---: | ---: | ---: | ---: |');
for (const [label, key] of [['외벽 50종', 'preset'], ['외벽 50종 + 색', 'color'], ['외벽 50종(한옥·단지 뺌)', 'preset_nohanok'], ['마감 21종', 'finish']]) {
  const r = real[key], m = random[key];
  L.push(`| ${label} 결과 | ${r.sameRate}% | ${r.run4}% | ${r.run6}% | ${r.longest} |`);
  L.push(`| ${label} 무작위 | ${mean(m, 'sameRate')}% | ${mean(m, 'run4')}% | ${mean(m, 'run6')}% | ${mean(m, 'longest')} |`);
}
L.push('', `14번(이웃 투표)이 낀 이웃 쌍 ${pairKinds.with14a[0]}쌍 중 같은 외벽 ${pct(pairKinds.with14a[1], pairKinds.with14a[0])}%, 14번이 안 낀 쌍 ${pairKinds.without14a[0]}쌍 중 ${pct(pairKinds.without14a[1], pairKinds.without14a[0])}%`);
out.pairKinds = pairKinds;
out.repeat = { edges: edges.length, real, random: Object.fromEntries(Object.keys(labels).map((k) => [k, { sameRate: mean(random[k], 'sameRate'), run4: mean(random[k], 'run4'), run6: mean(random[k], 'run6'), longest: mean(random[k], 'longest') }])) };
console.log(L.join('\n'));
const dest = take('--json');
if (dest) writeJson(dest, out);
