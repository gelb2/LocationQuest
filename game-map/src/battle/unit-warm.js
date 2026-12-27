// 정본: [웨이브](../../../design/BATTLE-CANON.md#웨이브)
import * as T from 'three';
import { lookAtAll } from '../shared/warm-view.js';

const skipShadows = () => {};

/** 본 화면에 없는 플레이어 그림자는 실제 그림자 패스의 깊이 재질로 따로 제출한다. */
export async function warmTankShadows(roots, pass, prepare) {
  const casters = new Set();
  for (const root of roots) root.traverse(object => {
    if (object.isMesh && object.userData.shadowOnly) casters.add(object);
  });
  const entries = Array.from(casters, object => ({
    object, geometry: object.geometry, material: pass.material(object), start: object.geometry.drawRange.start,
  }));
  const compiled = new Set();
  for (let i = 0; i < entries.length; i += 12) {
    const batch = entries.slice(i, i + 12);
    const first = batch.filter(({ material }) => {
      if (compiled.has(material)) return false;
      compiled.add(material);
      return true;
    });
    if (first.length) await prepare(() => pass.draw(first, true));
    await prepare(() => pass.draw(batch));
  }
}

/** 본 장면과 같은 빛과 렌더 타깃으로 첫 트리스만 제출한다. */
export function unitWarm(renderer, source, picture, sourceCamera) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(44, 1, .1, 100);
  const target = picture.clone();
  target.setSize(8, 8);
  scene.matrixWorldAutoUpdate = false;
  camera.position.set(0, 4, 28);
  camera.lookAt(0, 0, 0);
  camera.layers.mask = sourceCamera.layers.mask;
  // 완료를 알려 주지 않는 GPU(갤럭시의 Xclipse)에서 compileAsync는 준비된 재질도 10ms씩 기다린다. 이어지는 draw가 어차피 끝을 기다린다.
  const tells = renderer.extensions?.has('KHR_parallel_shader_compile') !== false;
  const lights = [];
  source.traverseVisible(object => { if (object.isLight) lights.push(object); });

  function submit(entries, compile = false) {
    const previous = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
    const shadow = renderer.shadowMap.render, info = renderer.info, calls = info.render.calls;
    const triangles = info.render.triangles, points = info.render.points, lines = info.render.lines;
    scene.fog = source.fog;
    scene.environment = source.environment;
    scene.environmentIntensity = source.environmentIntensity;
    scene.environmentRotation.copy(source.environmentRotation);
    const compiling = [];
    scene.children.push(...lights);
    try {
      const ranges = new Map(), objects = new Set(), undo = [];
      function flush() {
        if (!undo.length) return;
        try {
          if (compile && tells) compiling.push(renderer.compileAsync(scene, camera));
          else if (compile) renderer.compile(scene, camera);
          else { lookAtAll(camera, objects); renderer.render(scene, camera); }
        }
        finally {
          scene.children.length = lights.length;
          for (const reset of undo) reset();
          undo.length = 0; ranges.clear(); objects.clear();
        }
      }
      renderer.shadowMap.render = skipShadows;
      renderer.setRenderTarget(target);
      for (const { object, geometry, material, start } of entries) {
        if (objects.has(object) || ranges.has(geometry) && ranges.get(geometry) !== start) flush();
        const { geometry: shape, material: paint, visible, count, children, boundingSphere } = object;
        const { start: first, count: length } = geometry.drawRange;
        if (!ranges.has(geometry)) {
          ranges.set(geometry, start);
          geometry.setDrawRange(start, 3);
          undo.push(() => geometry.setDrawRange(first, length));
        }
        objects.add(object);
        object.geometry = geometry; object.material = material;
        object.visible = true; object.children = [];
        if (object.isInstancedMesh) object.count = 1;
        scene.children.push(object);
        undo.push(() => {
          object.geometry = shape; object.material = paint;
          object.visible = visible; object.children = children;
          if (object.isInstancedMesh) object.count = count;
          // 하나만 그리며 잰 공이 남으면 플레이에서 나머지가 잘린다. 도형의 공은 첫 그림에서 다시 재지 않게 남긴다.
          if (boundingSphere === null) object.boundingSphere = null;
        });
      }
      flush();
      if (compile) return Promise.all(compiling);
    } finally {
      scene.children.length = 0;
      renderer.shadowMap.render = shadow;
      renderer.setRenderTarget(previous, face, mip);
      info.render.calls = calls; info.render.triangles = triangles; info.render.points = points; info.render.lines = lines;
    }
  }

  return { draw: submit, dispose: () => target.dispose() };
}
