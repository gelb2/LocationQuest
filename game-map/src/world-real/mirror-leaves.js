// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 강과 호수의 거울이 그리지 않는 것. 물결에 번진 그림에서 알아볼 수 없는 것을 뺀다. 건물, 다리, 나무, 하늘은 그대로 비친다.
import { skywardLayer } from './detail-range/names.js';

const names = new Set(['Close grass', 'Street records', 'Road words', 'Building foundations', 'Brook walls', 'Tunnel earth', 'Tunnel steel', 'Tunnel panels', 'Shore reeds', 'Shore stones']);
/** 이 높이(m)보다 높은 땅이 수면 위로 솟은 조각은 비탈이 물에 비친다. 한남동과 응봉산이 그렇다. */
export const hillRise = 25;

const inMotion = object => { for (let each = object; each; each = each.parent) if (each.userData.moving) return true; return false; };

/** `root` 안에서 거울이 그리지 않을 메시를 거울이 보지 않는 층으로 옮긴다. 화면과 그림자에는 그대로 나온다.
 * `flat` 은 하늘만 향한 재질, `ground` 는 이 조각의 땅과 물가 재질, `waterY` 는 수면이다. */
export function leaveMirror(root, { flat, ground, waterY }) {
  root.traverse(mesh => {
    if (!mesh.isMesh && !mesh.isPoints) return;
    const { material, geometry } = mesh;
    if (flat.has(material)) { mesh.layers.set(skywardLayer); return; }
    // 다른 층에 있는 것(세부, 전투)은 이미 거울 밖이다.
    if (mesh.layers.mask !== 1) return;
    const low = material === ground.terrain && geometry.boundingBox?.max.y + mesh.position.y < waterY + hillRise;
    if (low || material === ground.wetBank || names.has(mesh.name) || mesh.userData.rails || mesh.isPoints || material.isMeshBasicMaterial && material.transparent || inMotion(mesh)) mesh.layers.set(skywardLayer);
  });
}
