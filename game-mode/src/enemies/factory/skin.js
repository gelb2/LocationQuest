// 유닛의 그림. 부품이 놓인 자리를 앞·뒤·좌·우·위에서 본 다섯 판으로 펴고, 그 위에 층을 차례로 쌓는다.
// 바탕색 → 위장 무늬 → 부품마다의 판 이음과 볼트 → 벗겨짐과 긁힘 → 먼지와 녹 → 번호와 국가 표식. 색·법선·거칠기와 금속 세 장이 나온다.
const { abs, max, min, floor, round, hypot, sin, cos, PI, atan2 } = Math;
const views = {
  right: { u: p => -p[2], v: p => p[1], deep: p => p[0] }, left: { u: p => p[2], v: p => p[1], deep: p => -p[0] },
  top: { u: p => p[0], v: p => p[2], deep: p => p[1] }, front: { u: p => p[0], v: p => p[1], deep: p => p[2] }, rear: { u: p => -p[0], v: p => p[1], deep: p => -p[2] },
};
const viewOf = (x, y, z) => { const a = abs(x), b = abs(y) * 1.02, c = abs(z); return b >= a && b >= c ? 'top' : a >= c ? x > 0 ? 'right' : 'left' : z > 0 ? 'front' : 'rear'; };
export const painted = part => part.mat === 'paint';
/** 삼각형마다 어느 판에서 본 그림을 입힐지 정한다. 단면을 이은 몸통은 앞뒤로 이어진 띠마다 한 판을 쓴다.
 *  삼각형마다 고르면 45도로 기운 면에서 네모의 두 삼각형이 다른 판을 골라 무늬가 톱니로 끊긴다. */
export function viewsOf({ geo, zone, strips = 0, spans = 0, spots = [] }) {
  const p = geo.attributes.position.array, n = geo.attributes.normal.array, count = n.length / 9, add = (sum, t) => { for (let i = 0; i < 9; i++) sum[i % 3] += n[t * 9 + i]; return sum; };
  const names = Array.from({ length: count }, (_, t) => viewOf(...add([0, 0, 0], t)));
  // 국적 표식은 한 판에만 그린다. 표식에 걸친 네모는 띠와 상관없이 그 판을 써야 표식이 잘리지 않는다.
  const marked = (t, quad) => spots.find(({ zone: on, view, at, size }) => on === zone && [['u', size + .2], ['v', size * .6 + .2]].every(([axis, reach]) => {
    const seen = views[view][axis], middle = seen(at), all = [0, 3, 6, 9, 12, 15].map(i => seen([p[t * 9 + i], p[t * 9 + i + 1], p[t * 9 + i + 2]]) - middle);
    return min(...all) < reach && max(...all) > -reach;
  }) && views[view].deep(quad) * 2 >= hypot(...quad))?.view;
  for (let i = 0; i < strips; i++) {
    const whole = [0, 0, 0]; for (let r = 0; r < spans; r++) for (const k of [0, 1]) add(whole, (r * strips + i) * 2 + k);
    const strip = viewOf(...whole);
    for (let r = 0; r < spans; r++) {
      const t = (r * strips + i) * 2, quad = add(add([0, 0, 0], t), t + 1), own = viewOf(...quad);
      // 띠의 판에서 비스듬해도 무늬가 두 배까지만 늘어나면 띠를 따른다.
      names[t] = names[t + 1] = marked(t, quad) ?? (views[strip].deep(quad) * 2 >= hypot(...quad) ? strip : own);
    }
  }
  return names;
}

