// 정본: [건물에 가린 것은 보내지 않는다](../../../design/RENDERING-STRATEGY-CANON.md#건물에-가린-것은-보내지-않는다)
// 건물 뒤에 완전히 가려 화소가 하나도 나오지 않는 것을 고른다. 종류마다 따로 만들지 않고 모두 `coveredByBuildings` 하나를 부른다.

let turn = 0;

/** 한 장의 시작에 한 번 부른다. 카메라가 정해진 뒤, 그릴 것을 고르기 전이다. 부르는 곳은 world-real/tile-world.js 하나다. */
export function drawBuildingCover(camera, houses) {}

/** 축에 나란한 네모(세계 좌표, m)가 `camera` 의 그림에서 건물 뒤에 완전히 가렸으면 참이다. 조금이라도 보일 수 있으면 거짓이다. 여유는 이 안에서 두므로 물체의 네모를 그대로 준다.
 * 본 카메라에만 답한다. 물의 거울, 그림자, 건카메라의 카메라를 주면 늘 거짓이다. 움직이는 것은 `speed`(m/초)를 함께 준다. 새 객체를 만들지 않는다. */
export function coveredByBuildings(camera, minX, minY, minZ, maxX, maxY, maxZ, speed = 0) { return false; }

/** 가리개의 그림이 바뀔 때마다 오르는 수. 그대로면 앞 장의 답도 그대로다. */
export const buildingCoverTurn = () => turn;
