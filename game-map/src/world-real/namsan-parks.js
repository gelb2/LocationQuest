// 정본: 남산의 두 공원 안내도와 놀이시설
import maps from './namsan-park-maps.json' with { type: 'json' };
import { Parts } from './parts.js';
import { crowd, modelled } from './scenery.js';

export function parkBoard(ctx, name) {
  const { layers } = maps[name];
  ctx.save();
  ctx.translate(0, 42);
  ctx.beginPath();
  ctx.rect(0, 0, 420, 238);
  ctx.clip();
  ctx.fillStyle = '#e8dfca';
  ctx.fillRect(0, 0, 420, 238);
  for (const [key, color] of Object.entries({ green: '#afce89', wood: '#75aa78', water: '#70bcca', buildings: '#9a8775', roads: '#fff9df', paths: '#985326' })) {
    ctx.fillStyle = ctx.strokeStyle = color;
    for (const d of layers[key]) {
      const path = new Path2D(d);
      ctx.fill(path, 'evenodd');
      if (key === 'paths' || key === 'roads') ctx.stroke(path);
    }
  }
  ctx.beginPath();
  ctx.arc(210, 119, 10, 0, Math.PI * 2);
  ctx.fillStyle = '#bd3020';
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 4;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// Keep each upright vertical on the slope. Model coordinates are relative to the registered entrance.
export function playArea(plan, ground) {
  const [x, z] = plan.point, parts = new Parts();
  const post = (u, v, top, color) => parts.bar([u, ground(x + u, z + v) - .1, v], [u, top, v], .078, color);
  const teal = '#197b75', gold = '#f2a63c', red = '#d4573b', silver = '#bfc7c8';
  const swing = ground(x + 16, z - 7) + 2.74;
  for (const u of [14.2, 17.8]) for (const v of [-8.2, -5.8])
    parts.bar([u, ground(x + u, z + v) - .08, v], [u, swing, -7], .082, teal);
  parts.bar([14, swing, -7], [18, swing, -7], .1, gold);
  for (const u of [15.2, 16.8]) {
    const h = ground(x + u, z - 7) + .48;
    parts.box([.64, .08, .36], [u, h, -7], red);
    for (const dx of [-.29, .29]) parts.bar([u + dx, h, -7], [u + dx, swing, -7], .024, silver);
  }
  const deck = ground(x + 11, z - 13) + 1.5;
  for (const u of [10, 12]) for (const v of [-14, -12]) post(u, v, deck + 2, teal);
  parts.box([2.2, .18, 2.2], [11, deck, -13], gold);
  for (const side of [-1, 1]) {
    parts.box([1.6, .14, 2.68], [11 + side * .66, deck + 2.23, -13], red, { turn: [0, 0, -side * .45] });
    for (let i = 0; i < 6; i++) post(11 + side, -13.8 + .32 * i, deck + 1, gold);
    parts.bar([11 + side, deck + 1, -14], [11 + side, deck + 1, -12], .07, red);
  }
  for (let i = 0; i < 6; i++) parts.box([1.5, .13, .34], [11, deck - .24 * (i + 1), -14.25 - .31 * i], teal);
  const drop = deck - ground(x + 11, z - 8.7) - .25;
  const slope = { turn: [Math.atan2(drop, 3.3), 0, 0] };
  for (const u of [10.42, 11, 11.58]) parts.box([u === 11 ? 1.15 : .1, u === 11 ? .1 : .38, Math.hypot(drop, 3.3)],
    [u, deck - drop / 2 + (u === 11 ? 0 : .1), -10.35], u === 11 ? gold : red, slope);
  const tap = ground(x + 9, z - 4);
  parts.bar([9, tap - .1, -4], [9, tap + .8, -4], .19, teal);
  parts.bar([9, tap + .8, -4], [9, tap + .94, -4], .22, silver, { end: .36 });
  parts.bar([9, tap + .94, -4.22], [9, tap + 1.1, -4.22], .032, silver);
  return parts;
}

export function addPark(group, plan, ground, { solid, sheet, prints, name, map }, matrix, stone) {
  const small = plan.name === '소월길어린이공원';
  const [x, z] = plan.point, [dx, dz] = plan.toRoad;
  const u = small ? 1.8 : -3.65, v = small ? -1.65 : .25;
  const y = ground(x + dz * u + dx * v, z - dx * u + dz * v);
  const floor = ground(x, z);
  // Separate bearings on the hill. A rigid board must not shear the map.
  const pose = matrix.clone();
  pose.elements[1] = pose.elements[9] = 0;
  pose.elements[13] = floor;
  const h = y - floor;
  const boards = new Parts(), wood = small ? '#267469' : '#69452f';
  const half = small ? 1.54 : 1.18;
  for (const a of [u - half, u + half]) {
    const base = ground(x + dz * a + dx * v, z - dx * a + dz * v) - floor - .12;
    boards.box([.16, h + 2.84 - base, .18], [a, (base + h + 2.84) / 2, v], wood, { soft: .02 });
    boards.box([.24, .4, .27], [a, base + .2, v], '#837c71');
  }
  boards.box([half * 2, 1.83, .14], [u, h + 1.64, v], wood);
  if (small) {
    boards.box([3.26, .69, .18], [u, h + 2.7, v], '#de9f38', { soft: .04 });
    for (const a of [u - half, u + half]) boards.ball([.13, .13, .13], [a, h + 3.1, v], '#cb5637');
    crowd(group, () => modelled(playArea(plan, ground)), solid, [matrix.clone().makeTranslation(x, 0, z)], { name: 'Park piece', derived: true });
  } else {
    for (const side of [-1, 1]) boards.box([2.96, .1, .73], [u, h + 2.68, v + side * .3], '#483728', { turn: [side * .42, 0, 0] });
    boards.box([4.46, 1.15, 1.76], [0, -.67, 0], '#797465');
    crowd(group, () => modelled(stone()), solid, [pose], { name: 'Park piece', derived: true });
  }
  crowd(group, () => modelled(boards), solid, [pose], { name: 'Park piece', derived: true });
  crowd(group, () => sheet.quads([
    { at: small ? [u, h + 2.7, v + .096] : [0, 1.18, .425], run: [1, 0], size: [2.7, .675], box: name },
    { at: [u, h + 1.56, v + .077], run: [1, 0], size: [2.2, 1.47], box: map },
  ]), prints, [pose], { name: 'Park piece', cast: false });
}
