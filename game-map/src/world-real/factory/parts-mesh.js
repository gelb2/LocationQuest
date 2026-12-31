// 서울 건물 제작기 · 부품 메쉬 조립. 건물 윤곽(미터), 층수, 재질을 받아 기단·1층·벽·창·문·처마·지붕·옥상 설비·간판·배관·난간을 만든다.
// 있는 코드를 부른다: faces/offset/panel(facade-kit), triangulate(geometry), tiledRoof(mapped/roof-forms), homeFixtures·lowHome(roof-props·residential-roofs),
// containsPoint(polygon-coverage), Parts(parts), mergeGeoParts(mesh-utils, soup.js를 거쳐). 없는 것(창 깊이 열림, 쇼윈도, 난간 등)만 여기서 더한다.
/* global process */
import * as THREE from 'three';
import { faces, offset as plainInset } from '../jongno/facade-kit.js';

/**
 * 윤곽을 metres만큼 안으로(음수면 밖으로) 민다. 지도의 offset은 0.1 m 이하의 짧은 변을 빼고 세어 꼭짓점 수가 어긋나므로(짧은 변이 있는 윤곽에서 오류),
 * 짧은 변이 있으면 꼭짓점마다 0.1 m 넘게 떨어진 앞뒤 꼭짓점으로 법선을 잡아 같은 꼭짓점 수를 돌려준다.
 */
function inset(ring, metres) {
  const loop = ring.slice(0, -1), n = loop.length, shortEdge = loop.some((p, i) => Math.hypot(loop[(i + 1) % n][0] - p[0], loop[(i + 1) % n][1] - p[1]) <= .1);
  if (!shortEdge) return plainInset(ring, metres);
  const area = loop.reduce((a, p, i) => a + (p[0] * loop[(i + 1) % n][1] - loop[(i + 1) % n][0] * p[1]), 0) / 2, positive = area > 0;
  const far = (i, step) => { for (let k = 1; k < n; k++) { const q = loop[(i + step * k + n * k) % n]; if (Math.hypot(q[0] - loop[i][0], q[1] - loop[i][1]) > .1) return q; } return loop[(i + step + n) % n]; };
  const normal = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, tx = dx / l, tz = dz / l; return [positive ? tz : -tz, positive ? -tx : tx]; };
  const moved = loop.map((p, i) => {
    const before = normal(far(i, -1), p), after = normal(p, far(i, 1)), nx = before[0] + after[0], nz = before[1] + after[1], size = Math.hypot(nx, nz) || 1, scale = metres / Math.max(.35, (nx * after[0] + nz * after[1]) / size);
    return [p[0] - nx / size * scale, p[1] - nz / size * scale];
  });
  return [...moved, moved[0]];
}
import { GeometryBatch, triangulate } from '../geometry.js';
import { tiledRoof } from '../../mapped/roof-forms.js';
import { drawRoof, riseOf } from './roof-shapes.js';
import { containsPoint } from '../../mapped/polygon-coverage.js';
import { hashId } from '../../mapped/spatial.js';
import { seeded } from '../mesh-utils.js';
import { Parts } from '../parts.js';
import { KINDS, REPEAT, layerOf } from './texture-synth.js';
import { wearOf } from './material-library.js';
import { Soup, mergeParts } from './soup.js';

const EPS = 1e-6;
/** 출입구 열 종류의 문 열림 크기(m). none은 문을 두지 않는 것이 아니라 steel로 둔다: 건물마다 출입구는 하나 이상이다. */
const DOORS = { glass: { width: 1.8, height: 2.3 }, steel: { width: 1.0, height: 2.1 }, shops: { width: 1.8, height: 2.3 }, shutter: { width: 3.0, height: 2.6 }, pilotis: { width: 5.0, height: 3.0, depth: .7 }, canopy: { width: 2.2, height: 2.4 }, arch: { width: 1.4, height: 2.3 }, gate: { width: 1.6, height: 2.1 }, open: { width: 1.6, height: 2.4, depth: .5 } };
const up = [0, 1, 0];

/** 짧은 변과 거의 곧은 꼭짓점을 없앤다. 측량 때문에 쪼개진 곧은 벽은 한 변이 되어 창과 무늬가 이어진다. */
export function cleanRing(ring, shortest = .15) {
  let pts = (ring.at(0)[0] === ring.at(-1)[0] && ring.at(0)[1] === ring.at(-1)[1] ? ring.slice(0, -1) : ring.slice()).map(p => [p[0], p[1]]);
  // 꼭짓점을 이웃 둘을 잇는 선에서 3 cm(짧은 변이면 8 cm) 안이면 없앤다: 모양은 그만큼만 바뀌므로 원본 도형과의 겹침이 거의 그대로다.
  for (let pass = 0; pass < 12 && pts.length > 3; pass++) {
    let worst = -1, best = Infinity;
    pts.forEach((p, i) => {
      const a = pts.at(i - 1), b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dz = b[1] - a[1], span = Math.hypot(dx, dz) || 1;
      const dist = Math.abs((p[0] - a[0]) * dz - (p[1] - a[1]) * dx) / span, short = Math.min(Math.hypot(p[0] - a[0], p[1] - a[1]), Math.hypot(b[0] - p[0], b[1] - p[1])) < shortest;
      if (dist < (short ? .08 : .03) && dist < best) { best = dist; worst = i; }
    });
    if (worst < 0) break;
    pts.splice(worst, 1);
  }
  return [...pts, pts[0]];
}

const at = (e, u, y, d = 0) => [e.a[0] + e.tx * u + e.nx * d, y, e.a[1] + e.tz * u + e.nz * d];
const range = (a, b) => b - a;

/** 부품이 쓰는 도구 모음. 한 건물에 하나. */
export function makeContext(spec, lib) {
  // 안뜰(구멍)의 둘레도 벽을 세운다. 법선은 구멍 안(빈 곳)을 향한다. 문·간판·옥상 설비를 놓는 변은 바깥 둘레만 쓴다.
  const outer = faces(spec.ring), holeEdges = (spec.holes ?? []).filter(h => h?.length > 3).flatMap(h => faces(h).map(e => ({ ...e, nx: -e.nx, nz: -e.nz, hole: true })));
  const edges = [...outer, ...holeEdges].map((e, i) => ({ ...e, i,
    // 낱장이 변의 시작에서 온전하게 시작하도록 UV를 맞춘다(모서리에서 잘린 낱장 방지). 높이는 땅에서 잰다.
    off: [-(e.a[0] * e.nz - e.a[1] * e.nx), 0], phase: 0 })), outerEdges = edges.slice(0, outer.length);
  const rand = seeded(hashId(spec.id) + 7);
  // 변 끝에서 2 cm 미만으로 잘린 낱장이 남으면 무늬를 반 낱장 밀어 모서리에서 반쯤 잘린 낱장이 오게 한다.
  const unit = KINDS.find(k => k.id === spec.materials.wall.kind)?.unitM?.[0];
  if (unit) { const cell = REPEAT / Math.max(1, Math.round(REPEAT / unit)); for (const e of edges) { const rest = e.length % cell; if (rest > 1e-6 && rest < .02) { e.phase = cell / 2; e.off[0] -= e.phase; } } }
  const storeys = Math.max(1, spec.floors), gh = storeys === 1 ? spec.height : Math.min(spec.groundHeight ?? 3.6, spec.height / storeys * 1.25 + .2);
  const sh = storeys === 1 ? spec.height : (spec.height - gh) / (storeys - 1);
  const wears = {};
  const role = name => {
    const m = spec.materials[name] ?? spec.materials.wall;
    wears[name] ??= wearOf({ year: spec.year, use: spec.use, kind: m.kind, floors: spec.floors, wideRoad: spec.wideRoad });
    return { layer: layerOf[m.kind], tint: m.tint ?? lib.tintFor(m.kind, m.color ?? '#ffffff', .3, 7), wear: wears[name].wear, dirt: wears[name].dirt, kind: m.kind };
  };
  const log = { edges: edges.map(e => ({ phase: e.phase, length: e.length, openings: 0, bands: 0, pipes: 0, units: 0, rails: 0, signs: 0, doors: 0, relief: 0 })), counts: {} };
  const longest = outerEdges.reduce((best, e) => e.length > best.length ? e : best, outerEdges[0]);
  const byLength = [...outerEdges].sort((a, b) => b.length - a.length), fronts = (byLength.filter(e => e.length > 4).length ? byLength.filter(e => e.length > 4) : byLength.filter(e => e.length > 2.2)).slice(0, 2);
  // 문이 놓일 벽: 지정한 벽(길이 1.6 m 이상), 짧으면 입구 점에서 가장 가까운 충분히 긴 벽, 지정이 없으면 길에 닿는 가장 긴 벽.
  const wanted = (spec.fronts ? spec.fronts.map(i => edges[i]).filter(Boolean) : fronts)[0], pt = spec.entrance?.point;
  const distTo = e => { if (!pt) return 0; const u = Math.max(0, Math.min(e.length, (pt[0] - e.a[0]) * e.tx + (pt[1] - e.a[1]) * e.tz)); return Math.hypot(e.a[0] + e.tx * u - pt[0], e.a[1] + e.tz * u - pt[1]); };
  const entryEdge = wanted && wanted.length >= 1.2 ? wanted : [...outerEdges].filter(e => e.length >= 1.2).sort((a, b) => distTo(a) - distTo(b) || b.length - a.length)[0] ?? wanted ?? [...outerEdges].sort((a, b) => b.length - a.length)[0] ?? longest;
  const entranceType = spec.entrance?.type && spec.entrance.type !== 'none' ? (spec.entrance.type === 'shops' ? 'glass' : spec.entrance.type) : spec.ground.kind === 'shop' ? 'glass' : 'steel';
  return { spec, lib, edges, rand, entryEdge, entranceType, H: spec.height, gh, sh, storeys, role, log, longest, fronts: spec.fronts ? spec.fronts.map(i => edges[i]).filter(Boolean) : fronts, parts: [], propsRoot: new Parts(), signSpots: [] };
}

