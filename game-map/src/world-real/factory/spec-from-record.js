// 서울 건물 제작기 · 건물 기록(윤곽·층수·용도·구조·준공연도)에서 부품 조립 입력(spec)을 만든다.
// 외벽 종류는 index.js의 exteriorOf(설계 5.1·5.2의 50종 목록과 규칙)가 정하고, 이 파일은 그 값을 부품 입력으로 옮긴다.
import { hashId } from '../../mapped/spatial.js';
import { isTrading } from '../ground-floor.js';
import { cleanRing } from './parts-mesh.js';
import { exteriorOf, windowKind } from './index.js';
import { entranceType } from './exterior.js';

const pick = (list, key) => list[hashId(key) % list.length];
/** 마감 id → 부품 조립이 쓰는 벽 종류 분류. */
const roles = { glass: 'curtain', 'glass-block': 'masonry', panel: 'sheet', 'metal-rib': 'sheet', 'metal-cassette': 'metal', louver: 'metal' };

/** 윤곽 중심을 원점으로 옮긴 건물 spec. item은 지도 건물 기록({id, ring, heightM, floors, use, structure, year, roof, shops, name, settings}). */
export function specFromRecord(item, lib, options = {}) {
  const closed = cleanRing(item.ring), pts = closed.slice(0, -1);
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const move = ring => ring.map(([x, z]) => [+(x - cx).toFixed(3), +(z - cz).toFixed(3)]);
  const floors = Math.max(1, item.floors ?? Math.round(item.heightM / 3.2)), height = item.heightM;
  const year = item.year ?? 0, use = item.use ?? '', structure = item.structure ?? '', key = item.id;
  const ex = exteriorOf({ ...item, floors }), win = windowKind(ex.window).geometry;
  const hanok = ex.roof.shape === 'hanok', home = /주택/.test(use), trading = isTrading(item);
  const roofShape = ex.roof.shape, roof = roofShape === 'flat' ? 'flat' : roofShape === 'hanok' ? 'hanok' : 'pitched';
  const wallKind = ex.finish, role = roles[wallKind] ?? 'masonry';
  const curtain = win.style === 'curtain' || wallKind === 'glass';
  const windows = { ...win, style: curtain ? 'curtain' : win.style, reveal: win.reveal ?? .16 };
  const bands = curtain ? 'slab' : /concrete|metal|panel|stone/.test(wallKind) && floors > 2 ? 'slab' : 'trim';
  const fireStair = trading && floors >= 4 && floors <= 7 && year >= 1983 && year < 2006 && !curtain;
  const balconies = Boolean(win.balconies) || (home && floors >= 3 && /brick|stucco/.test(wallKind));
  // 기단이 지붕(콘크리트)과 같은 마감이면 석재로 바꿔 한 건물에 마감이 세 가지 이상 나오게 한다.
  const baseFinish = (ex.base?.finish ?? 'concrete') === 'concrete' && ex.roof.shape === 'flat' ? 'stone-rough' : ex.base?.finish ?? 'concrete';
  // 1층은 벽 몸통과 다른 마감(설계 5.3): 상가는 타일·석재, 벽돌 주택은 화강석, 나머지는 큰 판석. 한 층 건물은 그대로 둔다.
  const groundFinish = trading ? (wallKind === 'glass' || /metal|panel|louver/.test(wallKind) ? 'stone-large' : 'tile') : (curtain ? 'stone-large' : floors >= 2 ? (/brick/.test(wallKind) ? 'stone' : wallKind === 'stone-large' ? 'stone' : 'stone-large') : wallKind);
  const materials = {
    wall: { kind: wallKind === 'glass' ? 'stucco' : wallKind, color: ex.wall },
    groundWall: { kind: groundFinish, color: trading ? pick(['#d9d2c0', '#c8b99a', '#c9a89a', '#b9c1bf'], key + 'g') : ex.wall },
    base: { kind: baseFinish, color: ex.base?.color ?? '#8f897d' },
    trim: { kind: curtain || role === 'metal' ? 'metal-cassette' : 'concrete', color: ex.trim },
    frame: { kind: 'metal-cassette', color: ex.frame },
    fascia: { kind: 'metal-cassette', color: pick(['#2e3236', '#3d4a52', '#5a2d2a', '#d8d4c6'], key + 'f') },
    roof: ex.roof.shape === 'flat' ? { kind: 'concrete', color: ex.roof.color } : { kind: ex.roof.material === 'slate' ? 'slate' : 'roof-tile', color: ex.roof.color },
    curtainWall: { kind: 'glass', color: pick(['#8fb3c4', '#7d9aa8', '#9db4b3'], key) },
    spandrel: { kind: 'metal-cassette', color: '#6f777c' },
    curtainFin: { kind: 'metal-cassette', color: '#4a5155' },
  };
  // 설정의 입구 자리: 지도 윤곽의 변 k(ring[k]→ring[k+1])와 그 위의 at. 윤곽을 정리하면(곧은 꼭짓점·짧은 변 제거) 변 번호가 달라지므로
  // 그 점을 정리한 윤곽에서 가장 가까운 변 위에 옮기고, 문이 들어갈 수 있는 길이(1.6 m)가 안 되면 가장 가까운 충분히 긴 변으로 옮긴다.
  let fronts, entranceAt = item.settings?.entrance?.at, entrancePoint;
  // 입구 자료의 점(검증이 넘기는 item.__entrance.point, 조각 좌표)이 있으면 그 점이 문 자리다.
  if (item.__entrance?.point) entrancePoint = [item.__entrance.point[0] - cx, item.__entrance.point[1] - cz];
  const k = item.settings?.entrance?.wall;
  if (Number.isInteger(k) && k + 1 < item.ring.length) {
    const [ax, az] = item.ring[k], [bx, bz] = item.ring[k + 1], t = Number.isFinite(entranceAt) ? entranceAt : .5, px = ax + (bx - ax) * t - cx, pz = az + (bz - az) * t - cz;
    const local = move(closed), best = list => list.reduce((b, e) => !b || e.d < b.d ? e : b, undefined);
    const edges = local.slice(1).map((q, i) => { const [x0, z0] = local[i], [x1, z1] = q, L = Math.hypot(x1 - x0, z1 - z0) || 1, u = Math.max(0, Math.min(L, ((px - x0) * (x1 - x0) + (pz - z0) * (z1 - z0)) / L)); return { i, L, u, d: Math.hypot(x0 + (x1 - x0) * u / L - px, z0 + (z1 - z0) * u / L - pz) }; });
    const near = best(edges.filter(e => e.L >= 1.2)) ?? best(edges);
    if (near) { fronts = [near.i]; entranceAt = near.u / near.L; entrancePoint ??= [px, pz]; }
  }
  const names = (item.shops ?? []).filter(([storey]) => storey === 1).map(([, name]) => name);
  if (!names.length && item.name && trading) names.push(item.name);
  const allNames = (item.shops ?? []).map(([, name]) => name);
  return {
    id: item.id, origin: [cx, cz], baseY: options.baseY ?? 0, point: [0, 0],
    ring: move(closed), holes: (item.holes ?? []).filter(h => h?.length > 3).map(h => move(cleanRing(h))),
    floors, height, year, use, structure, roof, roofShape, roofRise: ex.roof.riseM,
    fronts, entrance: { type: item.settings?.entrance?.type ?? entranceType(item), at: entranceAt, point: entrancePoint },
    plinthHeight: ex.base?.heightM ?? .55, parapet: roof === 'flat' ? (ex.roof.parapetM ?? (floors >= 5 ? 1.1 : .9)) : 0, parapetWidth: .2,
    groundHeight: trading ? 3.9 : home ? 3.0 : 3.5,
    materials, windows, bands, corners: false, balconies, fireStair, unitShare: home ? .3 : .22,
    ground: { kind: trading && roofShape !== 'hanok' ? 'shop' : 'house', names: [...new Set([...names, ...allNames])].filter(n => n.length <= 8).slice(0, 6), bay: 3.4 },
    exterior: ex,
    summary: { wallKind, preset: ex.preset, window: ex.window, wear: +ex.wear.toFixed(2), dirt: +ex.dirt.toFixed(2) },
  };
}