/** 부품마다 삼각형을 다섯 판 가운데 하나에 놓는다. */
function spread(parts) {
  const zones = {};
  for (const part of parts) {
    if (!painted(part)) continue;
    const p = part.geo.attributes.position.array, names = viewsOf(part), count = p.length / 9, seen = part.views = new Array(count), w = part.wheel;
    for (let t = 0; t < count; t++) {
      const o = t * 9, name = w ? 'right' : names[t], key = part.zone + '/' + name;
      const zone = zones[key] ??= { key, zone: part.zone, view: name, lo: [1e9, 1e9], hi: [-1e9, -1e9], parts: new Map() };
      seen[t] = zone;
      for (let k = 0; k < 3; k++) { const q = [p[o + k * 3], p[o + k * 3 + 1] - (w ? w.y : 0), p[o + k * 3 + 2] - (w ? w.z : 0)], u = views[name].u(q), v = views[name].v(q); zone.lo[0] = min(zone.lo[0], u); zone.lo[1] = min(zone.lo[1], v); zone.hi[0] = max(zone.hi[0], u); zone.hi[1] = max(zone.hi[1], v); }
      if (!zone.parts.has(part)) zone.parts.set(part, []); zone.parts.get(part).push(t);
    }
  }
  return Object.values(zones);
}
/** 판들을 정사각형 한 장에 채운다. 줄자는 모두 같다. */
function pack(zones, size) {
  const gap = 6, order = [...zones].sort((a, b) => max(b.hi[1] - b.lo[1], b.hi[0] - b.lo[0]) - max(a.hi[1] - a.lo[1], a.hi[0] - a.lo[0]) || a.key.localeCompare(b.key));
  // 놓인 판의 모서리에서 가장 위·왼쪽 자리를 찾아 채운다.
  const attempt = k => {
    const placed = []; let spots = [[0, 0]];
    for (const z of order) {
      const w = (z.hi[0] - z.lo[0]) * k + gap * 2, h = (z.hi[1] - z.lo[1]) * k + gap * 2; let best;
      for (const [x, y] of spots) if (x + w <= size && y + h <= size && (!best || y + h + x * .01 < best[2]) && placed.every(r => x >= r[2] - .01 || x + w <= r[0] + .01 || y >= r[3] - .01 || y + h <= r[1] + .01)) best = [x, y, y + h + x * .01];
      if (!best) return false;
      const [x, y] = best; placed.push([x, y, x + w, y + h]); spots.push([x + w, y], [x, y + h]); for (const r of placed) spots.push([x + w, r[1]], [r[0], y + h], [x + w, r[3]], [r[2], y + h]);
      spots = spots.filter(([p, q]) => placed.every(r => p < r[0] || p >= r[2] - .01 || q < r[1] || q >= r[3] - .01)).slice(-400); z.at = [x + gap, y + gap];
    }
    return true;
  };
  let lo = 1, hi = 600; for (let i = 0; i < 13; i++) { const k = (lo + hi) / 2; attempt(k) ? lo = k : hi = k; } attempt(lo); return lo;
}

/** 부품 목록에 그림 좌표를 적는다. 칠하지 않는 부품은 미터 눈금의 반복 무늬 좌표를 받는다. */
export function layout(parts, size) {
  const zones = spread(parts), k = pack(zones, size);
  return { zones, k, size };
}
/** 칠하는 부품의 삼각형마다 그림의 어느 칸을 입힐지. 칠하지 않는 부품에는 없다. */
export const zonesOf = (part, sheet) => !painted(part) || !sheet ? undefined : part.views ?? viewsOf(part).map(name => nearest(part, sheet, name));
export function coordinates(part, sheet) {
  const p = part.geo.attributes.position.array, n = part.geo.attributes.normal.array, uv = new Float32Array(p.length / 3 * 2), w = part.wheel, zones = zonesOf(part, sheet);
  for (let t = 0; t < p.length / 9; t++) {
    const o = t * 9, zone = zones?.[t] ?? null, name = zone?.view ?? viewOf(n[o], n[o + 1], n[o + 2]), view = views[name];
    for (let i = 0; i < 3; i++) {
      const q = [p[o + i * 3], p[o + i * 3 + 1] - (w && zone ? w.y : 0), p[o + i * 3 + 2] - (w && zone ? w.z : 0)], u = view.u(q), v = view.v(q), at = (t * 3 + i) * 2;
      if (zone) { uv[at] = (zone.at[0] + (min(zone.hi[0], max(zone.lo[0], u)) - zone.lo[0]) * sheet.k) / sheet.size; uv[at + 1] = 1 - (zone.at[1] + (zone.hi[1] - min(zone.hi[1], max(zone.lo[1], v))) * sheet.k) / sheet.size; }
      else { uv[at] = u / 1.4; uv[at + 1] = v / 1.4; }
    }
  }
  return uv;
}
/** 중간·먼 단계의 부품은 가까운 단계가 만든 판에 얹는다. */
function nearest(part, sheet, view) { const name = part.wheel ? 'right' : view; return sheet.zones.find(z => z.zone === part.zone && z.view === name) ?? sheet.zones.find(z => z.zone === part.zone) ?? sheet.zones[0]; }

// ── 칠하기 ──
const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/** 세 방향으로 이어지는 잡음. 판이 달라도 모서리에서 무늬가 만난다. */
function noise3(seed) {
  const roll = random(seed), table = new Float32Array(4096); for (let i = 0; i < 4096; i++) table[i] = roll();
  const at = (x, y, z) => table[(x * 73 + y * 179 + z * 283 + (x * y * 31 ^ z * 57)) & 4095], ease = t => t * t * (3 - 2 * t);
  return (x, y, z) => { const a = floor(x), b = floor(y), c = floor(z), u = ease(x - a), v = ease(y - b), w = ease(z - c), m = (p, q, t) => p + (q - p) * t; return m(m(m(at(a, b, c), at(a + 1, b, c), u), m(at(a, b + 1, c), at(a + 1, b + 1, c), u), v), m(m(at(a, b, c + 1), at(a + 1, b, c + 1), u), m(at(a, b + 1, c + 1), at(a + 1, b + 1, c + 1), u), v), w); };
}
const hex = c => [c >> 16 & 255, c >> 8 & 255, c & 255], css = (c, a = 1) => `rgba(${c.map(round).join()},${a})`;
const paper = (size, make) => { const c = make(size); c.width = c.height = size; return c; };

