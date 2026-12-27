// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 원본 조작판의 단추를 그 조작판 안에서만 찾는다. 지도 화면에도 이름이 같은 단추가 있다(구역 목록의 data-view).
const panel = document.getElementById('roe-grid').closest('.panel');
export const keysOf = name => panel.querySelectorAll(`[data-${name}]`);
