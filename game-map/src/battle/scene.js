// game-mode/src/scene.js 자리. 원본 모듈이 장면·카메라로 아는 것은 지도의 장면에 얹는 무리와 지도의 투영을 쓰는 전투 카메라다.
// 하늘·안개·해·반구광은 지도 것을 쓰므로 원본이 값을 적는 자리만 둔다.
import * as THREE from './three.js';
import { detailLayer, skywardLayer } from '../world-real/detail-range.js';
import { castLayer, host, unitLayer } from './host.js';

export const canvas = host.canvas;
export const scene = new THREE.Group();
scene.name = 'Battle';
scene.background = new THREE.Color();
scene.fog = { color: new THREE.Color() };

export const camera = new THREE.PerspectiveCamera(44, 1, .5, 9500);
for (const layer of [detailLayer, skywardLayer, unitLayer]) camera.layers.enable(layer);

export const hemi = new THREE.HemisphereLight();
export const sun = new THREE.DirectionalLight();
/** 캔버스 크기는 지도가 정한다. */
export const renderer = { setSize() {} };

/** 전투 물체를 전투 층에 올린다. 그림자를 드리우는 것은 그림자 층에도 올린다. */
export function layer(root) {
  root.traverse(object => {
    if (object.isLight) return;
    object.layers.set(unitLayer);
    if (object.isMesh && object.castShadow) object.layers.enable(castLayer);
  });
}
