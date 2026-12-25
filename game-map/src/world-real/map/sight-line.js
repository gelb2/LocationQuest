// 정본: [지도 조작](../../../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
import { Box3, DoubleSide, Matrix4, Raycaster, Vector3 } from 'three';
import { skywardLayer } from '../detail-range/names.js';

/** The first solid thing on the line from the eye toward the target: its distance and name, or null when the line is open. */
export function sightLine(scene, { ground, space }) {
  const sight = new Raycaster(); sight.layers.enable(skywardLayer);
  const from = new Vector3(), to = new Vector3();
  const pieceBox = new Box3(), pieceMatrix = new Matrix4(), pieceHit = new Vector3();
  function pieces(object, far, hits) {
    for (let i = 0; i < object.instanceCount; i++) {
      let piece;
      try { piece = object.getGeometryIdAt(i); } catch { continue; }
      if (piece < 0 || !object.getBoundingBoxAt(piece, pieceBox)) continue;
      object.getMatrixAt(i, pieceMatrix);
      pieceBox.applyMatrix4(pieceMatrix.premultiply(object.matrixWorld));
      const point = sight.ray.intersectBox(pieceBox, pieceHit);
      if (point) { const distance = point.distanceTo(from); if (distance <= far) hits.push({ distance, object }); }
    }
  }
  return (eye, target) => {
    from.set(...eye); to.set(...target).sub(from);
    const far = to.length();
    sight.set(from, to.normalize()); sight.far = far;
    // Some batched and instanced parts of the map cannot be ray-tested; they are skipped rather than stopping the test.
    const hits = [];
    scene.traverseVisible(object => {
      if (!object.isMesh || object.material?.transparent || !object.geometry?.attributes?.position) return;
      // A shell seen from inside (a landmark's eave, a canopy) faces away from the eye; both faces count.
      const materials = [object.material].flat(), sides = materials.map(material => material?.side);
      for (const material of materials) if (material) material.side = DoubleSide;
      let tested = false;
      try { sight.intersectObject(object, false, hits); tested = true; } catch { /* tested by boxes below */ }
      // Batched parts that cannot be ray-tested are tested on each piece's box.
      if (!tested && object.isBatchedMesh) pieces(object, far, hits);
      materials.forEach((material, i) => { if (material) material.side = sides[i]; });
    });
    const hit = hits.sort((a, b) => a.distance - b.distance)[0];
    // Roofs, tree crowns and recorded walls (the city wall among them) are also tested on the map's own height plans, which every tile fills.
    let plan = Infinity;
    for (let part = .02; part < 1; part += .02) {
      const x = eye[0] + (target[0] - eye[0]) * part, y = eye[1] + (target[1] - eye[1]) * part, z = eye[2] + (target[2] - eye[2]) * part;
      if (y < space.topAt(x, z) || y < (space.leafAt?.(x, z) ?? -Infinity) || y < ground(x, z) - .3) { plan = far * part; break; }
    }
    for (const path of space.walls ?? []) for (let i = 1; i < path.length; i++) {
      const [ax, az] = path[i - 1], [bx, bz] = path[i], dx = target[0] - eye[0], dz = target[2] - eye[2], ex = bx - ax, ez = bz - az, d = dx * ez - dz * ex;
      if (Math.abs(d) < 1e-9) continue;
      const t = ((ax - eye[0]) * ez - (az - eye[2]) * ex) / d, u = ((ax - eye[0]) * dz - (az - eye[2]) * dx) / d;
      if (t > 0 && t < 1 && u >= 0 && u <= 1 && eye[1] + (target[1] - eye[1]) * t < ground(eye[0] + dx * t, eye[2] + dz * t) + 3.2) plan = Math.min(plan, far * t);
    }
    const near = Math.min(hit?.distance ?? Infinity, plan);
    return near < Infinity ? { away: near, of: far, name: near === hit?.distance ? hit.object.name || hit.object.parent?.name || '' : 'plan' } : null;
  };
}
