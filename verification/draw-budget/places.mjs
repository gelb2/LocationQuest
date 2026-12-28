// 정본: [새 그래픽을 넣는 조건](../../design/RENDERING-STRATEGY-CANON.md#새-그래픽을-넣는-조건)
const near = { name: '60m', distance: 60, pitch: .36 }, above = { name: '탑뷰 185m', distance: 185, pitch: .95 };
const battle = '14:00';

/**
 * 세는 장면. 장면 하나를 브라우저 하나가 첫 화면에서 연다. `battle` 은 투입한 전투의 시각, `explore` 는 링크로 받은 둘러보기의 값이다. `at` 은 전차를 세우는 경도·위도, `views` 는 카메라 거리(m)와 내려다보는 각, `ruin` 은 세기 전에 부수는 건물 수다.
 * 빽빽한 도심, 언덕의 주택가, 업무 지구, 강가를 하나씩 고르고, 광주와 둘러보기의 첫 그림을 더한다. 둘러보기의 이름 `첫 화면` 은 운영판의 기록(production.json)과 견주려고 그대로 둔다.
 */
export const scenes = [
  { city: 'seoul', battle, stops: [
    { name: '을지로', at: [126.990997, 37.566344], views: [near, above] },
    { name: '을지로 40채 부순 뒤', ruin: 40, views: [above] },
  ] },
  { city: 'seoul', battle, stops: [
    { name: '한남동', at: [127.0035, 37.5345], views: [near, above] },
    { name: '강남역', at: [127.0276, 37.4979], views: [near, above] },
    { name: '여의도 한강', at: [126.934, 37.5285], views: [near, above] },
  ] },
  { city: 'gwangju', battle, stops: [{ name: '광주', views: [near, above] }] },
  { city: 'seoul', explore: 'city=seoul&view=3d&light=day', stops: [{ name: '첫 화면', views: [{ name: '' }] }] },
];
