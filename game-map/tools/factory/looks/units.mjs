// 구역의 명소를 일 단위(건물 하나)로 모은다. 한 건물에 여러 명소가 이어진 곳은 한 단위이고, 같은 단지·같은 캠퍼스는 group으로 묶는다.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { instances } from '../landmarks/instances.mjs';
import { F, core } from './lib.mjs';

const gz = file => JSON.parse(gunzipSync(readFileSync(file)));
const GENERIC = /^(무명.*|(기타 )?(본관|신관|구관|별관|학교|초등학교|중학교|고등학교|청사|도서관|대학원|생활관|학생회관|시설|주민센터|파출소|대강당|강당|체육관|[A-Z가-하]관|[A-Z가-하]동|\d{2,4}동)\s*(\(.*\))?(\s*기타)?)$/u;
const INSTITUTION = /^(.*?(?:대학교|대학원대학교|초등학교|중학교|고등학교|병원|의료원))/u;
export const isGeneric = name => !name || GENERIC.test(name.trim());
export const institutionOf = name => { const m = INSTITUTION.exec((name ?? '').replace(/\(.*?\)/gu, '').replace(/\s+/gu, '')); return m && m[1].length >= 5 ? m[1] : null; };
const DONG = /^([A-Z가-하]|\d{2,4})동|동\s*\(|아파트|단지/u;

/** 이름 후보: 명단 이름, 건물 대장의 이름, 괄호를 뺀 이름, 영문·옛 이름. 이름을 바꿔 다시 찾을 때 차례로 쓴다. */
export function nameVariants(item, by) {
  const out = [], push = n => { n = n?.replace(/\s+/gu, ' ').trim(); if (n && n.length > 1 && !isGeneric(n) && !out.includes(n)) out.push(n); };
  const inst = institutionOf(by?.name) ?? institutionOf(item.name); if (inst && item.name && !item.name.includes(inst) && !isGeneric(item.name)) push(`${inst} ${item.name.replace(/\s*\(.*?\)/gu, '')}`);
  push(item.name); push(item.name?.replace(/\s*\(.*?\)/gu, '')); push(by?.name); push(item.names?.en); for (const old of item.names?.old ?? []) push(old);
  push(institutionOf(item.name)); push(institutionOf(by?.name)); return out;
}

export function buildUnits(zone, opts = {}) {
  const { made, lost, shared, total } = instances(zone, opts), list = JSON.parse(readFileSync(join(F, 'landmarks/list.json'), 'utf8')), items = new Map((Array.isArray(list) ? list : list.items).map(i => [i.id, i]));
  const index = JSON.parse(readFileSync(join(F, 'run/tiles', zone, 'public/tiles/index.json'), 'utf8')), rosterOf = id => items.get(id), tiles = new Map(), units = [];
  const factsOf = (tile, key) => { if (!tiles.has(tile)) { const f = join(F, 'facts', tile + '.json.gz'); tiles.set(tile, existsSync(f) ? gz(f).buildings : {}); } return tiles.get(tile)[key] ?? null; };
  for (const [key, m] of made) {
    const first = rosterOf(m.landmarks[0]), names = m.landmarks.map(id => rosterOf(id)?.name).filter(Boolean), facts = factsOf(m.tile, key), b = m.building, args = m.model.ops[0].args;
    const variants = [...new Set(m.landmarks.flatMap(id => nameVariants(rosterOf(id) ?? first, m.by)))];
    const group = ['apartment', 'complex'].includes(m.kind) && (DONG.test(m.name) || isGeneric(m.name)) && m.by.name ? 'apt:' + core(m.by.name) : institutionOf(m.name) ?? institutionOf(m.by.name) ? 'inst:' + core(institutionOf(m.name) ?? institutionOf(m.by.name)) : null;
    const tc = index.tiles[m.tile]?.center ?? [0, 0], mid = b.ring.reduce((p, [x, z]) => [p[0] + x / b.ring.length, p[1] + z / b.ring.length], [0, 0]), at = { lon: tc[0] + mid[0] / 88400, lat: tc[1] - mid[1] / 111000 };
    units.push({ id: m.landmarks[0], ids: m.landmarks, key, tile: m.tile, name: m.name, names: variants, generic: isGeneric(m.name), lat: Number.isFinite(first?.lat) ? first.lat : at.lat, lon: Number.isFinite(first?.lon) ? first.lon : at.lon, kind: m.kind, type: m.type, group, by: m.by, floors: b.floors ?? facts?.floors?.use ?? null, heightM: b.heightM ?? null, year: b.year ?? facts?.approved?.use ?? null, use: b.use ?? null, structure: facts?.structure?.use ?? null, structureText: facts?.structure?.text ?? null, entranceWall: null, facing: args.facing, tileCenter: index.tiles[m.tile]?.center, rank: first?.rank ?? 2, cls: first?.class ?? null, areaM2: Math.round(m.building.ring ? Math.abs(m.building.ring.reduce((s, [x, z], i) => { const [p, q] = m.building.ring[(i + 1) % m.building.ring.length]; return s + x * q - p * z; }, 0)) / 2 : 0), made: m });
  }
  // 손으로 이끈 전용 모형(models/json)이 맡은 명소는 사다리를 타지 않는다.
  const inUnits = new Set(units.flatMap(u => u.ids)), lostIds = new Set(lost.map(l => l.id)), guided = [...items.values()].filter(i => i.zone === zone && ['building', 'gate'].includes(i.kind) && !inUnits.has(i.id) && !lostIds.has(i.id)).map(i => ({ id: i.id, name: i.name }));
  return { units, lost, total, items, guided };
}
