// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 무너진 자리에 남는 잔해. 건물 번호를 씨앗으로 쓰므로 조각을 다시 열어도 모양이 같다. 바닥 파편의 자리는 여기서만 쥔다.
import { field } from '../../../game-mode/src/field/hook.js';
import { bldDmgMat, debrisGeo, exposedCoreMat, rebarGeo, rebarMat, rubbleMat, winMat } from '../../../game-mode/src/world/buildings.js';
import { facadeGrid, facadeSkirt, storeys } from '../mapped/facade-grid.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { hashId } from '../mapped/spatial.js';
import { wallOf } from '../world-real/factory/exterior.js';
import { isPilotis } from '../world-real/factory/pilotis.js';
import { touch as touchDevice } from '../world-real/picture-size.js';
import * as cuts from './cut.js';
import { clearedKey } from './ground.js';
import { asPiece } from './piece-paint.js';
import { laidRuins, siteLimit, siteMost } from './ruin-lay.js';
import { looseChunks, ruinBars, ruinChunks, ruinFrame } from './ruin-frame.js';
import { pieceGeos } from './ruin-paint.js';
import { ruinWalls, wallIndices } from './ruin-walls.js';
import { batches } from './scene.js';
import { skipId } from './skip-id.js';
import * as THREE from './three.js';
import { battleWork } from './work.js';

/** 바닥에 누운 외벽 조각의 도형. 가로 좌표를 -1 아래로 적어 두면 셰이더가 놓인 폭에서 창의 칸 수를 읽는다(piece-paint.js). 그래서 창이 한 칸, 두 칸, 세 칸인 조각을 한 묶음으로 그린다. */
export const layGeo = new THREE.BufferGeometry();
{
  const [{ index, attributes: { position, normal, uv, rim } }] = pieceGeos, coords = new THREE.BufferAttribute(new Float32Array(uv.count * 2), 2);
  for (let i = 0; i < uv.count; i++) coords.setXY(i, -1 - uv.getX(i), uv.getY(i));
  layGeo.setIndex(index);
  for (const [name, attribute] of Object.entries({ position, normal, uv: coords, rim })) layGeo.setAttribute(name, attribute);
  layGeo.computeBoundingSphere();
}

