// 정본: [소리와 진동](../../../design/UI-CANON.md#소리와-진동)
// 한 문서의 탐색과 전투가 같은 장치를 쓴다. 모드를 바꿀 때는 출력만 전환한다.
let device;
export function gameAudioContext() {
  if (device) return device;
  const Context = window.AudioContext ?? window.webkitAudioContext;
  if (!Context) return null;
  if (globalThis.navigator?.audioSession) navigator.audioSession.type = 'ambient';
  device = new Context({ latencyHint: 'interactive' });
  return device;
}