const floorY = (ctx, f) => f === 0 ? 0 : ctx.gh + (f - 1) * ctx.sh;

/** 면 하나. u0..u1, y0..y1은 변 위의 미터. d는 벽면에서 나온 깊이. */
function quad(S, ctx, e, u0, u1, y0, y1, d, role, extra = {}) {
  const r = ctx.role(role), t = extra.tint ?? r.tint, lo = extra.shade ?? [1, 1, 1];
  const tint = extra.stain ? [t, t, t.map((v, i) => v * extra.stain), t.map((v, i) => v * extra.stain)] : t.map((v, i) => v * lo[i]);
  S.poly([at(e, u0, y0, d), at(e, u1, y0, d), at(e, u1, y1, d), at(e, u0, y1, d)], { layer: r.layer, tint, wear: r.wear, dirt: r.dirt, drop: Math.max(0, ctx.H - y1), off: e.off, hint: [e.nx, 0, e.nz], part: extra.part });
}

/** 벽에 붙은 상자: 앞면 + 네 옆면(벽에 닿은 뒷면은 안 그린다). d0 = 벽 쪽, d1 = 바깥. */
function slab(S, ctx, e, u0, u1, y0, y1, d0, d1, role, extra = {}) {
  const r = ctx.role(role), tint = extra.tint ?? r.tint, base = { layer: r.layer, tint, wear: r.wear, dirt: r.dirt, drop: Math.max(0, ctx.H - y1), off: e.off, part: extra.part };
  const t = [e.tx, 0, e.tz], n = [e.nx, 0, e.nz];
  S.poly([at(e, u0, y0, d1), at(e, u1, y0, d1), at(e, u1, y1, d1), at(e, u0, y1, d1)], { ...base, hint: n });
  S.poly([at(e, u0, y0, d0), at(e, u0, y0, d1), at(e, u0, y1, d1), at(e, u0, y1, d0)], { ...base, hint: t.map(v => -v) });
  S.poly([at(e, u1, y0, d0), at(e, u1, y0, d1), at(e, u1, y1, d1), at(e, u1, y1, d0)], { ...base, hint: t });
  S.poly([at(e, u0, y1, d0), at(e, u1, y1, d0), at(e, u1, y1, d1), at(e, u0, y1, d1)], { ...base, hint: up });
  S.poly([at(e, u0, y0, d0), at(e, u1, y0, d0), at(e, u1, y0, d1), at(e, u0, y0, d1)], { ...base, hint: [0, -1, 0] });
}

/** y0..y1 띠를 열린 곳(openings)만 빼고 면으로 채운다. 창 아래 칸은 빗물 자국(stain)이 지게 한다. */
function cutBand(S, ctx, e, y0, y1, openings, role, part) {
  const ys = [...new Set([y0, y1, ...openings.flatMap(o => [o.y0, o.y1]).filter(y => y > y0 + EPS && y < y1 - EPS)])].sort((a, b) => a - b);
  for (let k = 0; k + 1 < ys.length; k++) {
    const ya = ys[k], yb = ys[k + 1];
    const active = openings.filter(o => o.y0 <= ya + EPS && o.y1 >= yb - EPS).sort((a, b) => a.u0 - b.u0);
    const emit = (u0, u1) => {
      if (u1 - u0 < .01) return;
      const below = openings.filter(o => Math.abs(o.y0 - yb) < .02 && o.u1 > u0 && o.u0 < u1 && o.kind === 'window');
      if (!below.length) return quad(S, ctx, e, u0, u1, ya, yb, 0, role, { part });
      let cursor = u0;
      for (const o of below) {
        const a = Math.max(u0, o.u0 - .08), b = Math.min(u1, o.u1 + .08);
        if (a > cursor + .01) quad(S, ctx, e, cursor, a, ya, yb, 0, role, { part });
        quad(S, ctx, e, a, b, ya, yb, 0, role, { part, stain: .66 });
        cursor = b;
      }
      if (u1 > cursor + .01) quad(S, ctx, e, cursor, u1, ya, yb, 0, role, { part });
    };
    let cursor = 0;
    for (const o of active) { if (o.u0 > cursor) emit(cursor, o.u0); cursor = Math.max(cursor, o.u1); }
    if (cursor < e.length) emit(cursor, e.length);
  }
}

