// 정본: [전투를 켜는 주소와 파일](../../../design/BATTLE-CANON.md)
// 지도의 장면에 얹는 것은 이 세 층에만 그린다. 지도의 그림자 맵과 강 반사는 이 층을 보지 않는다.
// 그림자는 보통 메쉬와 인스턴스 메쉬를 나눠 얹는다. 한 재질로 번갈아 그리면 three 가 셰이더를 매번 다시 고른다.
export const unitLayer = 7, castLayer = 8, castManyLayer = 9;
// 멈춘 물체의 그림자는 서 있는 그림자의 사본에 한 번만 그린다. fresh 는 이번에 새로 얹을 것이다.
export const stillLayer = 10, stillManyLayer = 11, freshLayer = 12, freshManyLayer = 13;
// 지도에 선 것 가운데 그림자만 드리우는 짝(ads/board-sheaves.js). 해의 그림자 카메라만 이 층을 본다.
export const sunLayer = 14;
