// 서울 건물 제작기 · 건물 한 동의 입력(spec)에서 메쉬 묶음까지. 재질은 라이브러리에서 하나를 공유하고 건물마다 새로 만들지 않는다.
import * as THREE from 'three';
import { buildParts } from './parts-mesh.js';
import { inspectBuilding } from './checks.js';

/**
 * spec → THREE.Group. 그리는 호출은 벽(공유 재질), 유리(공유), 소품(공유), 간판(아틀라스가 있을 때) 최대 4번.
 * options.propsMaterial: partsMaterial(...) 한 개를 모든 건물이 공유한다. 없으면 꼭짓점 색 표준 재질.
 */
export function assembleBuilding(spec, lib, { atlas, propsMaterial } = {}) {
  const made = buildParts(spec, lib, { atlas }), group = new THREE.Group();
  group.name = 'Factory building ' + spec.id;
  const mesh = (geometry, material, name, cast = true) => {
    if (!geometry) return;
    const m = new THREE.Mesh(geometry, material);
    m.name = name; m.castShadow = cast; m.receiveShadow = true;
    group.add(m);
  };
  mesh(made.facade, lib.material, 'walls');
  mesh(made.glass, lib.glass, 'glass', false);
  mesh(made.props, propsMaterial ?? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6 }), 'props');
  mesh(made.signs, atlas?.material ?? lib.glass, 'signs', false);
  group.position.set(spec.origin?.[0] ?? 0, spec.baseY ?? 0, spec.origin?.[1] ?? 0);
  group.userData.factory = { spec, parts: made, report: made.report };
  return group;
}

/**
 * 만들고 검사하고, 고칠 수 있는 문제(민무늬 벽)는 spec을 고쳐 다시 만든다. 최대 rounds번.
 * 반환: { built, spec, inspection, rounds } 고칠 수 없는 문제는 inspection.problems에 남는다.
 */
export function buildChecked(spec, lib, { atlas, rounds = 3 } = {}) {
  let built, inspection, round = 0;
  for (; round < rounds; round++) {
    built = buildParts(spec, lib, { atlas });
    inspection = inspectBuilding(built, spec);
    const plain = inspection.problems.filter(p => p.code === 'plain-wall');
    if (!plain.length) break;
    spec = { ...spec, forced: { ...spec.forced, ...Object.fromEntries(plain.map(p => [p.edge, true])) } };
  }
  return { built, spec, inspection, rounds: round + 1 };
}