// ---------------------------------------------------------------- 창 배치
/** 변마다·층마다 창 자리. 가장자리에서 margin 안쪽에 같은 간격으로. */
export function windowLayout(ctx) {
  const { spec, edges, storeys, sh, gh } = ctx, w = spec.windows, out = edges.map(() => []);
  if (w.style === 'curtain' || w.style === 'none') return out;
  for (const e of edges) {
    // 좁은 벽(1.4 m 이상)도 창 하나는 낸다: 창 폭을 벽에 맞춰 줄인다.
    if (e.length < 1.4 && !spec.forced?.[e.i] && e !== ctx.longest) continue;
    for (let f = 1; f < storeys; f++) {
      const y = floorY(ctx, f), sill = Math.min(w.sill, sh - .9), head = Math.min(sill + w.height, sh - .35);
      if (head - sill < .4) continue;
      if (w.style === 'ribbon') {
        const m = .8, count = Math.max(1, Math.round((e.length - 2 * m) / w.bay));
        out[e.i].push({ u0: m, u1: e.length - m, y0: y + sill, y1: y + head, kind: 'window', f, ribbon: Math.max(1, Math.round((e.length - 2 * m) / 1.5)), count });
        continue;
      }
      const margin = Math.max(.8, w.width / 2 + .45), avail = e.length - 2 * margin, n = Math.floor(avail / w.bay) + 1;
      if (avail < -.01 || n < 1) { const ww = Math.min(w.width, e.length - .6); if (ww >= .5) out[e.i].push({ u0: (e.length - ww) / 2, u1: (e.length + ww) / 2, y0: y + sill, y1: y + head, kind: 'window', f }); continue; }
      for (let k = 0; k < n; k++) {
        const c = n === 1 ? e.length / 2 : margin + avail * k / (n - 1);
        out[e.i].push({ u0: c - w.width / 2, u1: c + w.width / 2, y0: y + sill, y1: y + head, kind: 'window', f });
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- 부품
function plinth(ctx, S) {
  const { spec, edges, log } = ctx, top = spec.plinthHeight ?? .55;
  for (const e of edges) {
    if (e.length < .6) continue;
    slab(S.facade, ctx, e, -.02, e.length + .02, -.3, top, 0, .05, 'base', { part: 'plinth' });
    // 윗면의 물끊기 턱.
    slab(S.facade, ctx, e, -.03, e.length + .03, top, top + .06, 0, .075, 'trim', { part: 'plinth' });
    log.edges[e.i].relief++;
  }
}

function groundFloor(ctx, S) {
  const { spec, edges, gh, log, rand } = ctx, shop = spec.ground.kind === 'shop';
  const w = spec.windows;
  ctx.shopFronts = [];
  ctx.entrance = undefined;
  edges.forEach(e => {
    const openings = [], front = ctx.fronts.includes(e) && e.length > 2.2;
    const items = [];
    if (shop && front) {
      const piers = .38, bay = spec.ground.bay ?? 3.4, count = Math.max(1, Math.round((e.length - .8) / bay)), pitch = (e.length - .8) / count, kick = .5, top = Math.min(gh - 1.0, 2.75);
      // 문 칸: 이 벽이 문을 낼 벽이고 입구 점이 있으면 점에서 가장 가까운 칸, 아니면 건물키 해시로 정한 칸.
      const pt = e === ctx.entryEdge ? spec.entrance?.point : undefined, along = pt ? (pt[0] - e.a[0]) * e.tx + (pt[1] - e.a[1]) * e.tz : undefined;
      const doorBay = along === undefined ? hashId(spec.id + 'door') % count : Array.from({ length: count }, (_, k) => k).reduce((b, k) => Math.abs(.4 + (k + .5) * pitch - along) < Math.abs(.4 + (b + .5) * pitch - along) ? k : b, 0);
      for (let k = 0; k < count; k++) {
        const u0 = .4 + k * pitch + piers / 2, u1 = .4 + (k + 1) * pitch - piers / 2, door = k === doorBay;
        const o = { u0, u1, y0: door ? .15 : kick, y1: top, kind: door ? 'door' : 'shop', bay: k, ...door && { type: 'glass' } };
        openings.push(o); items.push(o);
      }
      ctx.shopFronts.push({ e, items, top });
      ctx.log.counts.shopFronts = (ctx.log.counts.shopFronts ?? 0) + 1;
    } else if (e.length > 1.5 && gh > 2.1 && w.style !== 'none') {
      // 주택·뒷면의 1층: 창은 위층보다 조금 높이 달고, 길쪽 가장 긴 벽에는 현관을 낸다.
      const n = Math.max(0, Math.floor((e.length - 1.4) / (w.bay * 1.05)) + (e.length >= w.width + 1.2 ? 1 : 0));
      const slots = Math.max(n, spec.forced?.[e.i] ? 1 : 0), m = Math.min(e.length / 2, Math.min(w.width, 1.4) / 2 + .45);
      for (let k = 0; k < slots; k++) {
        const c = slots === 1 ? e.length / 2 : m + (e.length - 2 * m) * k / (slots - 1), ww = Math.min(w.width, 1.4);
        if (c - ww / 2 < .35 || c + ww / 2 > e.length - .35) continue;
        const y1 = Math.min(gh - .35, .95 + w.height), o = { u0: c - ww / 2, u1: c + ww / 2, y0: Math.max(.3, Math.min(.95, y1 - .7)), y1, kind: 'window', f: 0 }; openings.push(o); items.push(o);
      }
    }
    // 모든 건물에 출입구가 하나 이상: 길에 닿는 가장 긴 벽(없으면 가장 긴 벽)에 설정의 종류로 낸다. 창과 겹치면 창을 뺀다.
    if (e === ctx.entryEdge && !openings.some(o => o.kind === 'door')) {
      const type = ctx.entranceType, d = DOORS[type] ?? DOORS.steel, width = Math.min(d.width, Math.max(.8, e.length - .8)), at0 = spec.entrance?.at ?? .5;   // 입구 자료가 없으면 길쪽 가장 긴 벽의 가운데(설계 5.3)
      // 입구 자료의 점이 있으면 그 점을 이 벽에 내린 자리, 없으면 설정의 at.
      const pt = spec.entrance?.point, along = pt ? (pt[0] - e.a[0]) * e.tx + (pt[1] - e.a[1]) * e.tz : e.length * at0;
      const c = Math.min(e.length - width / 2 - .3, Math.max(width / 2 + .3, along));
      for (let i = openings.length - 1; i >= 0; i--) if (openings[i].u1 > c - width / 2 - .3 && openings[i].u0 < c + width / 2 + .3) { items.splice(items.indexOf(openings[i]), 1); openings.splice(i, 1); }
      const o = { u0: c - width / 2, u1: c + width / 2, y0: .15, y1: Math.min(gh - .3, d.height), kind: 'door', bay: 0, type, depth: d.depth ?? .14 }; openings.push(o); items.push(o);
    }
    const door = openings.find(o => o.kind === 'door');
    if (door && !ctx.entrance) ctx.entrance = { e, o: door, type: door.type ?? (shop && front ? 'shops' : ctx.entranceType) };
    e.ground = { openings, front };
    cutBand(S.facade, ctx, e, 0, gh, openings, 'groundWall', 'groundFloor');
    log.edges[e.i].openings += openings.length;
  });

  const frame = 'frame';
  for (const e of edges) for (const o of e.ground.openings) {
    const depth = o.depth ?? .14, { u0, u1, y0, y1 } = o, isShop = o.kind === 'shop', isDoor = o.kind === 'door';
    // 깊이: 벽 안쪽으로 물러선 문틀·창틀.
    quad(S.facade, ctx, e, u0, u1, y0, y1, -depth, 'frame', { part: 'groundFloor', tint: [.2, .2, .2] });
    const side = (ua, ub, ya, yb, hint, pts) => S.facade.poly(pts, { ...ctx.role('groundWall'), off: e.off, hint, part: 'groundFloor', drop: ctx.H - yb });
    const t = [e.tx, 0, e.tz];
    side(0, 0, 0, 0, t, [at(e, u0, y0, 0), at(e, u0, y0, -depth), at(e, u0, y1, -depth), at(e, u0, y1, 0)]);
    side(0, 0, 0, 0, t.map(v => -v), [at(e, u1, y0, 0), at(e, u1, y0, -depth), at(e, u1, y1, -depth), at(e, u1, y1, 0)]);
    side(0, 0, 0, 0, [0, -1, 0], [at(e, u0, y1, 0), at(e, u1, y1, 0), at(e, u1, y1, -depth), at(e, u0, y1, -depth)]);
    side(0, 0, 0, 0, up, [at(e, u0, y0, 0), at(e, u1, y0, 0), at(e, u1, y0, -depth), at(e, u0, y0, -depth)]);
    const g = S.glass, tone = isShop ? [.22, .27, .29] : isDoor ? [.12, .15, .16] : [.14, .17, .19];
    const grad = [tone, tone, tone.map(v => v * 1.5), tone.map(v => v * 1.5)];
    // 문 유리는 어떤 열림에서도 바닥 0.15 m에서 높이 2.0 m다(검증이 문 자리를 이 면에서 잰다). 그 위는 문틀 위창(인방)이다.
    const gy1 = isDoor ? y0 + 2.0 : y1;
    g.poly([at(e, u0, y0, -depth + .05), at(e, u1, y0, -depth + .05), at(e, u1, gy1, -depth + .05), at(e, u0, gy1, -depth + .05)], { tint: grad, hint: [e.nx, 0, e.nz], part: 'glass' });
    if (isDoor && y1 > gy1 + .05) slab(S.facade, ctx, e, u0, u1, gy1, y1, -depth, -depth + .06, 'frame', { part: 'groundFloor', tint: [.16, .17, .18] });
    if (o.type === 'shutter') {
      // 말아 올리는 셔터: 골판 면과 위의 상자.
      S.facade.poly([at(e, u0, y0, -depth + .06), at(e, u1, y0, -depth + .06), at(e, u1, y1, -depth + .06), at(e, u0, y1, -depth + .06)], { layer: layerOf['metal-rib'], tint: ctx.lib.tintFor('metal-rib', '#9aa3a6', .3, 7), hint: [e.nx, 0, e.nz], part: 'groundFloor', wear: .3, dirt: .3 });
      slab(S.facade, ctx, e, u0 - .1, u1 + .1, y1, y1 + .25, -depth, .22, 'trim', { part: 'groundFloor' });
      log.edges[e.i].doors++;
      continue;
    }
    if (o.type === 'open') { slab(S.facade, ctx, e, u0 - .25, u0, 0, y1 + .25, -depth, .15, 'trim', { part: 'groundFloor' }); slab(S.facade, ctx, e, u1, u1 + .25, 0, y1 + .25, -depth, .15, 'trim', { part: 'groundFloor' }); slab(S.facade, ctx, e, u0 - .25, u1 + .25, y1, y1 + .25, -depth, .15, 'trim', { part: 'groundFloor' }); log.edges[e.i].doors++; continue; }
    if (o.type === 'pilotis') {
      // 필로티: 기둥 사이가 트인 주차 칸. 기둥 둘과 위 보.
      for (const u of [u0 - .15, u1 - .15]) slab(S.facade, ctx, e, u, u + .3, 0, y1 + .3, -depth, .12, 'trim', { part: 'groundFloor' });
      slab(S.facade, ctx, e, u0 - .15, u1 + .15, y1, y1 + .3, -depth, .12, 'trim', { part: 'groundFloor' });
      log.edges[e.i].doors++; continue;
    }
    // 프레임: 사방 테두리 + 가운데 문설주.
    const fw = isShop || isDoor ? .06 : .05, fd = -depth + .02, fo = -depth + .09;
    slab(S.facade, ctx, e, u0, u1, y0, y0 + fw, fd, fo, frame, { part: 'groundFloor', tint: [.16, .17, .18] });
    slab(S.facade, ctx, e, u0, u1, y1 - fw, y1, fd, fo, frame, { part: 'groundFloor', tint: [.16, .17, .18] });
    slab(S.facade, ctx, e, u0, u0 + fw, y0, y1, fd, fo, frame, { part: 'groundFloor', tint: [.16, .17, .18] });
    slab(S.facade, ctx, e, u1 - fw, u1, y0, y1, fd, fo, frame, { part: 'groundFloor', tint: [.16, .17, .18] });
    const split = isShop ? Math.max(1, Math.round((u1 - u0) / 1.1)) : isDoor ? 2 : Math.round((u1 - u0) / .75);
    for (let k = 1; k < split; k++) { const c = u0 + (u1 - u0) * k / split; slab(S.facade, ctx, e, c - .025, c + .025, y0, y1, fd, fo, frame, { part: 'groundFloor', tint: [.16, .17, .18] }); }
    if (isShop) slab(S.facade, ctx, e, u0, u1, y0 + (y1 - y0) * .66, y0 + (y1 - y0) * .66 + .045, fd, fo, frame, { part: 'groundFloor', tint: [.16, .17, .18] });
    if (isDoor) {
      // 손잡이, 문턱.
      ctx.propsRoot.bar(at(e, u0 + (u1 - u0) * .56, y0 + 1.0, -depth + .13), at(e, u0 + (u1 - u0) * .56, y0 + 1.5, -depth + .13), .018, '#b9bcbd', { metal: .9, rough: .3 });
      slab(S.facade, ctx, e, u0 - .1, u1 + .1, -.05, .12, -depth + .1, .5, 'trim', { part: 'groundFloor' });
      log.edges[e.i].doors++;
    } else {
      slab(S.facade, ctx, e, u0 - .06, u1 + .06, y0 - .07, y0, -depth, .08, 'trim', { part: 'groundFloor' });
    }
  }
}

function shopfronts(ctx, S) {
  const { shopFronts = [], spec, log, gh } = ctx;
  // 같은 상호는 한 번만 쓴다: 상호 하나가 칸 여러 개를 묶어 큰 간판 하나가 되고, 상호가 모자란 칸은 간판 없는 빈 유리로 둔다.
  const names = [...new Set(spec.ground.names ?? [])];
  // 천 차양은 오래된 소규모 상가(2000년 전, 4층 이하 근린·판매)에서 칸의 절반쯤에만 단다. 업무·숙박·교육·커튼월에는 없다.
  const awnings = /근린|판매/.test(spec.use) && spec.year && spec.year < 2000 && spec.floors <= 4 && spec.windows.style !== 'curtain' ? .5 : 0;
  for (const { e, items, top } of shopFronts) {
    const bandLow = top + .08, bandHigh = Math.min(gh - .05, top + .95), bays = items.filter(o => o.kind !== 'door');
    slab(S.facade, ctx, e, .05, e.length - .05, bandLow, bandHigh, 0, .16, 'fascia', { part: 'signs' });
    slab(S.facade, ctx, e, .05, e.length - .05, bandHigh, bandHigh + .08, 0, .22, 'trim', { part: 'signs' });
    slab(S.facade, ctx, e, .05, e.length - .05, -.02, .5, 0, .06, 'base', { part: 'groundFloor' });
    if (names.length) {
      const per = Math.max(1, Math.floor(bays.length / names.length)), boards = Math.min(names.length, bays.length);
      for (let j = 0; j < boards; j++) {
        const group = bays.slice(j * per, j === boards - 1 && boards * per < bays.length ? bays.length : (j + 1) * per).filter(Boolean);
        if (!group.length) continue;
        ctx.signSpots.push({ e, u0: group[0].u0 - .1, u1: group.at(-1).u1 + .1, y0: bandLow + .08, y1: bandHigh - .08, d: .165, name: names[j], k: j });
        log.edges[e.i].signs++;
      }
    }
    bays.forEach((o, k) => {
      if (!awnings || hashId(spec.id + 'awn' + k + ':' + e.i) % 100 >= awnings * 100) return;
      const stripes = 6, colors = [[.85, .2, .15], [.95, .93, .86]], col = hashId(spec.id + 'awc' + k) % 2 ? colors : [[.12, .35, .6], [.95, .93, .86]];
      for (let s = 0; s < stripes; s++) {
        const a = o.u0 - .1 + (o.u1 - o.u0 + .2) * s / stripes, b = o.u0 - .1 + (o.u1 - o.u0 + .2) * (s + 1) / stripes, tint = col[s % 2];
        S.facade.poly([at(e, a, top + .02, .16), at(e, b, top + .02, .16), at(e, b, top - .42, 1.0), at(e, a, top - .42, 1.0)], { layer: layerOf.stucco, tint, hint: [e.nx, .7, e.nz], part: 'awning', wear: .1 });
        S.facade.poly([at(e, a, top - .42, 1.0), at(e, b, top - .42, 1.0), at(e, b, top - .66, 1.0), at(e, a, top - .66, 1.0)], { layer: layerOf.stucco, tint, hint: [e.nx, 0, e.nz], part: 'awning', wear: .1 });
      }
      log.edges[e.i].relief++;
    });
  }
}

function entrance(ctx, S) {
  const { entrance: ent, spec } = ctx;
  if (!ent) return;
  const { e, o } = ent, c = (o.u0 + o.u1) / 2, ww = o.u1 - o.u0, type = ent.type, hw = ww / 2;
  const P = ctx.propsRoot, turn = Math.atan2(-e.tz, e.tx);
  if (type === 'canopy') {
    // 두 기둥이 받친 큰 처마: 2.4 m 나온다.
    slab(S.facade, ctx, e, c - hw - .6, c + hw + .6, o.y1 + .3, o.y1 + .52, 0, 2.4, 'trim', { part: 'entrance' });
    for (const side of [-1, 1]) slab(S.facade, ctx, e, c + side * (hw + .4) - .12, c + side * (hw + .4) + .12, -.3, o.y1 + .3, 2.0, 2.24, 'trim', { part: 'entrance' });
  } else if (type === 'arch') {
    // 문 위의 반원 인방: 열 개의 부채꼴 조각.
    const rim = hw + .25, steps = 10;
    for (let k = 0; k < steps; k++) {
      const a0 = Math.PI * k / steps, a1 = Math.PI * (k + 1) / steps, pt = (a, r) => at(e, c + Math.cos(a) * r, o.y1 + Math.sin(a) * r, .04);
      S.facade.poly([pt(a0, hw), pt(a0, rim), pt(a1, rim), pt(a1, hw)], { layer: ctx.role('trim').layer, tint: ctx.role('trim').tint, wear: ctx.role('trim').wear, dirt: ctx.role('trim').dirt, off: e.off, hint: [e.nx, 0, e.nz], part: 'entrance' });
      S.glass.poly([at(e, c, o.y1, -.1), pt(a0, hw), pt(a1, hw)], { tint: [.1, .13, .14], hint: [e.nx, 0, e.nz], part: 'glass' });
    }
  } else if (type === 'gate') {
    // 대문: 집 앞 1.8 m에 선 담과 철제 두 쪽 문, 위의 작은 지붕.
    const gap = hw + .1;
    for (const [a, b] of [[Math.max(0, c - 5), c - gap], [c + gap, Math.min(e.length, c + 5)]]) if (b - a > .4) slab(S.facade, ctx, e, a, b, 0, 1.7, 1.7, 1.95, 'base', { part: 'entrance' });
    for (const side of [-1, 1]) slab(S.facade, ctx, e, c + side * gap - .15, c + side * gap + .15, 0, 2.3, 1.65, 2.0, 'base', { part: 'entrance' });
    slab(S.facade, ctx, e, c - gap - .3, c + gap + .3, 2.3, 2.5, 1.5, 2.3, 'trim', { part: 'entrance' });
    S.facade.poly([at(e, c - hw, .1, 1.78), at(e, c + hw, .1, 1.78), at(e, c + hw, 2.1, 1.78), at(e, c - hw, 2.1, 1.78)], { layer: layerOf['metal-cassette'], tint: ctx.lib.tintFor('metal-cassette', '#3f4a52', .3, 7), hint: [e.nx, 0, e.nz], part: 'entrance', wear: .3, dirt: .3 });
  } else if (type !== 'shutter' && type !== 'open' && type !== 'pilotis') {
    // 현관 지붕(캐노피).
    slab(S.facade, ctx, e, c - 1.1, c + 1.1, o.y1 + .25, o.y1 + .42, 0, .95, 'trim', { part: 'entrance' });
  }
  if (type === 'shutter' || type === 'pilotis' || type === 'open') { ctx.log.edges[e.i].relief += 1; return; }
  const steps = spec.year >= 1990 ? 2 : 3;
  for (let k = 0; k < steps; k++) slab(S.facade, ctx, e, c - hw - .3 - k * .02, c + hw + .3 + k * .02, -.3, .17 * (steps - k) - .02, 0, .35 + .3 * (k + 1), 'trim', { part: 'entrance' });
  const rail = [at(e, c + hw + .35, .95, .5), at(e, c + hw + .35, .95, 1.1 + .3 * (steps - 1))];
  P.bar(rail[0], rail[1], .02, '#8e9396', { metal: .85, rough: .35 });
  P.bar(at(e, c + hw + .35, 0, .5), rail[0], .02, '#8e9396', { metal: .85, rough: .35 });
  P.bar(at(e, c + hw + .35, 0, 1.1 + .3 * (steps - 1)), rail[1], .02, '#8e9396', { metal: .85, rough: .35 });
  P.box([.45, .55, .16], at(e, c - hw - .55, 1.35, .08), '#6f7a7e', { rough: .5, metal: .5, turn: [0, turn, 0] });
  ctx.log.edges[e.i].relief += 2;
}

function body(ctx, S, layout) {
  const { spec, edges, gh, sh, storeys, H, log } = ctx, w = spec.windows;
  for (const e of edges) {
    const open = layout[e.i];
    if (w.style === 'curtain') {
      quad(S.facade, ctx, e, 0, e.length, gh, H, 0, 'curtainWall', { part: 'wall' });
      continue;
    }
    cutBand(S.facade, ctx, e, gh, H, open, 'wall', 'wall');
  }
  // 띠(층간 돌림띠 · 슬래브 코)와 모서리.
  for (const e of edges) {
    if (e.length < 1) continue;
    for (let f = 1; f < storeys; f++) {
      const y = floorY(ctx, f), concrete = spec.bands === 'slab';
      if (spec.bands === 'none') break;
      slab(S.facade, ctx, e, -.03, e.length + .03, y - (concrete ? .28 : .08), y + (concrete ? .08 : .04), 0, concrete ? .08 : .04, spec.windows.style === "curtain" ? "spandrel" : "trim", { part: 'bands' });
      log.edges[e.i].bands++;
    }
    if (spec.corners && e.length > 2) {
      slab(S.facade, ctx, e, 0, .16, gh, H, 0, .035, 'trim', { part: 'bands' });
      slab(S.facade, ctx, e, e.length - .16, e.length, gh, H, 0, .035, 'trim', { part: 'bands' });
    }
  }
  if (w.style === 'curtain') {
    // 커튼월의 가로 스팬드럴(슬래브 앞 금속 띠)과 세로 핀. 텍스처의 유리 모듈 위에 얹는다.
    for (const e of edges) {
      if (e.length < 2) continue;
      // 층마다 슬래브 앞 금속 띠: 층 경계(위층 바닥)마다 하나라서 띠 줄 수 + 1이 층수다. 지붕 선에는 띠를 두지 않는다(난간벽이 그 자리다).
      for (let f = 1; f < storeys; f++) {
        const y = floorY(ctx, f);
        slab(S.facade, ctx, e, 0, e.length, y - .62, y + .38, 0, .06, 'spandrel', { part: 'bands' });
        log.edges[e.i].bands++;
      }
      const n = Math.max(1, Math.round(e.length / 3));
      for (let k = 1; k < n; k++) slab(S.facade, ctx, e, e.length * k / n - .045, e.length * k / n + .045, gh, H, 0, .14, 'curtainFin', { part: 'fins' });   // 세로 핀은 층띠가 아니다(검증이 띠 줄 수로 층수를 센다)
      log.edges[e.i].relief += n - 1;
    }
  }
}

function windows(ctx, S, layout) {
  const { spec, edges, log } = ctx, w = spec.windows;
  for (const e of edges) for (const o of layout[e.i]) {
    const depth = w.reveal ?? .16, { u0, u1, y0, y1 } = o, t = [e.tx, 0, e.tz];
    const wallRole = ctx.role('wall'), reveal = (pts, hint) => S.facade.poly(pts, { layer: wallRole.layer, tint: wallRole.tint.map(v => v * .85), wear: wallRole.wear, dirt: wallRole.dirt, off: e.off, hint, part: 'windows', drop: ctx.H - y1 });
    reveal([at(e, u0, y0, 0), at(e, u0, y0, -depth), at(e, u0, y1, -depth), at(e, u0, y1, 0)], t);
    reveal([at(e, u1, y0, 0), at(e, u1, y0, -depth), at(e, u1, y1, -depth), at(e, u1, y1, 0)], t.map(v => -v));
    reveal([at(e, u0, y1, 0), at(e, u1, y1, 0), at(e, u1, y1, -depth), at(e, u0, y1, -depth)], [0, -1, 0]);
    // 창대(문지방 돌 / 콘크리트).
    reveal([at(e, u0, y0, 0), at(e, u1, y0, 0), at(e, u1, y0, -depth), at(e, u0, y0, -depth)], up);
    slab(S.facade, ctx, e, u0 - .07, u1 + .07, y0 - .06, y0 + .02, -.02, .08, 'trim', { part: 'windows' });
    if (w.lintel) slab(S.facade, ctx, e, u0 - .1, u1 + .1, y1, y1 + .14, 0, .05, 'trim', { part: 'windows' });
    // 유리: 방 안의 색(블라인드, 커튼, 어두운 방)을 꼭짓점 색으로. 위쪽이 처마 그늘에 든다.
    const room = ROOMS[(hashId(spec.id + e.i + ':' + Math.round(u0 * 3) + ':' + o.f) >>> 3) % ROOMS.length];
    const top = room.map(v => v * .62);
    const gz = -depth + .06, gp = (u, y) => at(e, u, y, gz);
    if (o.ribbon) {
      for (let k = 0; k < o.ribbon; k++) {
        const a = u0 + (u1 - u0) * k / o.ribbon, b = u0 + (u1 - u0) * (k + 1) / o.ribbon, r2 = ROOMS[(hashId(spec.id + k + e.i + o.f) >>> 4) % 3];
        S.glass.poly([gp(a, y0), gp(b, y0), gp(b, y1), gp(a, y1)], { tint: [r2, r2, r2.map(v => v * .6), r2.map(v => v * .6)], hint: [e.nx, 0, e.nz], part: 'glass' });
        slab(S.facade, ctx, e, b - .03, b + .03, y0, y1, -depth + .02, -depth + .11, 'frame', { part: 'windows', tint: w.frameTint });
      }
    } else S.glass.poly([gp(u0, y0), gp(u1, y0), gp(u1, y1), gp(u0, y1)], { tint: [room, room, top, top], hint: [e.nx, 0, e.nz], part: 'glass' });
    const fw = .055, fd = -depth + .01, fo = -depth + .1;
    for (const [a, b, c, d] of [[u0, u1, y0, y0 + fw], [u0, u1, y1 - fw, y1], [u0, u0 + fw, y0, y1], [u1 - fw, u1, y0, y1]]) slab(S.facade, ctx, e, a, b, c, d, fd, fo, 'frame', { part: 'windows', tint: w.frameTint });
    if (!o.ribbon) {
      const cols = Math.max(1, Math.round((u1 - u0) / .9));
      for (let k = 1; k < cols; k++) { const c = u0 + (u1 - u0) * k / cols; slab(S.facade, ctx, e, c - .025, c + .025, y0, y1, fd, fo, 'frame', { part: 'windows', tint: w.frameTint }); }
      if (y1 - y0 > 1.45) slab(S.facade, ctx, e, u0, u1, y1 - (y1 - y0) * .3, y1 - (y1 - y0) * .3 + .04, fd, fo, 'frame', { part: 'windows', tint: w.frameTint });
    }
    log.edges[e.i].openings++;
  }
}
// 유리 뒤 방의 색(블라인드·커튼·어두운 방)에 유리의 푸른 기를 곱한다.
const ROOMS = [[.30, .27, .22], [.62, .58, .50], [.12, .13, .14], [.46, .38, .28], [.74, .72, .66], [.20, .24, .26], [.55, .45, .40]].map(c => [c[0] * .5, c[1] * .62, c[2] * .72]);

function roofAndEave(ctx, S) {
  const { spec, edges, H, log } = ctx, rr = ctx.role('roof');
  // 지붕은 설정의 모양 그대로 그린다(spec.roofShape: flat gable hip shed vault dome mansard sawtooth pyramid hanok).
  const shape = spec.roofShape ?? (spec.roof === 'flat' ? 'flat' : spec.roof === 'hanok' ? 'hanok' : 'hip');
  const pitched = shape !== 'flat';
  const hip = (shape === 'hip' || shape === 'hanok') && !spec.holes?.length ? tiledRoof({ ring: spec.ring, holes: [], roof: 'pitched' }) : undefined;
  ctx.roofTop = H;
  if (hip) {
    const over = shape === 'hanok' ? .85 : .5, outer = inset(spec.ring, -over), pts = spec.ring.slice(0, -1);
    const eaveY = H - .18 - (shape === 'hanok' ? .1 : 0);
    const tile = ctx.role('roof');
    hip.forEach(({ a, b, top, end, rise }, i) => {
      const lift = rise, A = [a[0], H, a[1]], B = [b[0], H, b[1]], T = [top[0], H + lift, top[1]], E = [end[0], H + lift, end[1]];
      const j = (i + 1) % pts.length, oa = outer[i], ob = outer[j];
      const A2 = [oa[0], eaveY, oa[1]], B2 = [ob[0], eaveY, ob[1]];
      S.facade.poly([A2, B2, T], { layer: tile.layer, tint: tile.tint, wear: tile.wear, dirt: tile.dirt, drop: 0, hint: [0, 1, 0], part: 'roof' });
      if (top !== end) S.facade.poly([B2, E, T], { layer: tile.layer, tint: tile.tint, wear: tile.wear, dirt: tile.dirt, hint: [0, 1, 0], part: 'roof' });
      const e = edges[i];
      if (e) {
        for (const tri of [[A, B, B2], [A, B2, A2]]) S.facade.poly(tri, { layer: layerOf.wood, tint: [.5, .42, .34], wear: tile.wear, dirt: tile.dirt, hint: [0, -1, 0], part: 'eave', drop: 0 });
        S.facade.poly([A2, B2, [ob[0], eaveY - .2, ob[1]], [oa[0], eaveY - .2, oa[1]]], { layer: layerOf.wood, tint: [.45, .38, .3], wear: tile.wear, dirt: tile.dirt, hint: [e.nx, 0, e.nz], part: 'eave', drop: 0 });
        log.edges[e.i].relief++;
      }
    });
    ctx.pitched = true;
    ctx.roofDrawn = shape;
    return;
  }
  if (pitched) {
    // gable·shed·vault·dome·mansard·sawtooth·pyramid(그리고 오목해 덮지 못한 hip·hanok): 지도의 바닥 쪼개기(GeometryBatch.floor)에 높이 함수를 얹는다.
    const tile = ctx.role('roof'), wall = ctx.role('wall');
    const owner = (a, b, c) => {
      const m = [(a[0] + b[0] + c[0]) / 3, 0, (a[2] + b[2] + c[2]) / 3];
      return edges.reduce((best, e) => { const d = Math.abs((m[0] - e.a[0]) * e.nx + (m[2] - e.a[1]) * e.nz), along = (m[0] - e.a[0]) * e.tx + (m[2] - e.a[1]) * e.tz; return along > -.05 && along < e.length + .05 && d < best.d ? { e, d } : best; }, { d: Infinity }).e ?? edges[0];
    };
    const batch = push => Object.assign(Object.create(GeometryBatch.prototype), { triangle: push });
    const tiles = batch((a, b, c) => S.facade.poly([a, b, c], { layer: tile.layer, tint: tile.tint, wear: tile.wear, dirt: tile.dirt, hint: up, part: 'roof' }));
    const ends = batch((a, b, c) => { const o = owner(a, b, c); S.facade.poly([a, b, c], { layer: wall.layer, tint: wall.tint, wear: wall.wear, dirt: wall.dirt, hint: [o.nx, 0, o.nz], part: 'roof', off: o.off }); });
    const item = { ring: spec.ring, holes: spec.holes ?? [], baseY: 0, heightM: H, id: spec.id, use: spec.use, floors: spec.floors };
    const done = drawRoof(shape, item, H, spec.roofRise ?? riseOf(shape, item), { tiles, ends, flatBatch: tiles });
    for (const e of edges) { slab(S.facade, ctx, e, -.05, e.length + .05, H - .16, H + .05, 0, .3, 'trim', { part: 'eave' }); log.edges[e.i].relief++; }
    ctx.pitched = true;
    ctx.roofDrawn = done.shape;
    if (done.shape !== shape) log.counts.roofFallback = (log.counts.roofFallback ?? 0) + 1;
    return;
  }
  // 평지붕 + 옥상 난간벽(파라펫).
  const ph = spec.parapet || (pitched ? .7 : spec.parapet ?? 1), innerRing = inset(spec.ring, spec.parapetWidth ?? .22), outerCap = inset(spec.ring, -.04);
  const base = triangulate({ ring: innerRing, holes: spec.holes ?? [] });
  for (const f of base.faces) S.facade.poly(f.map(i => [base.points[i].x, H, base.points[i].y]), { layer: rr.layer, tint: rr.tint, wear: rr.wear, dirt: rr.dirt, hint: up, part: 'roof' });
  const wall = ctx.role('wall');
  for (const e of edges) {
    if (ph > 0) quad(S.facade, ctx, e, 0, e.length, H, H + ph, 0, 'wall', { part: 'parapet' });
  }
  const innerEdges = faces(innerRing);
  innerEdges.forEach((ie, i) => {
    if (ph <= 0) return;
    S.facade.poly([at(ie, 0, H, 0), at(ie, ie.length, H, 0), at(ie, ie.length, H + ph, 0), at(ie, 0, H + ph, 0)], { layer: wall.layer, tint: wall.tint.map(v => v * .9), wear: wall.wear, dirt: wall.dirt, off: [i, 0], hint: [-ie.nx, 0, -ie.nz], part: 'parapet', drop: 0 });
    const oi = outerCap, ring = spec.ring.slice(0, -1);
    if (oi[i] && oi[(i + 1) % ring.length] && ph > 0) {
      const c = ctx.role('trim');
      S.facade.poly([[oi[i][0], H + ph, oi[i][1]], [oi[(i + 1) % ring.length][0], H + ph, oi[(i + 1) % ring.length][1]], [innerRing[(i + 1) % ring.length][0], H + ph, innerRing[(i + 1) % ring.length][1]], [innerRing[i][0], H + ph, innerRing[i][1]]], { layer: c.layer, tint: c.tint, wear: c.wear, dirt: c.dirt, hint: up, part: 'parapet' });
      // 코핑 바깥 옆면.
      S.facade.poly([[ring[i][0], H + ph - .07, ring[i][1]], [ring[(i + 1) % ring.length][0], H + ph - .07, ring[(i + 1) % ring.length][1]], [oi[(i + 1) % ring.length][0], H + ph, oi[(i + 1) % ring.length][1]], [oi[i][0], H + ph, oi[i][1]]], { layer: c.layer, tint: c.tint, wear: c.wear, dirt: c.dirt, hint: [ie.nx, .3, ie.nz], part: 'parapet' });
    }
    log.edges[i] && (log.edges[i].relief += 1);
  });
  ctx.roofTop = H;
}

// ---------------------------------------------------------------- 옥상 설비 (소품은 Parts: 단일 색·거칠기·금속성)
// Parts.box의 turn은 상자의 로컬 x를 (cos t, -sin t)로, 로컬 z를 (sin t, cos t)로 보낸다(xz 평면).
const local = (x, z, a, b, turn) => [x + a * Math.cos(turn) + b * Math.sin(turn), z - a * Math.sin(turn) + b * Math.cos(turn)];
function fits(ring, holes, x, z, hw, hd, turn) {
  return [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]].every(([a, b]) => containsPoint({ ring, holes }, local(x, z, a * hw, b * hd, turn)));
}

function rooftop(ctx) {
  const { spec, edges, H, rand, log, longest } = ctx, P = ctx.propsRoot, ph = ctx.pitched ? 0 : spec.parapet ?? 1;
  if (ctx.pitched) {
    // 기와집: 굴뚝 하나와 안테나.
    const e = longest, c = at(e, e.length * .3, H + 2.2, -1.8);
    P.box([.6, 1.6, .6], [c[0], H + 1.7, c[2]], '#8a8176', { rough: .9 });
    return;
  }
  const inner = inset(spec.ring, ph > 0 ? .5 : .3), turn = Math.atan2(-longest.tz, longest.tx), room = Math.min(...edges.map(e => e.length));
  const ctr = [spec.point?.[0] ?? 0, spec.point?.[1] ?? 0];
  const ring = spec.ring;
  const candidates = [];
  const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  for (let x = x0; x <= x1; x += 1) for (let z = z0; z <= z1; z += 1) candidates.push([x, z, Math.hypot(x - ctr[0], z - ctr[1])]);
  candidates.sort((a, b) => a[2] - b[2]);
  const used = [];
  const free = (w, d, gap = .6) => candidates.find(([x, z]) => fits(inner, spec.holes ?? [], x, z, w / 2 + gap, d / 2 + gap, turn) && used.every(([ux, uz, ur]) => Math.hypot(ux - x, uz - z) > ur + Math.hypot(w, d) / 2 + .4));
  const mark = (c, w, d) => used.push([c[0], c[1], Math.hypot(w, d) / 2]);
    const stairs = spec.floors >= 4 || spec.rooftop?.includes('stair');
  if (stairs) {
    const w = 3.4, d = 2.8, c = free(w, d);
    if (c) {
      mark(c, w, d);
      P.box([w, 2.5, d], [c[0], H + 1.25, c[1]], '#b9b3a6', { rough: .9, turn: [0, turn, 0] });
      P.box([w + .36, .16, d + .36], [c[0], H + 2.58, c[1]], '#d4d1c8', { rough: .9, turn: [0, turn, 0] });
      const door = local(c[0], c[1], .4, d / 2 + .02, turn);
      P.box([.95, 1.9, .08], [door[0], H + .95, door[1]], '#4b5a63', { rough: .45, metal: .5, turn: [0, turn, 0] });
      log.counts.stair = 1;
    }
  }
  if (spec.floors >= 3 || spec.rooftop?.includes('tank')) {
    const c = free(2, 2);
    if (c) {
      mark(c, 2, 2);
      for (const [dx, dz] of [[-.7, -.7], [.7, -.7], [.7, .7], [-.7, .7]]) P.bar([c[0] + dx, H, c[1] + dz], [c[0] + dx, H + .65, c[1] + dz], .035, '#6e7377', { metal: .6, rough: .5 });
      P.add(new THREE.CylinderGeometry(.85, .85, 1.45, 14).translate(0, 1.37, 0), [c[0], H, c[1]], '#c8c4b4', { rough: .55 });
      P.add(new THREE.CylinderGeometry(.9, .9, .08, 14).translate(0, 2.12, 0), [c[0], H, c[1]], '#7f8a8e', { rough: .5, metal: .4 });
      P.add(new THREE.CylinderGeometry(.35, .35, .1, 10).translate(0, 2.2, 0), [c[0], H, c[1]], '#9aa0a2', { rough: .5, metal: .5 });
      log.counts.tank = 1;
    }
  }
  const units = Math.min(8, 2 + Math.floor(spec.floors / 2) + (rand() * 3 | 0));
  for (let k = 0; k < units; k++) {
    const c = free(.95, .55, .35);
    if (!c) break;
    mark(c, .95, .55);
    P.box([.95, .85, .55], [c[0], H + .45, c[1]], '#d7d5cc', { rough: .55, turn: [0, turn, 0] });
    const fan = local(c[0], c[1], -.1, .28, turn), fan2 = local(c[0], c[1], -.1, .29, turn);
    P.bar([fan[0], H + .5, fan[1]], [fan2[0], H + .5, fan2[1]], .3, '#444b50', { rough: .4, metal: .5, sides: 12 });
    log.counts.unit = (log.counts.unit ?? 0) + 1;
  }
  if (spec.floors >= 5 || spec.rooftop?.includes('antenna')) {
    const c = free(.4, .4, .4);
    if (c) {
      mark(c, .4, .4);
      P.bar([c[0], H, c[1]], [c[0], H + 6.5, c[1]], .03, '#8a9094', { metal: .8, rough: .4 });
      for (const y of [4.2, 5.2, 6.1]) { const a = local(c[0], c[1], -.8, 0, turn), b = local(c[0], c[1], .8, 0, turn); P.bar([a[0], H + y, a[1]], [b[0], H + y, b[1]], .018, '#8a9094', { metal: .8, rough: .4 }); }
    }
  }
}

// ---------------------------------------------------------------- 배관·실외기·난간·계단
function services(ctx, layout) {
  const { spec, edges, H, rand, log, gh } = ctx, P = ctx.propsRoot, pipe = '#a7aaa4';
  const ring = spec.ring.slice(0, -1);
  // 빗물받이 홈통: 가장 긴 변의 한쪽 끝과 다른 변의 한 모서리.
  const drains = [[ctx.longest, ctx.longest.length - .12], [edges[(ctx.longest.i + 2) % edges.length], .12]];
  for (const [e, u] of drains) {
    if (!e || e.length < 2) continue;
    P.bar(at(e, u, .15, .1), at(e, u, H - .2, .1), .045, pipe, { rough: .6, sides: 8 });
    for (const y of [1.2, 3.2, 5.2, 7.2, 9.2, 11.2, 13.2]) if (y < H - .5) P.box([.1, .06, .08], at(e, u, y, .09), '#7e817d', { rough: .6, turn: [0, Math.atan2(-e.tz, e.tx), 0] });
    log.edges[e.i].pipes++;
  }
  // 가스 배관: 한 변을 따라 2.6 m에서 가로로, 가끔 위로 꺾인다.
  const gas = edges.filter(e => e.length > 5)[1] ?? ctx.longest;
  if (spec.gasPipe !== false && gas) {
    P.bar(at(gas, .6, 2.6, .07), at(gas, gas.length - .6, 2.6, .07), .028, '#d9b53a', { rough: .5, metal: .3, sides: 6 });
    for (const u of [.6, gas.length * .5]) P.bar(at(gas, u, .5, .07), at(gas, u, 2.6, .07), .028, '#d9b53a', { rough: .5, metal: .3, sides: 6 });
    log.edges[gas.i].pipes++;
  }
  // 실외기: 위층 창 몇 곳 아래에 걸린 에어컨 바깥 기계.
  if (spec.units !== false) for (const e of edges) for (const o of layout[e.i]) {
    if (o.ribbon || rand() > (spec.unitShare ?? .22)) continue;
    const c = (o.u0 + o.u1) / 2, turn = Math.atan2(-e.tz, e.tx), p = at(e, c, o.y0 - .45, .3);
    P.box([.78, .56, .3], p, '#dedcd3', { rough: .55, turn: [0, turn, 0] });
    P.bar(at(e, c - .12, o.y0 - .45, .46), at(e, c - .12, o.y0 - .45, .475), .2, '#4a5156', { rough: .4, metal: .4, sides: 12 });
    P.box([.78, .04, .05], at(e, c, o.y0 - .76, .1), '#6e7377', { rough: .6, metal: .6, turn: [0, turn, 0] });
    log.edges[e.i].units++;
  }
}

function rails(ctx, layout, S) {
  const { spec, edges, log, storeys } = ctx, P = ctx.propsRoot, iron = spec.year < 2000 ? '#454c50' : '#b4babc';
  // 발코니: 긴 변 위층에서 창 몇 칸마다 콘크리트 슬래브와 난간.
  if (spec.balconies) {
    const e = ctx.longest;
    for (const o of layout[e.i]) {
      if (o.f < 2 || o.ribbon || ((o.f + Math.round(o.u0)) % 2)) continue;
      const u0 = o.u0 - .15, u1 = o.u1 + .15, y = o.y0 - .95, turn = Math.atan2(-e.tz, e.tx);
      slab(S.facade, ctx, e, u0, u1, y - .12, y, 0, .95, 'trim', { part: 'rails' });
      const n = Math.max(2, Math.round((u1 - u0) / 1.1));
      for (let k = 0; k <= n; k++) P.bar(at(e, u0 + (u1 - u0) * k / n, y, .9), at(e, u0 + (u1 - u0) * k / n, y + 1.0, .9), .02, iron, { rough: .5, metal: .7, sides: 5 });
      for (const side of [0, 1]) P.bar(at(e, side ? u1 : u0, y + 1.0, .02), at(e, side ? u1 : u0, y + 1.0, .9), .02, iron, { rough: .5, metal: .7, sides: 5 });
      P.bar(at(e, u0, y + 1.0, .9), at(e, u1, y + 1.0, .9), .026, iron, { rough: .5, metal: .7, sides: 6 });
      P.bar(at(e, u0, y + .08, .9), at(e, u1, y + .08, .9), .018, iron, { rough: .5, metal: .7, sides: 5 });
      const bal = Math.round((u1 - u0) / .12);
      for (let k = 1; k < bal; k++) P.bar(at(e, u0 + (u1 - u0) * k / bal, y + .08, .9), at(e, u0 + (u1 - u0) * k / bal, y + 1.0, .9), .008, iron, { rough: .5, metal: .7, sides: 4 });
      log.edges[e.i].rails++;
    }
  }
  // 외부 철골 피난계단: 4~7층 근린생활·숙박, 1985~2005.
  if (spec.fireStair) {
    const e = spec.fireStair.edge != null ? edges[spec.fireStair.edge] : edges.filter(x => x.length > 3.5).sort((a, b) => a.length - b.length).at(0) ?? ctx.longest;
    const u0 = Math.max(.5, e.length / 2 - 1.6), len = 3.2, turn = Math.atan2(-e.tz, e.tx), width = 1.0;
    for (let f = 0; f < storeys - 1; f++) {
      const y0 = floorY(ctx, f), y1 = floorY(ctx, f + 1), dir = f % 2 ? -1 : 1, from = dir > 0 ? u0 : u0 + len, steps = Math.max(8, Math.round((y1 - y0) / .18));
      for (let k = 0; k < steps; k++) {
        const t = (k + .5) / steps, u = from + dir * len * t, y = y0 + (y1 - y0) * t;
        P.box([.3, .045, width], at(e, u, y, .12 + width / 2), '#7b8084', { rough: .6, metal: .6, turn: [0, turn, 0] });
      }
      for (const d of [.12, .12 + width]) {
        P.bar(at(e, from, y0, d), at(e, from + dir * len, y1, d), .02, '#5c6368', { rough: .5, metal: .7, sides: 5 });
        P.bar(at(e, from, y0 + .95, d), at(e, from + dir * len, y1 + .95, d), .018, '#5c6368', { rough: .5, metal: .7, sides: 5 });
      }
      const lu = dir > 0 ? u0 + len : u0;
      P.box([1.2, .05, width + .2], at(e, lu + dir * .3 * -0, y1, .12 + width / 2), '#6f757a', { rough: .6, metal: .6, turn: [0, turn, 0] });
      P.bar(at(e, lu, y1 + .95, .12 + width), at(e, lu - dir * 1.2, y1 + .95, .12 + width), .018, '#5c6368', { rough: .5, metal: .7, sides: 5 });
    }
    log.edges[e.i].rails++;
  }
  // 옥상 난간: 파라펫이 없는 지붕 가장자리.
  if (spec.parapet === 0 && spec.roof !== 'pitched') {
    for (const e of edges) {
      const n = Math.max(1, Math.round(e.length / 1.5));
      for (let k = 0; k <= n; k++) P.bar(at(e, e.length * k / n, ctx.H, -.05), at(e, e.length * k / n, ctx.H + 1.05, -.05), .02, '#b4babc', { rough: .5, metal: .7, sides: 5 });
      P.bar(at(e, 0, ctx.H + 1.05, -.05), at(e, e.length, ctx.H + 1.05, -.05), .025, '#b4babc', { rough: .5, metal: .7, sides: 6 });
      log.edges[e.i].rails++;
    }
  }
}

// ---------------------------------------------------------------- 간판
function signBoards(ctx, S, atlas) {
  for (const s of ctx.signSpots) {
    const { e, u0, u1, y0, y1, d, name } = s, rect = atlas?.uvOf(name);
    const pts = [at(e, u0, y0, d), at(e, u1, y0, d), at(e, u1, y1, d), at(e, u0, y1, d)];
    // t 방향은 바깥에서 볼 때 왼쪽이라 글자 UV는 u를 뒤집는다.
    if (rect) S.signs.poly(pts, { uv: [[rect.u1, rect.v0], [rect.u0, rect.v0], [rect.u0, rect.v1], [rect.u1, rect.v1]], tint: [1, 1, 1], hint: [e.nx, 0, e.nz], part: 'signs' });
    else S.facade.poly(pts, { layer: layerOf['metal-cassette'], tint: [.8, .25, .2], hint: [e.nx, 0, e.nz], part: 'signs' });
  }
  // 위층 돌출 간판(세로): 가장 긴 변 모서리에서 두세 개.
  if (ctx.spec.ground.kind === 'shop' && ctx.spec.floors >= 3 && ctx.spec.ground.names?.length) {
    const e = ctx.longest, names = ctx.spec.ground.names;
    for (let k = 0; k < Math.min(3, names.length - 1); k++) {
      const name = names[(k + 1) % names.length], u = k % 2 ? .45 : e.length - .45, y = ctx.gh + 1.0 + (k >> 1) * 3.6, rect = atlas?.bladeUv(name);
      const h = 3.0, w = .12;
      slab(S.facade, ctx, e, u - w / 2, u + w / 2, y, y + h, 0, .9, 'frame', { part: 'signs', tint: [.2, .2, .22] });
      const pts = [at(e, u + w / 2 + .005, y + .05, .1), at(e, u + w / 2 + .005, y + .05, .88), at(e, u + w / 2 + .005, y + h - .05, .88), at(e, u + w / 2 + .005, y + h - .05, .1)];
      if (rect) {
        // 돌출 간판은 양면에 글자가 있다.
        S.signs.poly(pts, { uv: [[rect.u0, rect.v0], [rect.u1, rect.v0], [rect.u1, rect.v1], [rect.u0, rect.v1]], hint: [e.tx, 0, e.tz], part: 'signs' });
        const back = pts.map(([x, py, z]) => [x - e.tx * (w + .01), py, z - e.tz * (w + .01)]);
        S.signs.poly(back, { uv: [[rect.u1, rect.v0], [rect.u0, rect.v0], [rect.u0, rect.v1], [rect.u1, rect.v1]], hint: [-e.tx, 0, -e.tz], part: 'signs' });
      }
      ctx.log.edges[e.i].signs++;
    }
  }
}

let await_import_fs;
export const PARTS = ['plinth', 'groundFloor', 'wall', 'windows', 'bands', 'eave', 'roof', 'parapet', 'rooftop', 'signs', 'services', 'rails'];

/** 건물 한 동의 부품 지오메트리: { facade, glass, signs, props(Parts 지오메트리), report }. spec은 건물 윤곽·층수·재질을 담은 입력이다. */
export function buildParts(spec, lib, { atlas } = {}) {
  const ctx = makeContext(spec, lib), tiles = lib.tileSize.map(v => [v.x, v.y]);
  const lists = { facade: [], glass: [], signs: [] };
  const run = (name, fn) => {
    const S = { facade: new Soup(tiles), glass: new Soup(tiles), signs: new Soup(tiles) };
    fn(S);
    for (const key of Object.keys(lists)) lists[key].push(S[key].geometry(name));
  };
  const layout = windowLayout(ctx);
  run('plinth', S => plinth(ctx, S));
  run('groundFloor', S => { groundFloor(ctx, S); shopfronts(ctx, S); entrance(ctx, S); });
  run('wall', S => body(ctx, S, layout));
  run('windows', S => windows(ctx, S, layout));
  run('roof', S => roofAndEave(ctx, S));
  rooftop(ctx);
  services(ctx, layout);
  run('rails', S => rails(ctx, layout, S));
  run('signs', S => signBoards(ctx, S, atlas));
  if (typeof process !== 'undefined' && process.env?.FACTORY_DEBUG) (await_import_fs ??= import('node:fs')).then(fs => fs.appendFileSync(process.env.FACTORY_DEBUG, JSON.stringify({ id: spec.id, roof: spec.roof, roofShape: spec.roofShape, drawn: ctx.roofDrawn, floors: spec.floors, ring: spec.ring.length - 1, height: spec.height, fronts: spec.fronts, entrance: ctx.entrance ? { type: ctx.entrance.type, edge: ctx.entrance.e.i, o: ctx.entrance.o } : null, point: spec.entrance?.point, origin: spec.origin, edgeLens: ctx.edges.map(e => +e.length.toFixed(1)), entryEdge: ctx.entryEdge.i, spot: ctx.entrance && (([x, , z]) => [+x.toFixed(2), +z.toFixed(2)])(at(ctx.entrance.e, (ctx.entrance.o.u0 + ctx.entrance.o.u1) / 2, 0)), edgeA: ctx.entryEdge.a.map(v => +v.toFixed(2)), edgeT: [+ctx.entryEdge.tx.toFixed(2), +ctx.entryEdge.tz.toFixed(2)] }) + '\n'));
  const props = ctx.propsRoot.index.length ? ctx.propsRoot.build({ compact: true }) : undefined;
  const facade = mergeParts(lists.facade), glass = mergeParts(lists.glass), signs = mergeParts(lists.signs);
  const partStats = {};
  for (const g of [facade, glass, signs]) for (const [name, perGroup] of Object.entries(g?.userData.parts ?? {})) for (const [part, s] of Object.entries(perGroup)) {
    (partStats[part] ??= { tris: 0, area: 0 }).tris += s.tris; partStats[part].area += s.area;
  }
  if (props) partStats.props = { tris: props.index.count / 3, area: 0 };
  return { facade, glass, signs, props, report: { parts: partStats, edges: ctx.log.edges, counts: ctx.log.counts, roofDrawn: ctx.roofDrawn ?? 'flat', entrance: ctx.entrance ? { type: ctx.entrance.type, edge: ctx.entrance.e.i, spot: (([x, , z]) => [x, z])(at(ctx.entrance.e, (ctx.entrance.o.u0 + ctx.entrance.o.u1) / 2, 0)) } : null, ctx: { gh: ctx.gh, sh: ctx.sh, storeys: ctx.storeys, layout: layout.map(a => a.length) } } };
}
