// 정본: [전투를 켜는 주소와 파일](../../../game-mode/README.md#광주-지도-전투)
// 지도가 전투 코드를 부르기 전에 채우는 자리. game-mode/src 의 모듈은 실행되는 순간 장면과 캔버스를 쓴다.
export const host = { canvas: null };

// 지도의 장면에 얹는 것은 이 두 층에만 그린다. 지도의 그림자 맵과 강 반사는 이 층을 보지 않는다.
export const unitLayer = 7, castLayer = 8;
