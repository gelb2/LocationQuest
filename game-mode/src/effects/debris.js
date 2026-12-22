// 지도에서 날아다니는 쇳조각과 교량 파편만 맡는다. 분리된 포탑과 건물 바닥의 잔해는 건드리지 않는다.
import { Mesh, Vector3 } from '../compat/three.js';
import { ReusePool } from '../reuse-pool.js';

function recycle() {
  if (this.bin.pool.release(this)) this.mesh.visible = false;
}

export function flyingDebris(scene, active, { debrisGeo, rebarGeo, rebarMat, rubbleMat }) {
  let bins = [];
  function retire(piece) {
    // 포탑을 포함한 나머지의 순서는 그대로 둔다.
    const i = active.indexOf(piece);
    if (i >= 0) { active.copyWithin(i, i + 1); active.pop(); }
  }
  function stock(geometry, material, cast, count) {
    const bin = { geometry, material, cast };
    bin.pool = new ReusePool(count, () => {
      const mesh = new Mesh(geometry, material);
      mesh.castShadow = cast;
      mesh.visible = false;
      return { mesh, vel: new Vector3(), angVel: new Vector3(), age: 0, life: 0, sizeY: 0, bin, recycle };
    }, retire);
    bins.push(bin);
    for (const piece of bin.pool.items) scene.add(piece.mesh);
  }
  // 독립 시안은 일반 Scene에 직접 그린다. 지도는 아래에서 묶음마다 고정된 원형을 등록한다.
  if (scene.isScene) stock(debrisGeo, rubbleMat, false, 448);

  function prepare(charred, lifetime) {
    const owned = bins = [];
    lifetime.defer(() => {
      if (bins === owned) bins = [];
      for (let i = active.length - 1; i >= 0; i--) if (owned.includes(active[i].bin)) active.splice(i, 1);
      for (const bin of owned) {
        bin.pool.clear();
        for (const piece of bin.pool.items) scene.remove(piece.mesh);
      }
    });
    for (const material of charred) stock(charred.scrap, material, false, 128);
    // 교량 한 칸의 24개 중 5번째마다 철근이고 처음 8개에만 그림자가 있다. 여덟 칸을 준비한다.
    stock(debrisGeo, rubbleMat, true, 7 * 8);
    stock(debrisGeo, rubbleMat, false, 13 * 8);
    stock(rebarGeo, rebarMat, true, 1 * 8);
    stock(rebarGeo, rebarMat, false, 3 * 8);
  }

  function take(geometry, material, cast) {
    for (const bin of bins) {
      if (!scene.isScene && (bin.geometry !== geometry || bin.material !== material || bin.cast !== cast)) continue;
      const piece = bin.pool.dequeue(), mesh = piece.mesh;
      if (scene.isScene) { mesh.geometry = geometry; mesh.material = material; mesh.castShadow = cast; }
      // Mesh의 UUID가 소비하던 난수 네 개를 건너뛰어 같은 시드의 다음 동작을 지킨다.
      for (let i = 0; i < 4; i++) Math.random();
      piece.age = 0;
      mesh.visible = true;
      mesh.rotation.set(0, 0, 0);
      return piece;
    }
    throw new Error('준비하지 않은 지도 파편입니다.');
  }

  function wreck(pos, isHeavy, geometry, material) {
    const count = isHeavy ? 7 : 5;
    for (let i = 0; i < count; i++) {
      const sx = 0.35 + Math.random() * 0.75;
      const sy = 0.16 + Math.random() * 0.36;
      const sz = 0.35 + Math.random() * 0.85;
      const piece = take(geometry, material, false), m = piece.mesh;
      m.scale.set(sx, sy, sz);
      m.position.set(pos.x + (Math.random() - 0.5) * 2.2, pos.y + 0.6 + Math.random() * 0.9, pos.z + (Math.random() - 0.5) * 2.2);
      m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      const ang = Math.random() * Math.PI * 2;
      const spd = 4.5 + Math.random() * (isHeavy ? 11.5 : 8.5);
      piece.vel.set(Math.cos(ang) * spd, 4.5 + Math.random() * 7.5, Math.sin(ang) * spd);
      piece.angVel.set((Math.random() - 0.5) * 11, (Math.random() - 0.5) * 11, (Math.random() - 0.5) * 11);
      piece.sizeY = sy * 0.5;
      piece.life = 4.5 + Math.random() * 2.5;
      active.push(piece);
    }
  }

  function building(x, yBase, z, w, h, d, count, outDir, customMat) {
    for (let i = 0; i < count; i++) {
      const isRebar = i % 5 === 4;
      const s = 0.45 + Math.random() * 1.15;
      const piece = take(isRebar ? rebarGeo : debrisGeo, isRebar ? rebarMat : (customMat || rubbleMat), i < 8), m = piece.mesh;
      if (isRebar) {
        m.scale.set(1.2, 2.2 + Math.random() * 2.4, 1.2);
      } else {
        m.scale.set(s * (0.7 + Math.random() * 0.9), s * (0.35 + Math.random() * 0.55), s * (0.7 + Math.random() * 0.9));
      }
      m.position.set(
        x + (Math.random() - 0.5) * w * 0.85,
        yBase + Math.random() * Math.min(h, 14),
        z + (Math.random() - 0.5) * d * 0.85
      );
      const dirX = outDir ? outDir.x : (Math.random() - 0.5);
      const dirZ = outDir ? outDir.z : (Math.random() - 0.5);
      piece.vel.set(dirX * (4 + Math.random() * 10) + (Math.random() - 0.5) * 6, 3.8 + Math.random() * 10.5, dirZ * (4 + Math.random() * 10) + (Math.random() - 0.5) * 6);
      piece.angVel.set((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7);
      piece.life = 4.5 + Math.random() * 2.5;
      piece.sizeY = isRebar ? 0.35 : m.scale.y * 0.5;
      active.push(piece);
    }
  }
  return { prepare, wreck, building, take, counts: () => bins.map(bin => bin.pool.counts()) };
}