/** `paint` = { colors: [바탕, …], share: […], scale, kind: solid|blotch|stripe|pixel, dust, wear, seed, marks, nose: { color, from, to } }. 캔버스 세 장을 준다.
 *  `nose`는 기수를 한 색으로 둔다. 앞뒤 자리(m)가 `to`보다 앞이면 colors[color]만 칠하고, `from`까지 무늬가 칸마다 늘어난다. */
export function paintSkin(sheet, parts, paint, marks = [], make = () => document.createElement('canvas'), detail = sheet.size) {
  const { zones, k, size } = sheet, C = paper(size, make), D = paper(size, make), G = paper(size, make), E = paper(size, make), c = C.getContext('2d', { willReadFrequently: true }), d = D.getContext('2d', { willReadFrequently: true }), g = G.getContext('2d', { willReadFrequently: true }), m = E.getContext('2d', { willReadFrequently: true });
  const roll = random(paint.seed ?? 7), tone0 = paint.tone ?? 1, colors = paint.colors.map(v => typeof v === 'string' ? hex(parseInt(v.slice(1), 16)) : hex(v)), base = colors[0], n3 = noise3((paint.seed ?? 7) * 31 + 5), dust = paint.dustColor ? hex(parseInt(paint.dustColor.slice(1), 16)) : [150, 132, 104];
  c.fillStyle = css(base); c.fillRect(0, 0, size, size); d.fillStyle = '#808080'; d.fillRect(0, 0, size, size); g.fillStyle = css([1, 1, 1].map(() => 255 * (paint.rough ?? .84))); g.fillRect(0, 0, size, size); m.fillStyle = css([1, 1, 1].map(() => 255 * (paint.metal ?? .16))); m.fillRect(0, 0, size, size);

  // 1~2층. 바탕의 얼룩과 위장 무늬. 자리마다 물체 좌표를 되찾아 잡음을 읽는다.
  const step = 3, lows = make(); const extent = {}; for (const z of zones) if (z.view === 'top' || z.view === 'right') { const e = extent[z.zone] ??= { half: 1, top: 1 }; if (z.view === 'top') e.half = max(abs(z.lo[0]), abs(z.hi[0])); else e.top = z.hi[1]; }
  for (const z of zones) {
    const W = max(1, floor((z.hi[0] - z.lo[0]) * k / step) + 4), H = max(1, floor((z.hi[1] - z.lo[1]) * k / step) + 4), x0 = z.at[0] - step * 2, y0 = z.at[1] - step * 2, e = extent[z.zone] ?? { half: 1, top: 1 };
    lows.width = W; lows.height = H; const l = lows.getContext('2d'), image = l.createImageData(W, H), px = image.data, s = 1 / (paint.scale ?? 1.4), shift = z.zone.length * 7.3;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = z.lo[0] + (x - 2) * step / k, v = z.hi[1] - (y - 2) * step / k;
      let q = z.view === 'top' ? [u, e.top, v] : z.view === 'right' ? [e.half, v, -u] : z.view === 'left' ? [-e.half, v, u] : [z.view === 'front' ? u : -u, v, z.view === 'front' ? 3 : -3];
      if (paint.kind === 'pixel') { const g0 = paint.pixel ?? .12; q = q.map(t => floor(t / g0) * g0); }
      const tone = n3(q[0] * .9 + shift, q[1] * .9, q[2] * .9) * .6 + n3(q[0] * 3.1, q[1] * 3.1 + shift, q[2] * 3.1) * .4, mottle = n3(q[0] * 14 + 9, q[1] * 14, q[2] * 14);
      const tip = paint.nose && 'top left right'.includes(z.view) ? max(0, min(1, (q[2] - paint.nose.from) / (paint.nose.to - paint.nose.from))) : 0;
      let col = base, stretch = paint.kind === 'stripe' ? [1.7, 2.4, .55] : [1, 1, .72];
      for (let i = 1; i < colors.length; i++) { const f = n3(q[0] * s * stretch[0] + i * 17.1 + shift, q[1] * s * stretch[1] + i * 5.7, q[2] * s * stretch[2] + i * 11.3) * .78 + n3(q[0] * s * 2.6 + i * 3, q[1] * s * 2.6 + shift, q[2] * s * 2.6) * .22 + (tip && (i === paint.nose.color ? tip : i > paint.nose.color ? -tip : 0)); const edge = paint.cut?.[i] ?? .56;
        if (paint.softCut) {
          const weight = max(0, min(1, .5 + (f - edge) / paint.softCut));
          col = col.map((v, k) => v + (colors[i][k] - v) * weight);
        } else if (f > edge) col = colors[i]; }
      const f = 1 + ((tone - .5) * .3 + (mottle - .5) * .07) * (paint.surfaceContrast ?? 1), o = (y * W + x) * 4; px[o] = col[0] * f; px[o + 1] = col[1] * f; px[o + 2] = col[2] * f; px[o + 3] = 255;
    }
    l.putImageData(image, 0, 0); c.save(); c.beginPath(); c.rect(z.at[0] - 5, z.at[1] - 5, (z.hi[0] - z.lo[0]) * k + 10, (z.hi[1] - z.lo[1]) * k + 10); c.clip(); c.imageSmoothingEnabled = paint.kind !== 'pixel'; c.imageSmoothingQuality = 'high'; c.drawImage(lows, x0, y0, W * step, H * step); c.restore();
  }

  const clean = make(); clean.width = clean.height = size; clean.getContext('2d').drawImage(C, 0, 0); const fresh = c.createPattern(clean, 'no-repeat') , flat = [[c, fresh], [d, '#808080'], [g, g.fillStyle], [m, m.fillStyle]];
  // 3층. 부품의 테두리: 틈의 그늘, 이음 홈, 볼트. 4층. 모서리 벗겨짐.
  const P = (z, p, w) => { const q = [p[0], p[1] - (w ? w.y : 0), p[2] - (w ? w.z : 0)], view = views[z.view]; return [z.at[0] + (view.u(q) - z.lo[0]) * k, z.at[1] + (z.hi[1] - view.v(q)) * k]; };
  for (const z of zones) {
    const once = new Set(), list = [...z.parts].map(([part, tris]) => { let deep = -1e9; const p = part.geo.attributes.position.array; for (const t of tris) for (let i = 0; i < 3; i++) deep = max(deep, views[z.view].deep([p[t * 9 + i * 3], p[t * 9 + i * 3 + 1], p[t * 9 + i * 3 + 2]])); return { part, tris, deep }; }).sort((a, b) => a.deep - b.deep);
    c.save(); d.save(); g.save(); m.save(); for (const t of [c, d, g, m]) { t.beginPath(); t.rect(z.at[0] - 4, z.at[1] - 4, (z.hi[0] - z.lo[0]) * k + 8, (z.hi[1] - z.lo[1]) * k + 8); t.clip(); t.lineJoin = 'round'; }
    for (const { part, tris } of list) {
      if (part.skinEdges === false) continue;
      if (part.ink) { cover(part.ink === 'skin' ? flat : [[c, css(part.ink, .7)], [g, 'rgba(255,255,255,.7)'], [m, 'rgba(0,0,0,.7)']], z, part, tris); continue; }
      if (part.wheel) { const p = part.geo.attributes.position, tag = 'w' + p.count; if (once.has(tag)) continue; once.add(tag); }
      const p = part.geo.attributes.position.array, edges = new Map(), key = q => `${round(q[0])},${round(q[1])}`;
      for (const t of tris) { const q = [0, 1, 2].map(i => P(z, [p[t * 9 + i * 3], p[t * 9 + i * 3 + 1], p[t * 9 + i * 3 + 2]], part.wheel)); for (let i = 0; i < 3; i++) { const a = q[i], b = q[(i + 1) % 3], ka = key(a), kb = key(b); if (ka === kb) continue; const id = ka < kb ? ka + '|' + kb : kb + '|' + ka; edges.has(id) ? edges.get(id)[2]++ : edges.set(id, [a, b, 1]); } }
      const rim = [...edges.values()].filter(e => e[2] === 1); if (!rim.length) continue;
      if (part.smooth) { seams(z, part, tris); continue; }
      const path = t => { t.beginPath(); for (const [a, b] of rim) { t.moveTo(a[0], a[1]); t.lineTo(b[0], b[1]); } };
      let box = [1e9, 1e9, -1e9, -1e9]; for (const [a, b] of rim) box = [min(box[0], a[0], b[0]), min(box[1], a[1], b[1]), max(box[2], a[0], b[0]), max(box[3], a[1], b[1])];
      const bw = box[2] - box[0], bh = box[3] - box[1], big = min(1, max(bw, bh) / 90 * 1120 / size), u = k / 170;
      // 앞에 선 부품은 뒤에 가린 부품의 선을 덮는다.
      cover(flat, z, part, tris);
      if (part.plate && big > .2) { const t = roll(); c.fillStyle = t > .5 ? `rgba(255,246,222,${(.03 + (t - .5) * .2) * tone0})` : `rgba(16,12,8,${(.04 + (.5 - t) * .3) * tone0})`; c.beginPath(); for (const t of tris) { for (let i = 0; i < 3; i++) { const q = P(z, [p[t * 9 + i * 3], p[t * 9 + i * 3 + 1], p[t * 9 + i * 3 + 2]], part.wheel); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); } } c.fill(); }
      for (const [w, a] of [[46, .05], [24, .09], [11, .14], [5, .18]]) { path(c); c.lineWidth = w * u * (.35 + .65 * big); c.strokeStyle = `rgba(22,18,13,${a * (.5 + .5 * big)})`; c.stroke(); }
      path(c); c.lineWidth = 1.7 * u; c.strokeStyle = 'rgba(14,12,10,.55)'; c.stroke(); path(d); d.lineWidth = 2.4 * u; d.strokeStyle = 'rgba(70,70,70,.8)'; d.stroke(); path(g); g.lineWidth = 5 * u; g.strokeStyle = 'rgba(245,245,245,.5)'; g.stroke();
      if (part.plate && min(bw, bh) > 26 * u && max(bw, bh) < 1.7 * k && !part.bare) { // 가장자리를 따라 볼트와 용접 줄
        const gap = 27 * u, inset = 7 * u;
        for (const [a, b] of rim) { const l = hypot(b[0] - a[0], b[1] - a[1]); if (l < gap * 1.2) continue; const ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, mx = (box[0] + box[2]) / 2, my = (box[1] + box[3]) / 2; let nx = -uy, ny = ux; if ((mx - a[0]) * nx + (my - a[1]) * ny < 0) { nx = -nx; ny = -ny; }
          for (let t = gap * .6; t < l; t += gap) bolt(a[0] + ux * t + nx * inset, a[1] + uy * t + ny * inset, 1.5 * u); }
      }
      // 모서리는 닳아 밝다: 안쪽으로 가는 밝은 줄을 긋고, 그 위에 쇠가 드러난 조각을 얹는다.
      path(c); c.lineWidth = 1.5 * u; c.setLineDash([(6 + roll() * 22) * u, (4 + roll() * 16) * u]); c.strokeStyle = css(base.map(v => min(255, v * 1.45 + 26)), .5 * (paint.wear ?? .5) * (.4 + .6 * big)); c.stroke(); c.setLineDash([]);
      const wear = (paint.wear ?? .5) * (part.plate ? 1 : .7); // 4층
      for (const [a, b] of rim) { const l = hypot(b[0] - a[0], b[1] - a[1]); for (let t = roll() * 60 * u; t < l; t += (8 + roll() * 60) * u / max(.1, wear)) { const x = a[0] + (b[0] - a[0]) * t / l, y = a[1] + (b[1] - a[1]) * t / l, r = (.8 + roll() * roll() * roll() * 7) * u, w = r * (1 + roll() * 3), ang = atan2(b[1] - a[1], b[0] - a[0]); const bare = roll() > .4; for (const [q, s] of [[c, bare ? 'rgba(150,148,140,.62)' : 'rgba(38,30,24,.6)'], [g, 'rgba(90,90,90,.7)'], [m, bare ? 'rgba(225,225,225,.8)' : 'rgba(90,90,90,.4)']]) { q.fillStyle = s; q.beginPath(); q.ellipse(x, y, w, r * .7, ang, 0, PI * 2); q.fill(); } } }
    }
    for (const t of [c, d, g, m]) t.restore();
  }
  /** 부품의 삼각형을 그림마다 한 색으로 덮는다. */
  function cover(styles, z, { geo, wheel }, tris) {
    const p = geo.attributes.position.array;
    for (const [t, style] of styles) { t.fillStyle = style; t.beginPath(); for (const n of tris) for (let i = 0; i < 3; i++) { const q = P(z, [p[n * 9 + i * 3], p[n * 9 + i * 3 + 1], p[n * 9 + i * 3 + 2]], wheel); i ? t.lineTo(q[0], q[1]) : t.moveTo(q[0], q[1]); } t.fill(); }
  }
  /** 둥근 몸통에는 판의 경계 대신 정비창과 외피 이음의 가는 줄을 긋는다. */
  function seams(z, part, tris) {
    const p = part.geo.attributes.position.array; let a = [1e9, 1e9], b = [-1e9, -1e9]; for (const t of tris) for (let i = 0; i < 3; i++) { const q = P(z, [p[t * 9 + i * 3], p[t * 9 + i * 3 + 1], p[t * 9 + i * 3 + 2]]); for (const j of [0, 1]) { a[j] = min(a[j], q[j]); b[j] = max(b[j], q[j]); } }
    const shape = t => { t.beginPath(); for (const n of tris) { for (let i = 0; i < 3; i++) { const q = P(z, [p[n * 9 + i * 3], p[n * 9 + i * 3 + 1], p[n * 9 + i * 3 + 2]]); i ? t.lineTo(q[0], q[1]) : t.moveTo(q[0], q[1]); } } };
    for (const [t, style] of flat) { t.fillStyle = style; shape(t); t.fill(); }
    if (!part.plate) return;
    const u = k / 170, w = b[0] - a[0], h = b[1] - a[1], tall = h > w, long = max(w, h), wide = min(w, h), lines = []; for (let s = (.3 + roll() * .4) * k; s < long; s += (.45 + roll() * .9) * k) lines.push(s);
    for (const t of [c, d, g]) { t.save(); shape(t); t.clip(); }
    const draw = (x0, y0, x1, y1, n = 1.1) => { for (const [t, s, f] of [[c, 'rgba(12,13,14,.72)', 1.15], [d, 'rgba(88,88,88,.85)', 1.4], [c, 'rgba(255,255,255,.07)', .7]]) { const off = f < 1 ? 1.1 * u : 0; t.strokeStyle = s; t.lineWidth = n * f * u; t.beginPath(); t.moveTo(x0 + off, y0 + off); t.lineTo(x1 + off, y1 + off); t.stroke(); } };
    for (const s of lines) { tall ? draw(a[0], a[1] + s, b[0], a[1] + s) : draw(a[0] + s, a[1], a[0] + s, b[1]); }
    for (const t of [.3, .68]) tall ? draw(a[0] + wide * t, a[1], a[0] + wide * t, b[1], .9) : draw(a[0], a[1] + wide * t, b[0], a[1] + wide * t, .9);
    for (let i = 0; i < long * wide / k / k * 1.1; i++) { const pw = (.18 + roll() * .4) * k, ph = (.14 + roll() * .24) * k, x = a[0] + roll() * w, y = a[1] + roll() * h; if (roll() > .5) { c.fillStyle = roll() > .5 ? 'rgba(255,255,255,.045)' : 'rgba(0,0,0,.06)'; c.fillRect(x, y, pw, ph); } draw(x, y, x + pw, y, .8); draw(x, y + ph, x + pw, y + ph, .8); draw(x, y, x, y + ph, .8); draw(x + pw, y, x + pw, y + ph, .8); for (let q = 0; q <= pw; q += 9 * u) for (const e of [4 * u, ph - 4 * u]) { c.fillStyle = 'rgba(20,20,20,.35)'; c.fillRect(x + q, y + e, 1.1 * u, 1.1 * u); } }
    for (const t of [c, d, g]) t.restore();
  }
  function bolt(x, y, r) { c.fillStyle = 'rgba(12,11,9,.5)'; c.beginPath(); c.arc(x, y, r * 1.5, 0, PI * 2); c.fill(); c.fillStyle = css(base.map(v => v * 1.12), .75); c.beginPath(); c.arc(x - r * .2, y - r * .2, r, 0, PI * 2); c.fill(); d.fillStyle = '#5c5c5c'; d.beginPath(); d.arc(x, y, r * 1.6, 0, PI * 2); d.fill(); d.fillStyle = '#e2e2e2'; d.beginPath(); d.arc(x, y, r, 0, PI * 2); d.fill(); }

  /** 표식 둘레에 손잡이·상자가 지나지 않는 가장 가까운 자리를 찾는다. 걸리는 부품을 성긴 칸에 적어 두고 본다. */
  const grids = new Map(), cell = .05;
  function freeSpot(z, want, mark) {
    const key = z.key; if (!grids.has(key)) {
      const gw = Math.ceil((z.hi[0] - z.lo[0]) / cell) + 1, gh = Math.ceil((z.hi[1] - z.lo[1]) / cell) + 1, block = new Uint8Array(gw * gh), host = new Float32Array(gw * gh).fill(-1e9), view = views[z.view], list = [];
      for (const part of parts) { if (part.zone !== z.zone || part.wheel || part.ink) continue; const p = part.geo.attributes.position.array, n = part.geo.attributes.normal.array; for (let t = 0; t < p.length; t += 9) { if (view.deep([n[t], n[t + 1], n[t + 2]]) < .2) continue; const q = [0, 3, 6].map(i => [p[t + i], p[t + i + 1], p[t + i + 2]]), U = q.map(v => (view.u(v) - z.lo[0]) / cell), V = q.map(v => (view.v(v) - z.lo[1]) / cell); list.push([min(...U), max(...U), min(...V), max(...V), U, V, (view.deep(q[0]) + view.deep(q[1]) + view.deep(q[2])) / 3, part.plate && part.mat === 'paint']); } }
      const inside = (U, V, x, y) => { let s = 0; for (let i = 0; i < 3; i++) { const j = (i + 1) % 3, e = (U[j] - U[i]) * (y - V[i]) - (V[j] - V[i]) * (x - U[i]); if (e > .3) s |= 1; if (e < -.3) s |= 2; } return s !== 3; };
      for (const wide of [true, false]) for (const [x0, x1, y0, y1, U, V, deep, plate] of list) { if (plate !== wide) continue; for (let y = max(0, floor(y0)); y <= min(gh - 1, y1); y++) for (let x = max(0, floor(x0)); x <= min(gw - 1, x1); x++) { if (wide && !inside(U, V, x + .5, y + .5)) continue; const i = y * gw + x; if (wide) { if (deep > host[i] + .04) host[i] = deep; } else if (deep > host[i] - .02) block[i] = 1; } }
      grids.set(key, { gw, gh, block, host });
    }
    const { gw, gh, block, host } = grids.get(key); let outer = -1e9; if (mark.outer) for (const v of host) outer = max(outer, v); // 치마 뒤의 안쪽 차체처럼 가려지는 면은 쓰지 않는다
    for (const shrink of [1, .8, .62]) { const at = place(shrink); if (at) { mark.size *= shrink; return at; } }
    return [-1, -1];
    function place(shrink) {
    const U0 = ((want[0] - z.at[0]) / k) / cell, V0 = ((z.hi[1] - z.lo[1]) - (want[1] - z.at[1]) / k) / cell, rw = mark.size * shrink * (mark.is === 'long' ? 2.2 : mark.is === 'short' ? 1.05 : .62) / cell + .6, rh = mark.size * shrink * .56 / cell + .4;
    let best = [(mark.reach ?? 1.6) / cell, -1, -1];
    for (let y = Math.ceil(rh); y < gh - rh; y++) for (let x = Math.ceil(rw); x < gw - rw; x++) { const far = hypot(x - U0, (y - V0) * 1.3); if (far >= best[0]) continue; let ok = true, lo = 1e9, hi = -1e9; for (let b = floor(y - rh); ok && b <= y + rh; b++) for (let a = floor(x - rw); a <= x + rw; a++) { const i = b * gw + a; if (block[i] || host[i] < outer - .5) { ok = false; break; } lo = min(lo, host[i]); hi = max(hi, host[i]); } if (ok && hi - lo < .3) best = [far, x, y]; }
    if (best[1] < 0) return null;
    for (let b = floor(best[2] - rh); b <= best[2] + rh; b++) for (let a = floor(best[1] - rw); a <= best[1] + rw; a++) block[b * gw + a] = 1; // 다음 표식이 겹치지 않게
    return [z.at[0] + (best[1] + .5) * cell * k, z.at[1] + (z.hi[1] - z.lo[1] - (best[2] + .5) * cell) * k];
    }
  }
  // 번호와 국가 표식은 먼지 아래에 놓여 함께 바랜다.
  for (const mark of marks.map(m => ({ ...m }))) { const z = zones.find(q => q.zone === mark.zone && q.view === mark.view); if (z) { const [x, y] = freeSpot(z, P(z, mark.at), mark); if (x < 0) continue; c.save(); c.beginPath(); c.rect(z.at[0] - 3, z.at[1] - 3, (z.hi[0] - z.lo[0]) * k + 6, (z.hi[1] - z.lo[1]) * k + 6); c.clip(); c.translate(x, y); c.rotate(mark.turn ?? 0); mark.draw(c, mark.size * k); c.restore(); } }

  // 5층. 긁힘, 흘러내린 때와 녹, 기름 자국, 아래로 갈수록 짙은 먼지와 흙. 전투 거리에서도 보이게 큰 얼룩부터 작은 것까지 크기를 달리한다.
  const worn = paint.wear ?? .5, dirty = paint.dust ?? .5, mud = dust.map((v, i) => v * [.62, .56, .48][i]), patch = (x, y, r, color, a, squash = 1) => { const f = c.createRadialGradient(0, 0, 0, 0, 0, r); f.addColorStop(0, css(color, a)); f.addColorStop(.55, css(color, a * .55)); f.addColorStop(1, css(color, 0)); c.save(); c.translate(x, y); c.scale(1, squash); c.fillStyle = f; c.fillRect(-r, -r, r * 2, r * 2); c.restore(); };
  for (const z of zones) {
    const x = z.at[0], y = z.at[1], w = (z.hi[0] - z.lo[0]) * k, h = (z.hi[1] - z.lo[1]) * k, area = w * h / 1e4, up = z.view !== 'top', u = k / 170, body = z.zone === 'body', amount = dirty * (z.zone === 'wheel' ? 1.2 : body ? 1 : .6);
    c.save(); g.save(); m.save(); for (const t of [c, g, m]) { t.beginPath(); t.rect(x - 4, y - 4, w + 8, h + 8); t.clip(); }
    // 햇볕에 바랜 큰 얼룩
    for (let i = 0; i < area * .5; i++) patch(x + roll() * w, y + roll() * h, (30 + roll() * 110) * u, roll() > .45 ? base.map(v => min(255, v * 1.3 + 18)) : base.map(v => v * .55), .2 * tone0, .5 + roll() * .6);
    for (let i = 0; i < area * 2.4 * worn; i++) { const a = x + roll() * w, b = y + roll() * h, l = (8 + roll() * 46) * u, t = (roll() - .5) * 1.1 + (roll() > .8 ? 1.5 : 0); for (const [q, s, n] of [[c, roll() > .45 ? 'rgba(214,208,192,.34)' : 'rgba(26,21,16,.4)', 1.1], [g, 'rgba(120,120,120,.5)', 1.3]]) { q.strokeStyle = s; q.lineWidth = n * u; q.beginPath(); q.moveTo(a, b); q.lineTo(a + cos(t) * l, b + sin(t) * l); q.stroke(); } }
    if (up) for (let i = 0; i < area * 4.2 * (.4 + dirty); i++) { const a = x + roll() * w, b = y + roll() * roll() * h * .8, l = min(h * .95, (22 + roll() * 130) * u), t = (1.4 + roll() * roll() * 11) * u, f = c.createLinearGradient(0, b, 0, b + l), kind = roll(), color = kind < .22 * worn * 2 ? [116, 58, 26] : kind < .75 ? [30, 24, 17] : dust, s = kind < .75 ? .34 : .3; f.addColorStop(0, css(color, 0)); f.addColorStop(.08, css(color, s * (.5 + roll() * .5))); f.addColorStop(1, css(color, 0)); c.fillStyle = f; c.fillRect(a, b, t, l); g.fillStyle = `rgba(235,235,235,${.16})`; g.fillRect(a, b, t, l); }
    else for (let i = 0; i < area * .9 * (.3 + dirty); i++) { const r = (5 + roll() * roll() * 30) * u, a = x + roll() * w, b = y + roll() * h; patch(a, b, r, [20, 16, 12], .42, .6 + roll() * .5); g.fillStyle = 'rgba(70,70,70,.3)'; g.beginPath(); g.ellipse(a, b, r * .6, r * .4, 0, 0, PI * 2); g.fill(); } // 기름 자국
    if (up && body || z.zone === 'wheel') { // 흙: 아래 가장자리에서 들쭉날쭉 올라온다
      const f = c.createLinearGradient(0, y + h, 0, y); f.addColorStop(0, css(mud, .85 * amount)); f.addColorStop(.22, css(mud, .5 * amount)); f.addColorStop(.5, css(dust, .3 * amount)); f.addColorStop(1, css(dust, .05 * amount)); c.fillStyle = f; c.fillRect(x - 4, y - 4, w + 8, h + 8);
      for (let i = 0; i < w / u / 5 * amount; i++) { const tall = roll() * roll() * h * .62; patch(x + roll() * w, y + h - tall, (5 + roll() * 22) * u, roll() > .4 ? mud : dust, .5 * amount, .6 + roll()); }
      const r = g.createLinearGradient(0, y + h, 0, y); r.addColorStop(0, `rgba(250,250,250,${.9 * amount})`); r.addColorStop(1, 'rgba(250,250,250,0)'); g.fillStyle = r; g.fillRect(x - 4, y - 4, w + 8, h + 8); m.fillStyle = 'rgba(0,0,0,.3)'; m.fillRect(x - 4, y + h * .6, w + 8, h * .4 + 4);
    } else if (up) { const f = c.createLinearGradient(0, y + h, 0, y); f.addColorStop(0, css(dust, .5 * amount)); f.addColorStop(.6, css(dust, .12 * amount)); f.addColorStop(1, css(dust, 0)); c.fillStyle = f; c.fillRect(x - 4, y - 4, w + 8, h + 8); }
    else { c.fillStyle = css(dust, .16 * amount); c.fillRect(x - 4, y - 4, w + 8, h + 8); for (let i = 0; i < area * 1.3 * amount; i++) patch(x + roll() * w, y + roll() * h, (20 + roll() * 70) * u, dust, .3 * amount, .4 + roll() * .8); }
    for (let i = 0; i < area * 6 * amount; i++) patch(x + roll() * w, y + (up ? 1 - roll() * roll() : roll()) * h, (2 + roll() * 14) * u, dust, .34 * amount);
    c.restore(); g.restore(); m.restore();
  }
  const reduce = ctx => {
    if (detail === size) return ctx;
    const small = paper(detail, make).getContext('2d', { willReadFrequently: true });
    small.imageSmoothingQuality = 'high';
    small.drawImage(ctx.canvas, 0, 0, detail, detail);
    return small;
  };
  return { color: C, normal: normals(reduce(d), detail, make), surface: combine(reduce(g), reduce(m), detail) };
}
/** 높이에서 법선을 만든다. */
function normals(ctx, size, make) {
  const src = ctx.getImageData(0, 0, size, size).data, h = new Uint8Array(size * size); for (let i = 0; i < h.length; i++) h[i] = src[i * 4];
  const out = ctx.createImageData(size, size), px = out.data;
  for (let y = 0; y < size; y++) { const a = (y ? y - 1 : 0) * size, b = y * size, e = (y < size - 1 ? y + 1 : y) * size; for (let x = 0; x < size; x++) { const l = x ? x - 1 : 0, r = x < size - 1 ? x + 1 : x, nx = (h[a + l] + 2 * h[b + l] + h[e + l] - h[a + r] - 2 * h[b + r] - h[e + r]) / 255 * 1.6, ny = (h[e + l] + 2 * h[e + x] + h[e + r] - h[a + l] - 2 * h[a + x] - h[a + r]) / 255 * 1.6, k = 127 / Math.sqrt(nx * nx + ny * ny + 1), o = (b + x) * 4; px[o] = 128 + nx * k; px[o + 1] = 128 + ny * k; px[o + 2] = 128 + k; px[o + 3] = 255; } }
  const c = make(); c.width = c.height = size; c.getContext('2d').putImageData(out, 0, 0); return c;
}
/** 거칠기는 초록, 금속은 파랑 자리에 함께 담는다. three 가 그 자리에서 읽는다. */
function combine(g, m, size) { const a = g.getImageData(0, 0, size, size), b = m.getImageData(0, 0, size, size).data, p = a.data; for (let i = 0; i < p.length; i += 4) { p[i] = 255; p[i + 2] = b[i]; } g.putImageData(a, 0, 0); return g.canvas; }
