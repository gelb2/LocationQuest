// 창의 치수 하나: windows.json의 칸 안 사각형(rect)을 셰이더(facade-skin.js)와 따로 만든 창틀 메쉬(facade-props.js의 frame)가 같이 읽는다.
// 창틀 메쉬는 가로 -0.844~0.844(문틀 바깥)와 안쪽 0.714, 세로 0~1 중 유리가 0~0.93(그 위가 인방)인 모양이라, 셰이더의 창 열림도 같은 비율로 둔다.
import windows from './windows.json' with { type: 'json' };

export const FRAME = { outer: .844, inner: .714, top: .93 };
export const kindById = id => windows.find(w => w.id === id) ?? windows[1];

/** 25 x 42 칸 안의 유리 열림: 창틀 메쉬가 있는 종류는 메쉬의 안쪽 가장자리에 맞춘다(틀 없는 띠창·커튼월은 rect에서 trim만큼). */
export function openingOf(kind) {
  const { rect, trim } = kind;
  if (trim[0] > 0) return { corner: [rect.x + rect.width * (1 - FRAME.inner / FRAME.outer) / 2, rect.y + rect.height * (1 - FRAME.top)], span: [rect.width * FRAME.inner / FRAME.outer, rect.height * FRAME.top] };
  return { corner: [rect.x + trim[0], rect.y + trim[1]], span: [rect.width - 2 * trim[0], rect.height - 2 * trim[1]] };
}
