// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해) · [가려진 면을 칠하지 않는다](../../../../design/RENDERING-STRATEGY-CANON.md#가려진-면을-칠하지-않는다)
// 건물이 가리는 것을 칠하지 않게 하는 두 가지. `solidFirst` 는 건물의 넓은 면을 깊이에만 먼저 적고 나서 원래 차례로 그린다. `solidNear` 는 건물을 맨 먼저, 가까운 칸부터 그린다.
import { BufferAttribute, BufferGeometry, Material, Mesh, MeshBasicMaterial, Sphere, Vector3 } from 'three';
import { camera } from '../../battle/scene.js';
import { mirrorOf, readMirror } from '../../world-real/material-mirror.js';
import { openPicking } from './picking.js';
import { everyDiscard } from './twins.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:solid-order');
const building = new Set(['walls', 'roofs', 'named']), cutting = /\|(?:battle-cover|instance-dither|lod-in|lod-out)/;

export function openSolidOrder({ renderer, acts, count, root, sorting }) {
  const send = renderer.renderBufferDirect, gl = renderer.getContext?.(), multi = gl?.getExtension?.('WEBGL_multi_draw'), blocks = [], solids = new WeakMap(), made = new Map(), warmed = new WeakSet(), eye = new Vector3(), place = new Vector3(), picking = openPicking(), { out } = picking;
  const marker = new Mesh(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(9), 3)), new MeshBasicMaterial({ colorWrite: false, depthWrite: false, name: 'lq-cheat first' }));
  let seen = [], last = [], first = false, near = false, waiting = false, mode, spans, scale = 1, corners = 0;
  // 그리는 것이 없는 표시다. 매 장 카메라의 자리에 세워 카메라가 늘 보는 앞에 둔다.
  marker.geometry.setDrawRange(0, 0); marker.geometry.boundingSphere = new Sphere(undefined, 10);
  Object.assign(marker, { name: 'lq-cheat first', renderOrder: -1000 });
  // 재질마다 한 번만 가른다. 건물의 재질은 건물만 쓴다. 정렬이 견줄 때마다 읽어 번호로 찾는 배열에 둔다.
  // 무너지는 건물의 조각은 같은 재질을 쓰지만 구간이 없어 원래 차례에 남는다.
  const blockOf = (material, object) => object.geometry.userData.spans ? blocks[material.id] ??= building.has(sorting?.ofMap(object)) ? 0 : 1 : 1;
  /** 재질의 화소가 모두 불투명하게 남는지. 버리는 명령이 있으면 먼저 적은 깊이가 그림과 달라진다. */
  function solid(material) {
    if (!solids.has(material)) solids.set(material, Boolean(material.isMeshStandardMaterial && !material.isMeshPhysicalMaterial && !material.transparent && !material.alphaHash && !(material.alphaTest > 0) && material.depthWrite && material.depthTest && !cutting.test(material.customProgramCacheKey())));
    return solids.get(material);
  }
  /** 꼭짓점 셰이더는 그대로이고 화소는 아무 색도 셈하지 않는 재질. 그리는 끝에서 물러나는 꼭짓점까지 같다. */
  function depthOf(own) {
    let known = made.get(own);
    if (!known) {
      const { id, uuid } = new Material(), twin = mirrorOf(own, { id, uuid,
        onBeforeCompile(shader, from) {
          own.onBeforeCompile(shader, from);
          // 이름으로 가르지 못한 버리는 명령이 있으면 깊이도 적지 않고, 다음 장부터 뺀다.
          const cuts = shader.fragmentShader.search(everyDiscard) >= 0;
          if (cuts) solids.set(own, false);
          shader.fragmentShader = `void main() { ${cuts ? 'discard;' : 'gl_FragColor = vec4(1.);'} }`;
        },
        customProgramCacheKey: () => own.customProgramCacheKey() + '|lq-cheat first' });
      known = { twin, gone() { made.delete(own); twin.dispose(); own.removeEventListener('dispose', known.gone); } };
      own.addEventListener('dispose', known.gone);
      made.set(own, known);
    }
    const { twin } = known;
    readMirror(twin, own);
    // 벽을 고치는 다른 스위치가 이 재질을 벽으로 보지 않게 비워 둔다. 셰이더가 달라 자리의 끝자리가 달라도 앞을 막지 않게 한 칸 뒤로 물린다.
    Object.assign(twin, { userData: {}, colorWrite: false, polygonOffset: true, polygonOffsetFactor: own.polygonOffsetFactor * own.polygonOffset + 1, polygonOffsetUnits: own.polygonOffsetUnits * own.polygonOffset + 1 });
    return twin;
  }
  /** 장면에서 떨어진 메시의 도형은 이미 버렸을 수 있다. */
  function shown(mesh) { let at = mesh; for (; at.visible && at.parent; at = at.parent); return at.visible && at === root(); }
  // 앞 장에 그린 건물을 적는다. 이번 장에 새로 나온 것은 원래 차례에만 그려지므로 그림은 같다.
  marker.onBeforeRender = (_, from, at) => {
    if (at !== camera || from !== root() || from.overrideMaterial) return;
    [last, seen] = [seen, last]; seen.length = 0;
    for (const mesh of last) {
      const { geometry, material } = mesh;
      if (!geometry.userData.spans || !solid(material) || !mesh.layers.test(at.layers) || !shown(mesh) || !first && warmed.has(material)) continue;
      const twin = depthOf(material);
      twin.depthWrite = first;
      warmed.add(material);
      mesh.modelViewMatrix.multiplyMatrices(at.matrixWorldInverse, mesh.matrixWorld);
      mesh.onBeforeRender(renderer, from, at, geometry, twin, null);
      mode = 'widest'; aim(mesh, at);
      try { send.call(renderer, at, from, geometry, twin, mesh, null); } finally { mode = undefined; mesh.onAfterRender(renderer, from, at, geometry, twin, null); }
      if (first) count('solidFirst');
    }
  };
  function aim(mesh, at) {
    ({ spans } = mesh.geometry.userData);
    eye.setFromMatrixPosition(at.matrixWorld).sub(place.setFromMatrixPosition(mesh.matrixWorld));
    scale = (renderer.getRenderTarget()?.height ?? gl.drawingBufferHeight) / 2 * at.projectionMatrix.elements[5];
  }
  const mine = (at, from, geometry, material, object, group) => {
    const ours = (first || waiting || near) && at === camera && from && from === root() && !blockOf(material, object);
    if (!ours) { send.call(renderer, at, from, geometry, material, object, group); return; }
    if (first || waiting && !warmed.has(material)) seen.push(object);
    if (near) { mode = 'nearest'; aim(object, at); }
    try { send.call(renderer, at, from, geometry, material, object, group); } finally { mode = undefined; }
    if (near) count('solidNear');
  };
  // 게임은 한 메시의 구간들을 명령 하나로 보낸다(world-real/part-spans.js). 그 명령에 담긴 구간을 고르거나 다시 늘어놓는다. 자리는 바이트로 온다.
  const plain = multi?.multiDrawElementsWEBGL;
  function draw(kind, sizes, a, type, places, b, drawn, ...rest) {
    if (!mode || a || b) return plain.call(multi, kind, sizes, a, type, places, b, drawn, ...rest);
    const unit = spans.indexBytes ?? 4, n = picking[mode](spans, places, sizes, drawn, unit, eye, scale);
    if (mode === 'widest') corners += out.corners;
    if (unit !== 1) for (let i = 0; i < n; i++) out.starts[i] *= unit;
    if (n) plain.call(multi, kind, out.counts, 0, type, out.starts, 0, n, ...rest);
  }
  /** three.js 의 불투명한 면 차례에서 건물만 앞으로 떼어 가까운 것부터 놓는다. */
  function order(a, b) {
    const one = blockOf(a.material, a.object), two = blockOf(b.material, b.object);
    return a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || one - two || (one ? 0 : a.z - b.z) || a.material.id - b.material.id || a.materialVariant - b.materialVariant || a.z - b.z || a.id - b.id;
  }
  if (send && multi) { renderer.renderBufferDirect = mine; multi.multiDrawElementsWEBGL = draw; }
  return {
    has: name => name === 'solidFirst' || name === 'solidNear' ? Boolean(multi) : undefined,
    ready(wanted) { waiting ||= Boolean(multi) && wanted.has('solidFirst'); },
    changed() {
      const was = near;
      first = Boolean(multi) && acts.has('solidFirst'); near = Boolean(multi) && acts.has('solidNear');
      if (near !== was) renderer.setOpaqueSort(near ? order : null);
      if (!first && !waiting) seen.length = last.length = 0;
    },
    /** 그릴 목록에 표시 하나를 넣는다. 맨 앞에 서서 제 차례에 깊이를 적는다. */
    frame(list) {
      if (!first && !waiting) return;
      camera.getWorldPosition(marker.position); marker.updateMatrixWorld();
      list.push(marker);
    },
    /** 앞서 부른 뒤로 깊이에 먼저 적은 트리스. */
    told() { const n = corners / 3; corners = 0; return n; },
    close() {
      if (near) renderer.setOpaqueSort(null);
      if (renderer.renderBufferDirect === mine) renderer.renderBufferDirect = send;
      if (multi && multi.multiDrawElementsWEBGL === draw) delete multi.multiDrawElementsWEBGL;
      first = near = waiting = false; seen.length = last.length = 0;
      for (const { gone } of [...made.values()]) gone();
      marker.parent = null; marker.geometry.dispose(); marker.material.dispose();
    },
  };
}
