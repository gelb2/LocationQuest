// 정본: [지도 전투](../../../design/BATTLE-CANON.md#전투-효과음과-불길)
// 겹친 길의 층 판정. 값만 받아 셈하며 걸음마다 불려도 할당하지 않는다.
/** 높이가 이만큼(m) 넘게 다르면 다른 층이다. */
export const floorGap = 2.4;
/** 거리가 있는 폭발은 수평 1m 마다 비탈 몫을 더 받는다. */
const grade = .2;
/** 두 높이가 다른 층인지. 한쪽 높이를 모르면 같은 층으로 본다. */
export const apartFloors = (a, b, away = 0) => Math.abs(a - b) > floorGap + away * grade;
/** (x, z) 에서 건물의 윗면과 아랫면. 비탈진 상판은 자리마다 다르다. */
export const roofAt = (b, x, z) => b.topAt ? b.topAt(x, z) : b.baseY + b.h;
export const soffitAt = (b, x, z) => b.topAt ? b.topAt(x, z) - b.depth : b.baseY;
export const withinHeight = (b, x, z, y, below, above) => y >= soffitAt(b, x, z) - below && y <= roofAt(b, x, z) + above;
