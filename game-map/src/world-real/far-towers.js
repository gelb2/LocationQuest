// 정본: [이어진 지도](../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
// 조각이 서지 않은 자리의 명소 타워(63빌딩, 파크원, IFC, 트레이드타워, 종로타워, 청량리 SKY-L65)를 메시 하나로 그린다.
// 윤곽은 tools/build-far-towers.mjs 가 조각에서 만든다. 타워마다 제 조각이 서면 색인에서 빠진다.
import * as THREE from 'three';
import towers from './far-towers.json' with { type: 'json' };

/** 도형 하나의 옆면과 끝 덮개를 `out` 에 더한다. 면마다 꼭짓점을 따로 두어 모서리가 선다. */
function addSolid({ color, levels, top, under, open }, [x, z], base, floor, out) {
  const ring = levels[0], n = ring.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; area += a[0] * b[2] - b[0] * a[2]; }
  const vertex = ([px, py, pz], [nx, ny, nz], storey) => {
    out.position.push(x + px, base + py, z + pz);
    out.normal.push(nx, ny, nz);
    out.color.push(...color);
    out.storey.push(storey);
    return out.position.length / 3 - 1;
  };
  const normalOf = (a, b, c, d) => {
    const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], length = Math.hypot(...cross) || 1;
    return cross.map(value => value / length);
  };
  // 열린 줄은 고리의 방향을 모른다. 재질이 양면이라 어느 쪽에서 보아도 보인다.
  for (let k = 1; k < levels.length; k++) for (let i = 0; i < (open ? n - 1 : n); i++) {
    const j = (i + 1) % n, low = levels[k - 1], high = levels[k];
    // 밖에서 보아 반시계 방향이 앞면이다.
    const corners = area > 0 ? [low[j], low[i], high[i], high[j]] : [low[i], low[j], high[j], high[i]];
    const normal = normalOf(...corners), [a, b, c, d] = corners.map(point => vertex(point, normal, 1 / floor));
    out.index.push(a, b, c, a, c, d);
  }
  const cap = (points, up) => {
    for (const face of THREE.ShapeUtils.triangulateShape(points.map(([px, , pz]) => new THREE.Vector2(px, pz)), [])) {
      let [a, b, c] = face.map(i => points[i]);
      const turn = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
      if (turn > 0 !== up) [b, c] = [c, b];
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], length = Math.hypot(...cross) || 1;
      const normal = cross.map(value => value / length);
      out.index.push(...[a, b, c].map(point => vertex(point, normal, 0)));
    }
  };
  if (top) cap(levels.at(-1), true);
  if (under) cap(ring, false);
}

/** `frame` 은 조각의 가운데를 장면의 자리로 옮긴다. */
export function farTowers(frame) {
  const out = { position: [], normal: [], color: [], storey: [], index: [] };
  const list = towers.map(({ name, tile, base, storey, skip, solids }, bit) => {
    const middle = frame.middle(tile), start = out.index.length, first = out.position.length / 3;
    for (const solid of solids) addSolid(solid, middle, base, storey, out);
    const box = new THREE.Box3();
    for (let i = first * 3; i < out.position.length; i += 3) box.expandByPoint(new THREE.Vector3().fromArray(out.position, i));
    return {
      name, tile, bit: 1 << bit, start, end: out.index.length, visible: false,
      sphere: box.getBoundingSphere(new THREE.Sphere()),
      /** 먼 상자를 빼는 점 [x, z, 반지름]. 첫 점이 타워의 자리다. */
      skip: skip.map(([x, z, radius]) => [middle[0] + x, middle[1] + z, radius]),
    };
  });

  const geometry = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['storey', 1]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(out[name], size));
  const all = Uint16Array.from(out.index), index = new THREE.BufferAttribute(new Uint16Array(all.length), 1);
  index.setUsage(THREE.DynamicDrawUsage);
  geometry.setIndex(index);
  geometry.boundingSphere = new THREE.Sphere();

  const glow = { value: 0 }, material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .5, metalness: .2 });
  material.customProgramCacheKey = () => 'far-towers';
  material.onBeforeCompile = shader => {
    shader.uniforms.towerGlow = glow;
    shader.vertexShader = 'attribute float storey; varying float towerFloor;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      towerFloor = position.y * storey;`);
    // 층마다의 띠. 한 층이 화소보다 가늘어지면 평균색으로 풀어 반짝임을 막는다. 덮개는 storey 가 0 이라 띠가 없다.
    shader.fragmentShader = 'uniform float towerGlow; varying float towerFloor;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= 1.0 - .24 * mix(step(.68, fract(towerFloor)), .32 * step(1e-4, abs(towerFloor)), smoothstep(.2, .6, fwidth(towerFloor)));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * towerGlow;`);
  };

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Far landmark towers';
  // 타워들은 도시에 흩어져 있어 합친 공은 훨씬 넓다. 켜진 타워의 공 하나라도 화면에 걸리면 그린다.
  mesh.intersectsFrustum = frustum => {
    for (let i = 0; i < list.length; i++) if (shown & list[i].bit && frustum.intersectsSphere(list[i].sphere)) return true;
    return false;
  };
  mesh.visible = false;

  let shown = 0;
  /** `mask` 의 비트가 선 타워만 색인의 앞으로 옮긴다. 남은 자리는 넓이가 없는 삼각형이다. 새 배열을 만들지 않는다. */
  function show(mask) {
    mesh.visible = mask !== 0;
    if (mask === shown) return;
    shown = mask;
    const live = index.array, sphere = geometry.boundingSphere;
    let at = 0, west = Infinity, east = -Infinity, low = Infinity, high = -Infinity, north = Infinity, south = -Infinity;
    for (let t = 0; t < list.length; t++) {
      const tower = list[t];
      if (!(mask & tower.bit)) continue;
      for (let i = tower.start; i < tower.end; i++) live[at++] = all[i];
      const { center, radius } = tower.sphere;
      west = Math.min(west, center.x - radius); east = Math.max(east, center.x + radius);
      low = Math.min(low, center.y - radius); high = Math.max(high, center.y + radius);
      north = Math.min(north, center.z - radius); south = Math.max(south, center.z + radius);
    }
    live.fill(0, at);
    index.needsUpdate = true;
    if (!mask) return;
    sphere.center.set((west + east) / 2, (low + high) / 2, (north + south) / 2);
    sphere.radius = Math.hypot(east - west, high - low, south - north) / 2;
  }
  return { mesh, list, glow, show };
}
