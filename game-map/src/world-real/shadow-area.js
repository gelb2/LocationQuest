import { Vector3 } from 'three';

const forward = new Vector3();
const steps = [130, 190, 280, 420, 640, 960];

/** Centre and half width of the ground that needs shadows. Half widths come in steps so zooming rarely redraws the map. */
export function shadowArea(camera, [west, north, east, south], floor = 6) {
  camera.getWorldDirection(forward);
  const drop = Math.max(.02, -forward.y), height = Math.max(4, camera.position.y - floor);
  const toGround = height / drop;
  let reach, along;
  if (camera.userData.seoulFlight) {
    // 첫 화면은 멀리서 비스듬히 내려다본다. 화면 가운데의 땅을 둘러싸야 위쪽 끝까지 그림자가 든다.
    along = toGround;
    reach = toGround * .7;
  } else if (camera.isPerspectiveCamera) {
    along = Math.min(toGround, 60 + height * 1.4, 260);
    reach = along * 1.05 + height * .5 + 45;
    if (camera.userData.mapAerial) {
      // 위에서 볼 때는 화면 가운데의 땅을 덮는다. 눈 밑을 덮으면 물러날수록 화면 위쪽에 그림자가 없다.
      along = Math.min(toGround, 60 + height * 1.4);
      reach = Math.max(reach, along * Math.tan(camera.fov * Math.PI / 360) * Math.hypot(camera.aspect, 1) * .92);
    }
  } else {
    along = toGround;
    reach = Math.hypot(camera.top, camera.right) / camera.zoom * .92;
  }
  const limit = Math.max(east - west, south - north) * .68;
  return {
    x: Math.min(east, Math.max(west, camera.position.x + forward.x * along)),
    z: Math.min(south, Math.max(north, camera.position.z + forward.z * along)),
    reach: Math.min(limit, steps.find(step => step >= reach) ?? limit),
  };
}

/** 그림자 지도의 한 텍셀이 이만큼(m) 넓으면 18cm 난간은 줄무늬로도 남지 않는다. 2,048² 지도에서 반폭 280m 부터다. */
const wide = 280, wideTexel = wide * 2 / 2048;
/** 다리 난간처럼 가는 인스턴스 묶음을 그 범위의 해 그림자에서 뺀다. 나눠 그리는 지도의 한 조각은 카메라와 그림이 함께 절반이라 텍셀로 잰다. 셰이더를 준비하는 좁은 카메라에서는 그대로 그린다. */
export function thinInShadow(mesh) {
  let kept = 0;
  mesh.onBeforeShadow = (renderer, object, camera, { left, right }) => {
    kept = mesh.count;
    if (right - left >= wide && right - left >= wideTexel * renderer.getRenderTarget().width) mesh.count = 0;
  };
  mesh.onAfterShadow = () => { mesh.count = kept; };
}

/** The depth a shadow camera spans for a half width, and the bias in that depth for a map `texels` wide. The map holds 16 bits:
 * one step of it stays under a tenth of the bias. */
export function shadowDepth(reach, texels, sunDistance) {
  const near = Math.max(10, sunDistance - reach - 160), far = sunDistance + reach + 160, texel = reach * 2 / texels;
  return { near, far, bias: -texel * 1.1 / (far - near), normalBias: .02 + texel * .7 };
}
