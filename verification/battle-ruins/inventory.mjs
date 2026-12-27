// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
// 같은 건물의 여러 조각과 여러 건물이 공유한 Mesh, BufferGeometry, Material은 각각 한 번만 센다.
export function inventory(n) {
  const { scene } = window.__battle;
  const wall = new Set(), ground = new Set(), shadow = new Set(), active = new Set();
  const bank = scene.getObjectByName('Ruin walls');
  let pieces = 0, slots = 0, houses = 0;
  const add = mesh => {
    if (!mesh) return;
    ground.add(mesh);
    if (mesh.shade) shadow.add(mesh.shade);
  };
  for (const b of window.__fell.slice(0, n)) {
    const { cuts, scraps } = b.rubbleMesh.userData;
    if (cuts.length) houses++;
    for (const cut of cuts) {
      slots++;
      if (cut.isMesh) wall.add(cut);
      else {
        if (!bank || !bank.material.includes(cut.material)) throw Error('남은 벽 재질 누락');
        wall.add(bank);
        active.add(cut.material);
        shadow.add(scene.getObjectByName('Ruin wall shadows'));
      }
    }
    for (const slot of scraps) if (slot?.set) {
      pieces++;
      add(slot.set.mesh);
      for (const mesh of slot.set.lent || []) add(mesh);
    }
  }
  function count(meshes) {
    const geometry = new Set(), materials = new Set();
    for (const mesh of meshes) {
      geometry.add(mesh.geometry);
      for (const material of mesh === bank ? active : [mesh.material].flat()) materials.add(material);
    }
    return { meshes: meshes.size, geometry: geometry.size, materials: materials.size };
  }
  return { houses, slots, pieces, wall: count(wall), ground: count(ground),
    all: count(new Set([...wall, ...ground])), shadow: count(shadow) };
}

// 재는 구간과 분리한다. 그리기 직전의 콜백에서 실제 화면에 낸 벽과 파편만 센다.
export async function submitted() {
  const { scene, camera } = window.__battle;
  const list = new Map(), original = new Map(), materials = new Set(), used = new Set(), shapes = new Set();
  for (const b of window.__fell) {
    const data = b.rubbleMesh?.userData;
    if (!data) continue;
    for (const wall of data.cuts) if (wall.isMesh) list.set(wall, 'wall');
    for (const slot of data.scraps) if (slot?.set) {
      list.set(slot.set.mesh, 'ground');
      for (const page of slot.set.lent || []) if (page) list.set(page, 'ground');
    }
  }
  const walls = scene.getObjectByName('Ruin walls');
  if (walls) list.set(walls, 'wall');
  const seen = { wall: 0, ground: 0, instances: 0, wallTriangles: 0 };
  await new Promise(resolve => requestAnimationFrame(resolve));
  for (const [mesh, kind] of list) {
    const old = mesh.onBeforeRender;
    original.set(mesh, old);
    mesh.onBeforeRender = function (renderer, world, eye, geometry, material, group) {
      if (eye === camera && !world.overrideMaterial) {
        seen[kind]++;
        used.add(material);
        shapes.add(geometry);
        if (kind === 'ground') seen.instances += mesh.count;
        else {
          materials.add(material);
          seen.wallTriangles += (group?.count ?? geometry.drawRange.count) / 3;
        }
      }
      return old.apply(this, arguments);
    };
  }
  await new Promise(resolve => requestAnimationFrame(resolve));
  for (const [mesh, old] of original) mesh.onBeforeRender = old;
  const e = camera.matrixWorld.elements;
  return { ...seen, geometry: shapes.size, materials: used.size, wallMaterials: materials.size, yaw: Math.round(Math.atan2(e[8], e[10]) * 180 / Math.PI) };
}
