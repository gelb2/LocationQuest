// game-mode/src/scene.js 자리. 원본 모듈이 장면·카메라로 아는 것은 지도의 장면에 얹는 무리와 지도의 투영을 쓰는 전투 카메라다.
// 하늘·안개·해·반구광은 지도 것을 쓰므로 원본이 값을 적는 자리만 둔다.
import * as THREE from './three.js';
import { detailLayer, skywardLayer } from '../world-real/detail-range.js';
import { makeBatches } from './batch.js';
import { makeSprites } from './sprites.js';
import { flatWhileDrawing, walkShown } from './shown.js';
import { castLayer, castManyLayer, unitLayer } from '../shared/unit-layers.js';

export { canvas } from './host.js';

/** 전투 물체를 전투 층에 올린다. 그림자를 드리우는 것은 그림자 층에도 올린다. */
export function layer(root) {
  root.traverse(object => {
    if (object.isLight) {
      if (object.isPointLight) object.layers.set(unitLayer);
      return;
    }
    if (object.userData.shadowOnly) return;
    object.layers.set(unitLayer);
    if (object.isMesh && object.castShadow) object.layers.enable(object.isInstancedMesh ? castManyLayer : castLayer);
  });
}

/** 합치거나 묶어 그릴 물체(파편·탄·연기)는 장면 나무에 넣지 않고 묶음에 넘긴다. `userData.unit` 이 있는 것은 그대로 넣는다. */
class Field extends THREE.Group {
  add(...objects) {
    for (const object of objects) {
      if (object.isSprite) sprites.add(object);
      else if (this.batching && !object.userData.unit && !object.isLight) batches.add(object);
      else { super.add(object); if (this.batching) layer(object); }
    }
    return this;
  }
  remove(...objects) {
    for (const object of objects) if (!sprites.remove(object) && !batches.remove(object)) super.remove(object);
    return this;
  }
  updateMatrixWorld(force) { if (!drawn.drawing) walkShown(this, force); }
  /** 묶음을 거치지 않고 장면 나무에 넣는다. */
  draw(object) { return super.add(object); }
}
export const sprites = makeSprites();
export const scene = new Field();
/** 그리는 동안의 납작한 목록. 지도가 그림을 그리기 앞뒤에 연다(world-real/map.js). */
export const drawn = flatWhileDrawing(scene);
export const batches = makeBatches(scene);
scene.draw(sprites.mesh);
scene.name = 'Battle';
scene.background = new THREE.Color();
// 이 무리는 Scene 이 아니라 그릴 때 읽히지 않는다. 원본의 조명 단추가 색을 적을 자리이며, 색은 전투의 선형 Color 를 쓴다.
scene.fog = Object.assign(new THREE.Fog(), { color: new THREE.Color() });
const adopted = new WeakSet();
/** 원본이 만든 무리(잔해 등)도 같은 묶음에 넘긴다. */
export function adopt(group) {
  if (adopted.has(group)) return;
  adopted.add(group);
  const add = group.add;
  group.add = (...objects) => { for (const object of objects) if (object.userData.unit) { add.call(group, object); layer(object); } else batches.add(object); return group; };
  group.remove = (...objects) => { for (const object of objects) if (!batches.remove(object)) THREE.Group.prototype.remove.call(group, object); return group; };
}

export const camera = new THREE.PerspectiveCamera(44, 1, .5, 9500);
for (const each of [detailLayer, skywardLayer, unitLayer]) camera.layers.enable(each);

export const hemi = new THREE.HemisphereLight();
export const sun = new THREE.DirectionalLight();
/** 캔버스 크기는 지도가 정한다. */
export const renderer = { setSize() {} };
