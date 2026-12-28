// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
import * as THREE from 'three';
import { awayFrom } from './cell-sight.js';
import { gone, markCovered, markScale, markStage, picture, under } from './mark-stage.js';
import { bright, core, dark, edge, routeShape, strips } from './route-shape.js';
import { ofMainEye } from './stage-pick.js';

/** 건물 뒤에 비치는 띠의 짙기. */
const faint = .34;
const place = new THREE.Box3();

/** 임포스터의 재질. 띠 하나가 테두리와 가운데의 색을 함께 칠한다. `through` 는 건물 뒤에 비치는 띠이고, 테두리 위에 가운데를 겹쳐 칠한 두 겹의 색을 한 번에 낸다.
 * 가까운 모습에서는 비치는 띠의 테두리가 앞의 가운데보다 6cm 낮아 보이는 가운데에도 한 겹 덧칠된다. 앞의 띠는 그 색을 스스로 칠한다. */
function cardPaint(through, options) {
  const paint = new THREE.MeshBasicMaterial({ name: 'Impostor mark route', side: THREE.DoubleSide, fog: false, toneMapped: false, ...options });
  const both = through ? 1 - (1 - faint) ** 2 : 1, rim = through ? faint : 1;
  const inside = dark.clone().lerp(bright, through ? faint / both : 1 - faint);
  const values = { routeRim: { value: new THREE.Vector4(dark.r, dark.g, dark.b, rim) }, routeCore: { value: new THREE.Vector4(inside.r, inside.g, inside.b, both) } };
  paint.customProgramCacheKey = () => 'impostor-mark-route';
  paint.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, values);
    shader.vertexShader = 'attribute float across; varying float vAcross;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vAcross = across;');
    shader.fragmentShader = 'uniform vec4 routeRim, routeCore; varying float vAcross;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      float routeSoft = fwidth(vAcross) * .5;
      diffuseColor = mix(routeCore, routeRim, smoothstep(${(core / edge).toFixed(4)} - routeSoft, ${(core / edge).toFixed(4)} + routeSoft, abs(vAcross)));`);
  };
  return paint;
}

/** The walk to a place, laid on the streets. Where a building hides it, a faint copy shows through.
 * `surface.levels(x, z)` lists the surfaces at a point, so the line passes under a bridge on the street below. `pictureTall()` is the height of the picture in pixels. */
export function makeRouteLine(scene, surface, pictureTall) {
  const group = new THREE.Group(), seen = { depthFunc: THREE.LessEqualDepth }, through = { transparent: true, depthFunc: THREE.GreaterDepth, depthWrite: false };
  let shape = { cells: [], count: 0 }, shown, scale = 1, on = true;
  /** 한 그림에 드는 칸만 골라 번호를 적는다. 고른 것이 앞 그림과 같으면 다시 적지 않는다. */
  function chosen(mesh, frustum) {
    const { card, behind } = mesh.userData, { geometry } = mesh, main = !behind && ofMainEye(frustum), { index } = geometry;
    let fresh = false;
    shape.cells.forEach(({ box, stage = 0, hidden }, i) => {
      place.min.fromArray(box); place.max.fromArray(box, 3);
      const next = stage === gone || card !== (stage === picture) || hidden && main || !frustum.intersectsBox(place) ? 0 : stage + 1;
      if (mesh.picked[i] !== next) { mesh.picked[i] = next; fresh = true; }
    });
    if (fresh) {
      let at = 0;
      // 테두리를 모두 적은 뒤에 가운데를 적는다. 비치는 띠는 겹치는 차례대로 색이 섞인다.
      for (let strip = 0; strip < (card ? 1 : 2); strip++) shape.cells.forEach(({ rows }, i) => { if (mesh.picked[i]) at = strips(rows[mesh.picked[i] - 1], strip, index.array, at); });
      geometry.setDrawRange(0, at);
      index.clearUpdateRanges(); index.addUpdateRange(0, at); index.needsUpdate = true;
    }
    return geometry.drawRange.count > 0;
  }
  function layer(card, behind) {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), card ? cardPaint(behind, behind ? through : seen)
      : new THREE.MeshBasicMaterial({ name: 'Route line', vertexColors: true, side: THREE.DoubleSide, fog: false, toneMapped: false, ...behind ? { ...through, opacity: faint } : seen }));
    mesh.name = card ? 'Impostor mark route' : 'Route line';
    Object.assign(mesh.userData, { card, behind });
    mesh.picked = new Uint8Array(0);
    if (behind) mesh.renderOrder = 4;
    mesh.intersectsFrustum = frustum => chosen(mesh, frustum);
    group.add(mesh);
    return mesh;
  }
  const layers = [layer(false, false), layer(false, true), layer(true, false), layer(true, true)];
  group.visible = false;
  scene.add(group);
  const see = () => { group.visible = on && shown?.length > 1; };
  function lay() {
    shape = routeShape(shown, surface.levels, scale);
    const { places, colors, across, cells, count } = shape;
    const position = new THREE.BufferAttribute(places, 3), color = new THREE.BufferAttribute(colors, 3), side = new THREE.BufferAttribute(across, 1);
    for (const cell of cells) { cell.stage = undefined; cell.hidden = false; }
    for (const mesh of layers) {
      const { geometry, userData: { card } } = mesh;
      geometry.dispose();
      geometry.setAttribute('position', position);
      geometry.setAttribute(card ? 'across' : 'color', card ? side : color);
      geometry.setIndex(new THREE.BufferAttribute(new Uint32Array((count - 1) * (card ? 6 : 12)), 1).setUsage(THREE.DynamicDrawUsage));
      geometry.setDrawRange(0, 0);
      geometry.computeBoundingSphere();
      mesh.picked = new Uint8Array(cells.length);
    }
  }
  const line = {
    /** The whole-map view needs a wider line to stay readable. 칸마다 이 눈에서 본 단계와 건물에 가렸는지도 정한다. */
    follow(camera) {
      const { mapHeight: height = 0 } = camera.userData;
      const wanted = camera.isPerspectiveCamera ? height > 400 ? 4.2 : height > 110 ? 2.4 : 1 : camera.zoom < 2 ? 4.2 : 2.4;
      if (wanted !== scale) { scale = wanted; line.show(shown); }
      if (!(shown?.length > 1)) return;
      const pixels = markScale(camera, pictureTall);
      for (const cell of shape.cells) {
        const { box } = cell, { x, z } = under(camera, box[1]);
        const beside = Math.hypot(Math.max(box[0] - x, 0, x - box[3]), Math.max(box[2] - z, 0, z - box[5]));
        cell.stage = markStage(cell.stage, camera, pixels, edge * 2 * scale, Math.sqrt(awayFrom(camera.position, box)), beside);
        cell.hidden = markCovered(camera, box[0], box[1], box[2], box[3], box[4], box[5]);
      }
    },
    /** 전투와 첫 화면의 비행에서는 끈다. 그동안 바뀐 길은 다시 켤 때 보인다. */
    draw(next) { on = next; see(); },
    show(points) {
      shown = points;
      see();
      if (points?.length > 1) lay();
    },
    dispose() {
      for (const { geometry, material } of layers) { geometry.dispose(); material.dispose(); }
      group.removeFromParent();
    },
  };
  return line;
}
