// 정본: [표적과 건카메라](../../../../design/BATTLE-CANON.md#표적과-건카메라)
// 로딩 때 조준 화면의 셰이더와 버퍼를 모두 올린다. 탄과 폭탄은 실제 모형과 지오메트리·재질을 나눠 쓴다.
import * as T from 'three';
import { bombParts } from '../../../../game-mode/src/enemies/jet-art.js';
import { ADDED_SHAPES } from '../../../../game-mode/src/weapons/added-shots.js';
import { projectileShape } from '../../../../game-mode/src/weapons/guns.js';
import { borrowBounds, lookAtMesh } from '../../shared/warm-view.js';

export async function warmGunCamera({ renderer, state: { save, restore }, set: { scene, camera, ground }, subjects, picture, crt, flame, sprite }, prepare) {
  const borrow = new T.Group();
  let compiling;
  const objects = [flame, sprite, ...bombParts];
  for (const kind of ['main', 'enemyShell', 'grenade', 'podMissile', 'missile', 'enemyRocket', 'enemyTracer', 'tracer', ...Object.keys(ADDED_SHAPES)]) objects.push(projectileShape(kind));
  scene.add(borrow);
  save();
  try {
    borrow.children.push(...objects);
    renderer.setRenderTarget(picture);
    renderer.initRenderTarget(picture);
    compiling = renderer.compileAsync(scene, camera);
  } finally { borrow.children.length = 0; restore(); }
  await compiling;
  const meshes = [];
  for (const object of objects) subjects.place(object, undefined, meshes);
  for (const mesh of meshes) await prepare(() => {
    const { geometry } = mesh, { start, count } = geometry.drawRange, instances = mesh.count;
    const sort = renderer.sortObjects, giveBack = borrowBounds(mesh);
    save();
    try {
      renderer.sortObjects = false;
      geometry.setDrawRange(start, Math.min(3, count));
      if (mesh.isInstancedMesh) mesh.count = Math.min(1, instances);
      mesh.visible = true;
      borrow.children.push(mesh);
      lookAtMesh(camera, mesh);
      renderer.setRenderTarget(picture);
      renderer.render(scene, camera);
    } finally {
      renderer.sortObjects = sort;
      giveBack();
      mesh.visible = false;
      borrow.children.length = 0;
      geometry.setDrawRange(start, count);
      if (mesh.isInstancedMesh) mesh.count = instances;
      restore();
    }
  });
  subjects.hide();
  scene.add(subjects.group);
  // 남은 그림은 땅과 화면 변환을 준비한다.
  ground.updateMatrixWorld();
  lookAtMesh(camera, ground);
  save();
  try {
    // compile만 호출하면 첫 등장 때 화면 변환과 글자 텍스처를 처음 그린다.
    crt.warm(renderer);
    renderer.setRenderTarget(picture);
    renderer.render(scene, camera);
    crt.bake(renderer, 0, false, false, 1);
    renderer.setRenderTarget(null);
    renderer.autoClear = false;
    renderer.setViewport(0, 0, 1, 1);
    renderer.setScissor(0, 0, 1, 1);
    renderer.setScissorTest(true);
    crt.draw(renderer, 'OFFLINE');
  } finally { restore(); }
}
