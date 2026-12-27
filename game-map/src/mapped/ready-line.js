// 정본: [화면 배치](../../../design/UI-CANON.md#화면-배치)
/** 누른 단추 아래에 준비가 얼마나 됐는지 보인다. 값이 그대로면 스타일을 건드리지 않는다. */
export const readyLine = control => value => {
  const ready = String(value);
  if (control.style.getPropertyValue('--ready') !== ready) control.style.setProperty('--ready', ready);
};
