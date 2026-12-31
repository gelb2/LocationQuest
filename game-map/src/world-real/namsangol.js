// 정본: [남산골한옥마을](../../../design/landmarks/NAMSAN-SUMMIT-CANON.md#남산골한옥마을)
import * as THREE from 'three';
import { shotsIn } from '../mapped/shots.js';
import { Parts, PartsDraft, partsMaterial } from './parts.js';
import { compactPartSteps } from './small-attributes.js';
import { addPerson } from './people.js';
import { seat } from './scenery.js';

// The village pin is between buildings. The Min residence is east of it.
// Keep the recess of its courtyard open instead of boxing the whole parcel.
export function villagePlan(data) {
  const item = data.structures.buildings.find(b => b.id === 'osm/way/369965861:0' && b.roof === 'hanok');
  if (!item || item.ring.length !== 13) return;
  const shot = shotsIn(data.manifest).find(s => s.name === '남산골한옥마을');
  if (!shot) return;
  const [x, z] = item.ring[3], [ex, ez] = item.ring[4], span = Math.hypot(ex - x, ez - z);
  if (Math.abs(span - 20.53) > .5) return;
  const u = (ex - x) / span, v = (ez - z) / span;
  const at = (east, south) => [x + u * east - v * south, z + v * east + u * south];
  const floor = item.baseY;
  const subject = { name: shot.name, kind: shot.kind, origin: shot.point, point: at(4, 9), floor, toRoad: [-v, u],
    reach: 8, sun: 24, ideal: 0, wide: 4, target: [0, 0, 2.69], shown: [[-3, 0, 3], [3, 0, 3], [0, -3, 5]],
    away: [10.4, 10.8, 11.1], up: [1.7, 2, 2.3], narrow: 1.08 };
  const yard = { ring: [at(-.5, 8), at(9.5, 8), at(9.5, 21), at(-.5, 21), at(-.5, 8)], holes: [] };
  return { id: item.id, at, u, v, floor, subject, yard };
}

function wing(roof, long, wide, bays, height, gate, stair) {
  const p = new PartsDraft(new Parts()), oak = '#70452c', dark = '#42291f', stone = '#afa292';
  const width = long * 2, step = width / bays, face = wide - .68;
  p.box([width + .46, 2.1, wide * 2 + .54], [0, -.61, 0], stone);
  p.box([width + .5, .15, wide * 2 + .6], [0, .49, 0], '#c4b8a8');
  p.box([width, .28, wide * 2], [0, .69, 0], oak);
  for (const side of [1, -1]) {
    const z = face * side;
    p.box([width, .22, .26], [0, height - .38, z], dark);
    p.box([width + .3, .16, .3], [0, height - .16, z], oak);
    for (let i = 0; i <= bays; i++) {
      const x = i * step - long;
      p.box([.26, height - .55, .26], [x, height / 2 + .275, z], oak);
      p.box([.38, .34, .38], [x, .73, z], stone);
      if (i === bays) continue;
      const cx = x + step / 2;
      p.box([step, height - 1.15, .15], [cx, (height + .5) / 2, z], '#ded4bd');
      const door = gate ? i === 1 : side === 1 && Math.abs(cx - stair) < step / 2;
      if (gate && !door) {
        p.box([step, .12, .21], [cx, 1.37, z], dark);
        continue;
      }
      if (!gate && side === 1) {
        // Red and blue lanterns under the court eaves in Seoul's 2019 photograph.
        const edge = wide + .63;
        p.bar([cx, height - .37, edge], [cx, height, edge], .019, dark);
        p.bar([cx, height - .61, edge], [cx, height - .34, edge], .135, '#ba3529', { glow: .5 });
        p.bar([cx, height - .84, edge], [cx, height - .61, edge], .135, '#22498a', { glow: .25 });
        p.bar([cx, height - .87, edge], [cx, height - .84, edge], .14, dark);
      }
      const base = door ? .84 : 1.14, top = height - .64;
      const front = z + side * .11;
      p.box([step - .38, top - base + .16, .1], [cx, (top + base) / 2, front], dark);
      for (const hand of [-1, 1]) {
        const px = cx + hand * (step - .44) / 4, panel = step / 2 - .30;
        p.box([panel, top - base, .06], [px, (top + base) / 2, front + side * .07], door ? '#623c25' : '#ae9673', { glow: door ? 0 : .18 });
        for (let n = -2; n <= 2; n++) p.box([.028, top - base, .03], [px + panel * n / 5, (top + base) / 2, front + side * .12], oak);
        for (const fraction of [.15, .5, .85]) p.box([panel, .05, .04], [px, base + fraction * (top - base), front + side * .12], dark);
      }
      p.box([step * .58, .2, .05], [cx, .26, side * (wide + .28)], '#453e36');
    }
    p.box([.16, height - .78, 2 * face], [side * long, (height + .78) / 2, 0], '#e0d5bf');
    for (const level of [1, height - .4]) p.box([.23, .14, 2 * face], [side * long, level, 0], dark);
  }
  for (let i = 0; i < 3; i++) p.box([2.2, .64 - .16 * i, .38], [stair, .32 - i * .08, wide + .47 + .36 * i], stone);
  roof(p, long + .85, wide + .94, height, false, { rise: gate ? 1.05 : 1.63, curl: .34, gable: !gate, figures: false, rafters: [oak, '#cfbfa0'] });
  return p;
}

/** 채마다, 그리고 한 채를 지으면서도 쉰다. 재질을 돌려준다. */
export function* villageSteps(group, plan, detail, roof) {
  const { at, u, v, floor } = plan;
  const material = partsMaterial('관훈동 민씨 가옥', detail, [0, -1000, 0]);
  function* place(geometry, point, toRoad) {
    const mesh = new THREE.Mesh(yield* compactPartSteps(geometry), material);
    mesh.applyMatrix4(seat({ point, toRoad }, () => floor, { lift: 0 }));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  yield* place(yield* wing(roof, 10.15, 4.25, 7, 3.52, false, -5.8).buildSteps({ compact: true }), at(10.25, 4.34), [-v, u]);
  yield;
  yield* place(yield* wing(roof, 5.9, 5.18, 4, 3.37, false, 1.475).buildSteps({ compact: true }), at(14.65, 14.85), [-u, -v]);
  yield;
  yield* place(yield* wing(roof, 10.45, 1.46, 7, 3.04, true, -5.97).buildSteps({ compact: true }), at(-1.53, 5.13), [u, v]);
  yield;
  const court = new Parts();
  // The ground rises about 90 cm towards the south end. The packed earth
  // meets the steps at the north wall and climbs gently to the entrance.
  court.box([9.4, .65, 13], [0, .08, 0], '#bfa47b', { turn: [-.052, 0, 0] });
  addPerson(court, [3.4, .19, -4.14], -1.3, { coat: '#863d33', bag: '#413428' });
  addPerson(court, [-2.77, .21, -3.72], .76, { coat: '#d6c6a0', legs: '#485967' });
  yield* place(court.build({ compact: true }), at(4.32, 14.5), [-v, u]);
  return material;
}
