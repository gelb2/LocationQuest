// 정본: [적 기종과 3면도](../../../../design/BATTLE-CANON.md#적-기종과-3면도) · 안내: [외곽선 자료](../../../README.md#외곽선-자료)
import { box, cable, loft, mix, pixels, rod, stripe } from './kit.js';

const { abs, max, min, PI, sqrt } = Math;
const between = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
const clamp = (v, lo, hi) => max(lo, min(hi, v));

function station({ sections, soften }, i, t) {
  const a = sections[i], b = sections[i + 1], before = sections[i - 1] ?? a, after = sections[i + 2] ?? b;
  const dz = b.z - a.z, tt = t * t, ttt = tt * t;
  const outline = a.outline.map((p, j) => p.map((v, k) => {
    const w = b.outline[j][k], m = (w - before.outline[j][k]) * dz / (b.z - before.z);
    const n = (after.outline[j][k] - v) * dz / (after.z - a.z);
    const curved = (2 * ttt - 3 * tt + 1) * v + (ttt - 2 * tt + t) * m + (-2 * ttt + 3 * tt) * w + (ttt - tt) * n;
    return clamp(curved, min(v, w), max(v, w));
  }));
  if (!soften) return outline;
  return outline.flatMap((p, j) => {
    const prev = outline.at(j - 1), next = outline[(j + 1) % outline.length];
    const k = typeof soften === 'number' ? soften : soften[j];
    return [between(p, prev, k), between(p, next, k)];
  });
}

export function airSections(part, tier) {
  const { sections, soften, axial = 2 } = part;
  if (!soften && !part.axial) return sections.map(({ z, outline }) => outline.map(([x, y]) => [x, y, z]));
  const steps = tier === 2 ? 1 : axial;
  const rings = sections.slice(0, -1).flatMap(({ z }, i) => Array.from({ length: steps }, (_, j) => {
    const t = j / steps, at = mix(z, sections[i + 1].z, t);
    return station(part, i, t).map(([x, y]) => [x, y, at]);
  }));
  rings.push(station(part, sections.length - 2, 1).map(([x, y]) => [x, y, sections.at(-1).z]));
  if (tier !== 2 || !soften) return rings;
  // 먼 단계는 각 모서리의 양쪽 대신 모서리 가운데를 잇는다.
  return rings.map(r => r.filter((_, i) => i % 2 === 0).map((p, i) => between(p, r[i * 2 + 1], .5)));
}

function edges(plan, x) {
  const z = [];
  for (let i = 0; i < plan.length; i++) {
    const [a, p] = plan[i], [b, q] = plan[(i + 1) % plan.length];
    if (x < min(a, b) || x > max(a, b)) continue;
    if (a === b) z.push(p, q);
    else z.push(mix(p, q, (x - a) / (b - a)));
  }
  return [min(...z), max(...z)];
}

// 둥근 앞전에서 가장 두꺼운 곳을 지나 얇은 뒷전으로 이어지는 단면.
function height(t) {
  return 5 * (.2969 * sqrt(1 - t) - .126 * (1 - t) - .3516 * (1 - t) ** 2 + .2843 * (1 - t) ** 3 - .1036 * (1 - t) ** 4);
}

export function airfoil({ plan, thick, dihedral = 0, tip = .28, droop = 0, controls = [], skin = .025 }, tier) {
  const sections = [...new Set(plan.map(([x]) => x))].sort((a, b) => a - b);
  const lo = sections[0], hi = sections.at(-1), span = max(abs(lo), abs(hi)), slope = Math.tan(dihedral * PI / 180);
  const profile = x => {
    const [rear, front] = edges(plan, x), u = abs(x) / span, chord = max(front - rear, .013);
    return { rear, chord, mid: x * slope - droop * u ** 2, thickness: thick * mix(1, tip, u) };
  };
  const at = (x, t, side = 1, offset = 0) => {
    const p = profile(x);
    return [x, p.mid + side * (max(skin * .17, p.thickness * height(t)) + offset), p.rear + t * p.chord];
  };
  const samples = [[0, .12, .35, .59, .78, .91, .974, 1], [0, .28, .66, .92, 1], [0, .62, 1]][tier];
  const ring = x => [...samples.map(t => at(x, t)), ...[...samples].reverse().map(t => at(x, t, -1))];
  const geometry = loft(sections.map(ring), { crease: .48 });
  if (!controls.length || pixels(.012) < .25) return { geometry, lines: [] };
  const lines = controls.flatMap(([start, end, chord, edge = 0]) => {
    const x0 = mix(lo, hi, start), x1 = mix(lo, hi, end);
    const points = [x0, ...sections.filter(x => x > x0 && x < x1), x1];
    return [1, -1].map(side => {
      const p = points.map(x => at(x, chord, side, .003));
      if (edge !== chord) { p.unshift(at(x0, edge, side, .003)); p.push(at(x1, edge, side, .003)); }
      return tier ? stripe(p.map(([x, y, z]) => [x, y + side * .006, z]), .006, side) : cable(p, .006, 4, 2);
    });
  });
  return { geometry, lines };
}

