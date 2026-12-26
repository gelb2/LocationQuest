// 정본: [지도 조작](../../../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
// 자유모드에서 확대하고 축소하는 규칙. 어디로 들어왔든 이 값만 쓴다. 전투의 시점은 game-mode/src/input 이 따로 정하고, 두 쪽은 서로 가져다 쓰지 않는다.
const limit = (low, high, value) => Math.min(high, Math.max(low, value));
const blend = (a, b, part) => a + (b - a) * part;
const smooth = (from, to, value) => { const part = limit(0, 1, (value - from) / (to - from)); return part * part * (3 - 2 * part); };
const degree = Math.PI / 180;

/** 세로 화각(도). 세로로 긴 화면은 넓게 본다. */
export const lensOf = aspect => aspect < 1 ? 57 : 47;
/** 보는 곳까지 다가서는 가장 가까운 거리(m). 골목 하나가 화면에 찬다. */
export const nearest = 6;
/** 위에서 보는 구도의 배율. 1 은 시점 복귀, `least` 는 동네 전체보다 한 걸음 더 물러난 끝, `most` 는 다른 동네나 장소로 옮길 때 지키는 가장 큰 배율이다. */
export const overhead = { least: .75, most: 7, place: { wide: 2.35, tall: 2.05 }, narrow: 1.12 };
/** 구역 하나만 연 지도의 원근 카메라는 여기까지 물러난다(m). 둘레의 땅이 없다. */
export const regionFarthest = 440;

/** 시점 복귀 화면에 담기는 높이의 절반(m). `span` 은 연 구역의 긴 변이다. */
export const halfHeight = (span, aspect) => span * (aspect < 1 ? .56 : .48);
/** 시점 복귀가 서는 거리(m). */
export const wholeDistance = (span, aspect) => halfHeight(span, aspect) / Math.tan(lensOf(aspect) * degree / 2);
/** 가장 멀리 물러나는 거리(m). */
export const farthest = (span, aspect) => wholeDistance(span, aspect) / overhead.least;

/** 바로 위에서 잰 기울기의 한계(라디안). */
export const steepest = Math.PI * .08, lowest = Math.PI * .485, overheadLowest = Math.PI * .42;
const leanFrom = 440, groundAbove = 10 * degree;
/** 그 거리에서 눕힐 수 있는 기울기. 440m까지는 지평선 가까이 눕고, 더 물러나면 세워서 가장 먼 거리에서는 화면 위 끝에도 땅이 남는다. */
export function lowestAt(distance, span, aspect) {
  const end = farthest(span, aspect), part = limit(0, 1, (distance - leanFrom) / Math.max(1, end - leanFrom));
  return blend(lowest, Math.min(lowest, Math.PI / 2 - lensOf(aspect) * degree / 2 - groundAbove), 1 - (1 - part) ** 2);
}

/** + 와 − 단추 한 번의 비율. 골목에서 동네 전체까지 열네 번이다. */
export const buttonStep = 1.5;
const wheelRate = .0012, pinchRate = .01, line = 33, page = 400, mostPixels = 240;
/** 휠이나 트랙패드가 한 번에 바꾸는 비율. 휠 한 칸(100px)은 13%, 트랙패드에서 벌리는 손가락(`ctrlKey`)은 지도 앱과 같은 빠르기다. */
export function wheelFactor({ deltaY, deltaMode, ctrlKey }) {
  const pixels = limit(-mostPixels, mostPixels, deltaY * (deltaMode === 1 ? line : deltaMode === 2 ? page : 1));
  return Math.exp(-pixels * (ctrlKey ? pinchRate : wheelRate));
}
/** 두 손가락이 벌어진 만큼 확대한다. */
export const pinchFactor = (before, after) => before > 0 && after > 0 ? after / before : 1;

/** 휠과 단추가 바꿀 거리를 이 시간(초)에 셋 중 둘씩 따라간다. 이어받은 화각과 한계는 `settle` ms에 자유모드의 값으로 옮긴다. */
export const pace = { follow: .055, settle: 400 };

/** 골목에서 열어 본 구도(`from` m)에서 이 거리(m)를 넘게 물러나면 위에서 보는 모습으로 옮긴다. */
export const climbAt = from => Math.max(from * 1.25, limit(90, leanFrom, from * 1.6));
/** 땅에서 연 구도의 기울기 한계(`opened`)는 물러나는 동안 자유모드의 값으로 돌아온다. */
export const leanBack = (opened, rule, from, distance) => opened <= rule ? rule : blend(opened, rule, smooth(from * 1.2, from * 3, distance));

/** 카메라 앞의 자르는 면(m). 높이 오를수록 멀리 두어 먼 땅의 겹친 면이 어른거리지 않게 한다. */
export const cutBefore = height => limit(.8, 12, height * .015);

/** 가운데 단추를 누르고 끄는 빠르기(OrbitControls 의 zoomSpeed). 100px 에 40%다. */
export const dragSpeed = 9.7;
