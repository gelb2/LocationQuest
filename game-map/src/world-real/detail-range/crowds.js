// 정본: [거리별로 그리는 것](../../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 같은 모형을 여럿 세운 묶음들: 처음 자리와 색, 가까운 모형과 먼 모형이 바뀌는 거리, 전투가 빼 간 것.
import * as THREE from 'three';
import { instanceDither, stepLod } from '../lod.js';
import { detailReach as reach } from './names.js';

const steadyCrowds = new Set(['Street boxes', 'Street posts', 'Street lamps', 'Car paint']);

/** `fights` 는 전투를 켠 지도인가. */
export function standingCrowds(fights) {
  const crowds = [], pairs = new Map();
  function join(mesh) {
    const matrices = mesh.instanceMatrix.array.slice(), crowd = { mesh, matrices, colors: mesh.instanceColor?.array.slice(), total: mesh.count };
    const [from, to] = mesh.userData.range ?? [0, reach];
    if (fights) {
      if (steadyCrowds.has(mesh.name) && crowd.total) {
        mesh.computeBoundingSphere();
        mesh.boundingSphere.radius = 1.25 * mesh.boundingSphere.radius + 12;
        crowd.steady = true;
      }
      const paired = mesh.name === 'Car paint' || mesh.name === 'Utility poles';
      // 두 벌로 세운 명소(1km 넘게 보이는 것)는 탐색과 같이 가까운 모형과 먼 모형이 `from` 에서 바뀐다.
      const lasting = !paired && to > 1000;
      crowd.near = paired ? to < 200 : !(lasting && from > 0);
      crowd.limit = (lasting ? to : reach) * 1.075;
      crowd.drawn = 0;
      const edge = paired ? crowd.near ? to : from : !crowd.near ? from : lasting ? to : Math.min(to, reach);
      crowd.coverage = new THREE.InstancedBufferAttribute(new Float32Array(mesh.count), 1);
      mesh.geometry.setAttribute('lodDither', crowd.coverage);
      instanceDither(mesh.material);
      crowd.lods = Array.from({ length: mesh.count }, (_, i) => {
        const x = matrices[i * 16 + 12], z = matrices[i * 16 + 14];
        const key = paired ? mesh.name + ':' + x + ':' + z : mesh.id + ':' + i;
        let lod = pairs.get(key);
        if (!lod) pairs.set(key, lod = { x, z, edge, users: [] });
        lod.users.push(crowd);
        return lod;
      });
    }
    crowds.push(crowd);
    mesh.frustumCulled = false;
    // 모형을 만들기 전에 그리면 빈 도형에 맞춘, 다시 쓰지 않을 셰이더를 엮는다.
    if (mesh.userData.make) mesh.visible = false;
  }
  return {
    list: crowds, join,
    /** 거리 단계의 시계를 처음부터 다시 센다. */
    restart() { for (const lod of pairs.values()) lod.time = undefined; },
    /** 전투: 바뀌는 중인 것이 있으면 참. 옅기가 달라진 것이 든 묶음은 `stale` 로 표시해 그 묶음만 다시 채우게 한다. */
    fade(eye, time) {
      let fading = false;
      for (const lod of pairs.values()) {
        const before = lod.fade, fade = stepLod(lod, Math.hypot(eye.x - lod.x, eye.z - lod.z), lod.edge, time);
        if (fade !== before) for (const crowd of lod.users) crowd.stale = true;
        fading ||= fade !== Number(lod.near);
      }
      return fading;
    },
    /** 한 점 둘레에 선 것을 빼고 그 목록을 준다. 하나라도 뺐으면 `changed` 를 부른다. */
    take(test, [nx, nz, far], buffer, changed) {
      const taken = buffer ? undefined : [];
      let any = false;
      for (const { mesh, matrices, colors, total } of crowds) for (let i = 0; i < total; i++) {
        if (Math.abs(matrices[i * 16 + 12] - nx) > far || Math.abs(matrices[i * 16 + 14] - nz) > far || matrices[i * 16 + 15] === 0 || !test(matrices[i * 16 + 12], matrices[i * 16 + 14], mesh, matrices, i * 16)) continue;
        any = true;
        if (buffer) {
          for (let j = 0; j < 16; j++) buffer.matrix[j] = matrices[i * 16 + j];
          if (colors) for (let j = 0; j < 3; j++) buffer.color[j] = colors[i * 3 + j];
        } else taken.push({ mesh, matrix: matrices.slice(i * 16, i * 16 + 16), color: colors?.slice(i * 3, i * 3 + 3) });
        matrices.fill(0, i * 16, i * 16 + 16);
        matrices[i * 16 + 12] = 1e7;
        if (buffer) buffer.receive(mesh, buffer.matrix, colors ? buffer.color : undefined);
      }
      if (any) changed();
      return taken;
    },
  };
}