/** 유리의 양쪽 밑변에서 테가 끝나는 두 점: [오른쪽, 왼쪽]. 둘레의 비율로 따로 고르면 한쪽이 유리 중간에 걸리므로, 왼쪽 점의 거울 자리를 오른쪽으로 쓴다. */
export function canopySills(row) {
  const left = Math.round(.66 * row.length), [x, y] = row[left], miss = p => Math.hypot(p[0] + x, p[1] - y);
  return [row.reduce((best, p, i) => miss(p) < miss(row[best]) ? i : best, 0), left];
}

export function canopyFrames(roof, tier) {
  if (!roof.frames) return [];
  const rows=airSections(roof, 0), step=roof.axial ?? 2, n=rows[0].length;
  const outside = (row,i) => {
    const p=row[i], middle=row.reduce((sum,v)=>sum+v[1],0)/n;
    return [p[0]*1.019,middle+(p[1]-middle)*1.029+.004,p[2]];
  };
  const window = canopySills(rows[rows.length>>1]);
  const frame = window.map(i=>cable(rows.map(row=>outside(row,i)),roof.frameWidth??.021,6,2));
  // 앞뒤로 달리는 살의 열린 끝을 막는다.
  if (roof.frameFollow) for (const i of window) for (const [end,next] of [[0,1],[rows.length-1,rows.length-2]]) {
    const p=outside(rows[end],i), q=outside(rows[next],i), far=Math.hypot(...p.map((v,k)=>v-q[k]));
    frame.push(rod(p,p.map((v,k)=>v+(v-q[k])/far*.012),(roof.frameWidth??.021)*1.02,6));
  }
  for (const i of roof.frames) {
    const row=rows[i*step];
    const rim=[...row.slice(window[1]),...row.slice(0,window[0]+1)];
    let arch=rim.map(p=>outside(row,row.indexOf(p)));
    // 긴 변은 가운데를 한 번 더 짚어 굽은 살이 유리에서 뜨지 않게 한다.
    if (roof.frameFollow) arch=arch.flatMap((p,j)=>j&&Math.hypot(p[0]-arch[j-1][0],p[1]-arch[j-1][1])>roof.frameFollow?[between(arch[j-1],p,.5),p]:[p]);
    frame.push(cable(arch,roof.frameWidth??.021,6,2));
  }
  return frame;
}

export function cockpits(yard, list, put) {
  for (const { at: [x, y, z], width: w, type = 'glass' } of list) {
    const place = (geo, mat, dx, dy, dz, rx = 0) => put(geo, mat, [x + dx, y + dy, z + dz], [rx, 0, 0]);
    place(box(w * 1.34, .20, 1.04, .055), 'pad', 0, -.06, .12);
    // 먼 모형에서 좌석은 8화소가 안 되고, 같은 검은 바탕에 묻혀 유리 너머로 구별되지 않는다.
    const seat = yard.tier < 2 ? 'seat' : undefined;
    if (seat) place(box(w * .86, .15, .53, .047), seat, 0, .06, -.08);
    if (seat) place(box(w * .80, .46, .16, .052), seat, 0, .24, -.31, -.16);
    if (seat) place(box(w * .50, .18, .15, .045), seat, 0, .415, -.35);
    place(box(w * 1.32, .24, .21, .036), 'pad', 0, .19, .49, -.25);
    place(box(w * .89, .062, .24, .021), 'gun', 0, .32, .49);
    for (const s of [-1, 1]) {
      place(box(.075, .36, .063, .019), 'steel', s * w * .37, .24, -.32, -.16);
      place(box(.048, .31, .016, .005), 'belt', s * w * .21, .25, -.214, -.16);
      place(box(.16, .09, .68, .026), 'gun', s * w * .58, .08, .06);
      place(box(.066, .13, .047, .007), 'steel', s * w * .27, -.02, .40, -.35);
      for (let row = 0; row < 5; row++) for (let col = 0; col < 2; col++) {
        place(box(.015, .016, .017, .003), col ? 'steel' : 'pad', s * (w * .58 - .036 + .054 * col), .13, -.14 + row * .10);
      }
    }
    for (const scale of [-.38, 0, .38]) {
      place(box(w * .30, .144, .026, .012), 'gun', w * scale, .185, .367, -.25);
      place(box(w * .244, .106, .013, .006), 'screen', w * scale, .185, .351, -.25);
      for (let i = 0; i < 5; i++) place(box(.012, .011, .008, 0), 'steel', w * (scale + (i - 2) * .051), .109, .352);
    }
    place(rod([0, 0, 0], [0, .18, -.03], .025, 10), 'gun', 0, .06, .17);
    place(box(.073, .09, .075, .018), 'pad', 0, .255, .13);
    if (type === 'hud' && !yard.tier) {
      place(box(.29, .034, .25, .012), 'pad', 0, .34, .48);
      place(box(.21, .14, .014, .002), 'hudGlass', 0, .388, .39, -.30);
    }
  }
}
