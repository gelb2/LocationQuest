// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 물의 거울이 그리지 않는 것. 물결에 번진 그림에서 알아볼 수 없는 것만 뺀다. 건물, 다리, 나무, 하늘과 물가의 땅, 벽, 갈대, 돌은 그대로 비친다.
import { skywardLayer } from './detail-range/names.js';

// 풀은 물가에서 한 뼘 높이이고, 길 글자와 도로 부속은 하늘을 본다. 기초와 터널은 땅속이다.
const names = new Set(['Close grass', 'Street records', 'Road words', 'Building foundations', 'Tunnel earth', 'Tunnel steel', 'Tunnel panels']);
/** 거울에서 이보다 좁은 창틀과 살은 보내지 않는다(화소). 물결이 번지게 하므로 화면보다 굵게 고른다. 기기마다 같다. */
export const mirrorPixels = 5;

const inMotion = object => { for (let each = object; each; each = each.parent) if (each.userData.moving) return true; return false; };

/** `root` 안에서 거울이 그리지 않을 메시를 거울이 보지 않는 층으로 옮긴다. 화면과 그림자에는 그대로 나온다. `flat` 은 하늘만 향한 재질이다. */
export function leaveMirror(root, flat) {
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    if (flat.has(mesh.material)) { mesh.layers.set(skywardLayer); return; }
    // 다른 층에 있는 것(세부, 전투)은 이미 거울 밖이다.
    if (mesh.layers.mask === 1 && (names.has(mesh.name) || inMotion(mesh))) mesh.layers.set(skywardLayer);
  });
}