export function ruinRubble(mats, paint, inReach) {
  // 개별 조각을 읽는 장면에는 절단 칸을 쓰고, 묶어 그리는 장면에는 남은 벽의 전용 칸을 둔다.
  const bank = batches.prepareWalls?.(() => {
    const shape = cuts.blank('wall', wallIndices / 2), depth = new THREE.BufferGeometry();
    shape.setAttribute('coverOwner', new THREE.BufferAttribute(new Uint16Array(wallIndices / 2), 1));
    shape.boundingSphere = depth.boundingSphere = new THREE.Sphere();
    for (const attr of Object.values(shape.attributes)) attr.setUsage(THREE.DynamicDrawUsage);
    const IndexType = wallIndices / 2 <= 65535 ? Uint16Array : Uint32Array;
    for (const geo of [shape, depth]) geo.setIndex(new THREE.BufferAttribute(new IndexType(wallIndices), 1).setUsage(THREE.DynamicDrawUsage));
    const materials = [...new Set(mats.facades)];
    return ruinWalls(new THREE.Mesh(shape, materials), new THREE.Mesh(depth, materials[0]), inReach,
      () => ({ bounds: new THREE.Box3(), ball: new THREE.Sphere() }));
  });
  // 잔해 벽 한 칸의 꺾은 점 셋(거리, 높이)과 삼각형 둘의 모서리.
  const bend = new Float64Array(6);
  const helper = new THREE.Object3D();
  let groundParts;
  const laid = laidRuins();
  const wallNames = ['position', 'normal', 'uv', 'rim'], skinNames = ['skin', 'tint', 'trim'], at = [0, 0, 0];
  /** 잔해를 치우고 자리를 돌려준다. */
  function clear(b) {
    laid.leave(b);
    if (!b.rubbleMesh) return;
    const data = b.rubbleMesh.userData;
    groundParts.clear(data);
    if (bank) bank.release(data); else cuts.releaseCuts(data);
  }
  const spanOf = (ring, i) => Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]), baysOf = span => Math.max(1, Math.round(span / 2.4));
  /** 남은 벽의 버텍스 수. 한 칸(2.4m)에 삼각형 넷이다. 1층이 뚫린 필로티에는 남는 벽이 없다. */
  function wallSize({ item, ring }) {
    if (isPilotis(item)) return 0;
    let count = 0;
    for (let i = 1; i < ring.length; i++) { const span = spanOf(ring, i); if (span >= 1.2) count += baysOf(span) * 12; }
    return count;
  }
  /** 무너진 자리의 잔해: 그 건물의 벽이 한두 층 높이로 들쭉날쭉 남고, 윤곽 안에 벽 조각·슬래브·철근이 쌓인다. */
  function build(b) {
    laid.enter(b);
    let state = hashId('ruin' + b.id) % 2147483646 + 1;
    const random = () => (state = state * 16807 % 2147483647) / 2147483647;
    skipId();
    const grp = b.floorState ??= { userData: { scraps: [], points: [], cuts: [] } };
    const { item, ring } = b, floor = storeys(item).height;
    let doubled = 0;
    for (let i = 0; i + 1 < ring.length; i++) doubled = doubled + ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    const area = Math.abs(doubled) / 2;
    // 벽의 꼭짓점은 작업 자리에 바로 적는다.
    const work = battleWork(), mark = work.mark(), wall = work.open();
    for (const name of wallNames) wall[name] = work.buffers[name];
    const { skin, style } = wallOf(item, mats.facades);
    if (skin) for (const name of skinNames) wall[name] = work.buffers[name];
    const open = isPilotis(item);
    let next = wall.first;
    // 필로티는 1층에 벽이 없다. 기둥과 보, 떨어진 벽 조각만 남는다.
    for (let i = open ? ring.length : 1; i < ring.length; i++) {
      const [ax, az] = ring[i - 1], [bx, bz] = ring[i], span = spanOf(ring, i);
      if (span < 1.2) continue;
      const dx = (bx - ax) / span, dz = (bz - az) / span, bays = baysOf(span), width = span / bays;
      // 모서리는 높게, 가운데는 낮게 남는다.
      let height = floor * (.5 + random() * .9);
      for (let k = 0; k < bays; k++) {
        const ends = Math.min(k, bays - 1 - k) === 0, top = random() < .26 && !ends ? .25 : floor * (ends ? .6 + random() * (b.isTall ? 1.5 : .7) : .25 + random() * (b.isTall ? 1.1 : .75));
        bend[0] = k * width; bend[1] = height;
        bend[2] = (k + .34 + random() * .3) * width; bend[3] = top * (.6 + random() * .6);
        bend[4] = (k + 1) * width; bend[5] = top;
        for (let q = 2; q < 6; q += 2) {
          const u0 = bend[q - 2], h0 = bend[q - 1], u1 = bend[q], h1 = bend[q + 1];
          work.need(next - wall.first + 6);
          const { position, normal, uv, rim } = work.buffers;
          // 삼각형 둘: 왼쪽 아래, 왼쪽 위, 오른쪽 위 / 왼쪽 아래, 오른쪽 위, 오른쪽 아래.
          for (let corner = 0; corner < 6; corner++, next++) {
            const u = corner === 0 || corner === 1 || corner === 3 ? u0 : u1, y = corner === 0 || corner === 3 || corner === 5 ? -facadeSkirt : corner === 1 ? h0 : h1, to = next * 3;
            position[to] = ax + dx * u; position[to + 1] = b.baseY + y; position[to + 2] = az + dz * u;
            normal[to] = dz; normal[to + 1] = 0; normal[to + 2] = -dx;
            uv[next * 2] = u / facadeGrid.width; uv[next * 2 + 1] = y / floor / facadeGrid.rows;
            rim[to] = span - u; rim[to + 1] = 3; rim[to + 2] = .5;
            if (skin) for (const name of skinNames) for (let part = 0; part < 4; part++) work.buffers[name][next * 4 + part] = skin[name][part];
          }
        }
        height = top;
      }
    }
    const corners = next - wall.first;
    work.seal(wall, corners);
    at[0] = b.x; at[1] = b.baseY; at[2] = b.z;
    if (bank && corners) {
      skipId();
      bank.put(b, grp.userData, wall, mats.facades[style]);
    } else if (!bank) cuts.eachPiece(wall, mats.facades[style], at, mesh => {
      mesh.position.set(at[0], at[1], at[2]);
      cuts.bindPiece(mesh, null, grp.userData);
    }, 'wall');
    work.rewind(mark);
    if (corners) skipId();
    const put = (geometry, mat, y, width, height, depth, tilt) => {
      for (let tries = 0; tries < 8; tries++) {
        const [x, z] = field.turned(b, (random() - .5) * b.w * .92, (random() - .5) * b.d * .92);
        if (!containsPoint(b, [x, z])) continue;
        skipId();
        helper.position.set(x, field.land(x, z) + y, z);
        helper.rotation.set((random() - .5) * tilt, random() * Math.PI, (random() - .5) * tilt);
        helper.scale.set(width, height, depth);
        groundParts.put(grp.userData, geometry, mat, helper, mat === b.facadeMat ? b.hue : undefined);
        return;
      }
    };
    const { columns, beams } = ruinFrame(b, floor, random, field.turned, field.land);
    const stand = (geometry, mat, x, y, z, width, height, depth, turn, tilt = 0) => {
      skipId();
      helper.position.set(x, y, z);
      helper.rotation.set(tilt && (random() - .5) * tilt, turn, tilt && (random() - .5) * tilt);
      helper.scale.set(width, height, depth);
      groundParts.put(grp.userData, geometry, mat, helper, undefined);
    };
    for (const [x, z, base, tall] of columns) stand(debrisGeo, exposedCoreMat, x, base + tall / 2, z, .56, tall, .56, b.yaw);
    // 보는 기둥 뒤에 둔다. 궤도는 뒤에 놓인 것부터 부순다.
    for (const [p, q] of beams) stand(debrisGeo, exposedCoreMat, (p[0] + q[0]) / 2, (p[2] + q[2]) / 2 + floor - .17, (p[1] + q[1]) / 2, Math.hypot(q[0] - p[0], q[1] - p[1]) + .56, .34, .34, Math.atan2(p[1] - q[1], q[0] - p[0]));
    const chunks = ruinChunks(area, columns.length + beams.length), big = Math.min(6.5, Math.sqrt(area) * .45);
    for (let i = 0, loose = 0; i < chunks; i++) {
      const slab = i % 3 === 0, facade = i % 3 === 1, w = big * (slab ? .55 + random() * .45 : .2 + random() * .3), d = big * (slab ? .45 + random() * .4 : .18 + random() * .3);
      // 벽 조각은 한 층 높이의 판이 눕거나 기댄 것이다.
      if (facade) { const wide = 2.4 * (1 + Math.floor(random() * 3)); put(layGeo, b.facadeMat ?? paint.shardOf(item), .5 + random() * b.ruinH, wide, floor * .9, .34, 2.6); }
      else if (loose++ < looseChunks) put(debrisGeo, rubbleMat, slab ? .5 + random() * b.ruinH : .25 + random() * .5, w, slab ? .3 + random() * .25 : .5 + random() * b.ruinH, d, .42);
    }
    const bars = Math.min(ruinBars, chunks * .5);
    let used = 0;
    // 철근은 먼저 기둥 머리에 둘씩 꽂는다.
    for (const [x, z, base, tall] of columns) for (let k = 0; k < 2 && used < bars; k++, used++) stand(rebarGeo, rebarMat, x + (k - .5) * .3, base + tall + .35, z, 1.1, .6 + random() * .6, 1.1, 0, .6);
    for (; used < bars; used++) put(rebarGeo, rebarMat, .9 + random(), 1.1, 1.5 + random() * 2.2, 1.1, 1);
    return grp;
  }
  /** 전차가 이미 간 자리(`cleared`)를 새로 세운 잔해에서도 비운다. */
  function sweep(b) {
    const { cleared } = b, data = b.rubbleMesh.userData, { scraps, points, cuts } = data;
    if (!cleared) return;
    for (let i = scraps.length - 1; i >= 0; i--) if (cleared.has(clearedKey(points[i * 5], points[i * 5 + 2]))) groundParts.erase(data, i);
    for (const wall of cuts) {
      const at = wall.geometry.attributes.position, { start = 0, count } = wall.geometry.drawRange;
      for (let i = 0; i < count; i += 6) { const k = (start + i) * 3; if (!cleared.has(clearedKey(at.array[k] + b.x, at.array[k + 2] + b.z))) continue; for (let c = 0; c < 6; c++) { at.array[k + c * 3] = at.array[k]; at.array[k + c * 3 + 1] = -1e4; at.array[k + c * 3 + 2] = at.array[k + 2]; } }
    }
  }
  /**
   * 로딩 때 파편의 자리를 잡는다. 활성 잔해 96곳을 기본 한도로 잡고, 넘치면 먼 잔해부터 거둬 가까운 건물에 돌려 쓴다(ruin-lay.js).
   */
  function reserve() {
    const sites = touchDevice ? Math.min(siteLimit, 48) : siteLimit, most = sites * siteMost;
    groundParts = batches.rubblePool(most, inReach, bank);
    for (const material of paint.shards) asPiece(material, pieceGeos[0]);
    for (const material of [rubbleMat, exposedCoreMat, bldDmgMat, winMat]) asPiece(material, debrisGeo);
    asPiece(rebarMat, rebarGeo);
    for (const mat of paint.shards) {
      for (const geometry of pieceGeos) batches.reserve(geometry, mat, touchDevice ? 24 : 48, true, false, 0);
      batches.reserve(layGeo, mat, 0, true, false, most, 256);
    }
    for (const cast of [true, false]) {
      // 콘크리트, 골조, 철근은 활성 잔해가 모두 같은 재질을 쓴다. 첫 묶음 한 번에 모으고 그 이상은 공용 여분을 쓴다.
      batches.reserve(debrisGeo, rubbleMat, 512, cast, false, cast ? most : 512, sites * looseChunks);
      batches.reserve(debrisGeo, exposedCoreMat, 256, cast, false, cast ? most : 256, Math.max(sites * (12 + 7), touchDevice ? sites * 25 : 2432));
      batches.reserve(debrisGeo, bldDmgMat, 256, cast);
      batches.reserve(debrisGeo, winMat, 64, cast);
      batches.reserve(rebarGeo, rebarMat, 512, cast, false, cast ? most : 512, sites * ruinBars);
    }
    // 여분 묶음도 활성 잔해 상한(데스크톱 96곳 57장, 터치 48곳 29장)에 맞춰 최소 필요 장수로 줄였다.
    batches.preparePages(Math.ceil(most / 256));
    return groundParts;
  }
  return { build, clear, sweep, reserve, wallSize, bank, laid };
}
