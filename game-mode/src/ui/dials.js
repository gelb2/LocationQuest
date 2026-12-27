// 정본: [지도 전투](../../../design/BATTLE-CANON.md#표적과-건카메라)
// 조종판의 글자와 눈금.
// 글자는 바뀐 때만 적는다. 프레임마다 적으면 브라우저가 배치를 매번 다시 계산한다.
const said = new Map();
export const say = (el, text) => { if (said.get(el) !== text) { said.set(el, text); el.textContent = text; } };
const colors = new Map();
export const tint = (el, color) => { if (colors.get(el) !== color) { colors.set(el, color); el.style.color = color; } };
export function dial(input, label, angle) {
  const value = String(Math.round(angle));
  if (input.value !== value) input.value = value;
  say(label, value + '°');
}
