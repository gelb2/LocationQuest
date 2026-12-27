// 정본: [거리별로 그리는 것](../../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 같은 모형을 여럿 세운 묶음들: 처음 자리와 색, 앞 단계와 다음 단계로 바뀌는 거리, 전투가 빼 간 것.
import * as THREE from 'three';
import { fadeSeconds, hold } from '../../shared/draw-rules.js';
import { instanceDither } from '../lod.js';
import { detailReach as reach } from './names.js';

/** 이보다 멀리(m) 서는 단계는 위에서 본 지도의 어디에나 세운다. 성문과 정문 같은 명소의 마지막 단계다. */
export const lasting = 1000;

export function standingCrowds() {
  const crowds = [], edges = new Map();
  /** 한 자리에서 단계가 바뀌는 거리 하나. 같은 자리에 선 앞 단계와 다음 단계가 이것을 함께 읽어 서로 반대 화소를 그린다. `fade` 는 안쪽 단계가 그려진 몫이다. */
  function edgeAt(x, y, z, metres) {
    const key = x + ':' + y + ':' + z + ':' + metres;
    let edge = edges.get(key);
    if (!edge) edges.set(key, edge = { x, y, z, metres, near: undefined, fade: 0, time: undefined });
    return edge;
  }
  function join(mesh) {
    const matrices = mesh.instanceMatrix.array.slice(), total = mesh.count, [from, end] = mesh.userData.range ?? [0, reach], to = end > lasting ? end : Math.min(end, reach);
    const at = metres => Array.from({ length: total }, (_, i) => edgeAt(matrices[i * 16 + 12], matrices[i * 16 + 13], matrices[i * 16 + 14], metres));
    const coverage = new THREE.InstancedBufferAttribute(new Float32Array(total), 1);
    mesh.geometry.setAttribute('lodDither', coverage);
    instanceDither(mesh.material);
    mesh.boundingSphere = new THREE.Sphere();
    // 가림을 견줄 상자(`hull`)는 모형을 만든 뒤에 잰다.
    crowds.push({ mesh, matrices, colors: mesh.instanceColor?.array.slice(), total, from, to, coverage, inner: from > 0 ? at(from) : undefined, outer: at(to),
      picked: new Int32Array(total), dithers: new Float32Array(total), drawn: -1, cells: Array(total) });
  }
  return {
    list: crowds, join,
    /** 단계를 처음부터 다시 정한다. 다음에 고를 때 점묘 없이 바로 선다. */
    restart() { for (const edge of edges.values()) edge.near = undefined; },
    /** 눈에서 잰 거리로 모든 경계를 나아가게 한다. 바뀌는 중인 것이 있으면 참이다. `time` 을 주지 않는 지도는 점묘 없이 바로 바꾼다. */
    fade(eye, time) {
      let fading = false;
      for (const edge of edges.values()) {
        const away = Math.hypot(edge.x - eye.x, edge.y - eye.y, edge.z - eye.z), first = edge.near === undefined;
        const near = away < edge.metres * (first ? 1 : edge.near ? 1 + hold : 1 - hold);
        if (first || time === undefined) edge.fade = Number(near);
        else if (near === edge.near) {
          const step = Math.max(0, time - edge.time) / fadeSeconds;
          edge.fade = near ? Math.min(1, edge.fade + step) : Math.max(0, edge.fade - step);
        }
        edge.near = near;
        edge.time = time;
        fading ||= edge.fade !== Number(near);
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
