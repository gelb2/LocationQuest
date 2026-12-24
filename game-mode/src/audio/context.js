// 정본: [소리와 진동](../../../design/UI-CANON.md#소리와-진동)
// 한 문서의 탐색과 전투가 같은 장치를 쓴다. 모드를 바꿀 때는 출력만 전환한다.
let device, music;
const available = () => {
  const Context = window.AudioContext ?? window.webkitAudioContext;
  if (Context && globalThis.navigator?.audioSession) navigator.audioSession.type = 'ambient';
  return Context;
};
export function gameAudioContext() {
  if (device) return device;
  const Context = available();
  if (!Context) return null;
  device = new Context({ latencyHint: 'interactive' });
  return device;
}
/** 파일 곡만 쓰는 장치. 효과음 장치에 섞지 않아 음악이 효과음의 크기와 파형을 바꾸지 않는다(2026-12-24 결정). 한 번 만들어 계속 쓴다. */
export function musicAudioContext() {
  if (music) return music;
  const Context = available();
  if (!Context) return null;
  music = new Context({ latencyHint: 'playback' });
  return music;
}
