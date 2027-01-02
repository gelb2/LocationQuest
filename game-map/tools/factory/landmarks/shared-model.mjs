// 정본: [청량리 구역 건물 · 명소 잇기](../../../../design/landmarks/CHEONGNYANGNI-CANON.md#명소-잇기)
// 전용 모형이 없는 명소의 공용 모형: 정면, 외벽 색, 생김새의 씨앗을 건물에서 정한다. instances.mjs와 run/link-models.mjs가 함께 쓴다.
import { readFileSync } from 'node:fs';
import { faces } from '../../../src/world-real/jongno/facade-kit.js';
import { dedupeRing } from '../../../src/mapped/building-settings.js';
import { signless } from './faith.mjs';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const raw = read('../../../src/world-real/factory/presets.json'), presets = new Map((raw.presets ?? raw).map(p => [p.id, p]));
// 실제 사진에서 본 외벽. 자동 설정보다 먼저다.
const seenWalls = read('seen.json');

export const skinOf = (preset, name) => {
  if (seenWalls[name]) { const { from, ...skin } = seenWalls[name]; return skin; }
  const p = presets.get(preset); return p && { finish: p.finish, wall: p.wall, trim: p.trim, frame: p.frame, window: p.window };
};

/** 간판에 적는 이름. 괄호와 종류뿐인 이름은 걸지 않는다. */
export const shown = name => name.replace(/\s*\(.*\)\s*/u, '').replace(/^무명.*|^(기타 )?(청사|도서관|시설|공공청사|체육시설|연구시설|학교시설|주민센터|파출소|학교|문화시설|사회복지시설|공공청사시설|청소년수련시설)( 기타)?$/u, '').replace(/(운동장|어린이놀이터|재활용품집하장)$/u, '').replace(/^지방자치단체.*/u, '').slice(0, 16);

/** 정면은 현관 벽, 그 벽이 4m보다 짧으면 가장 긴 벽이 보는 방향(북 0, 동 90). */
export function facingOf(ring, wall) {
  const edges = faces(ring), door = edges[wall], front = door && door.length >= 4 ? door : edges.reduce((best, e) => e.length > best.length ? e : best);
  return Math.round((Math.atan2(front.nx, -front.nz) * 180 / Math.PI + 360) % 360);
}

export const seedOf = key => [...key].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 99991, 7);

/** 발행한 건물 설정에서 만드는 공용 모형. */
export function sharedModel({ key, name, landmark, type, ring, settings }) {
  const hall = signless(type, name, '');
  return { v: 1, name, landmark, building: key, ops: [{ op: 'module', id: 'landmark', at: [0, 0, 0], turn: 0, args: { type, name: hall ? '' : shown(name), ...(hall ? { hall: true } : {}), facing: facingOf(dedupeRing(ring), settings.entrance?.wall), skin: skinOf(settings.facade?.preset, name), seed: seedOf(key) } }], landmarks: [landmark] };
}
