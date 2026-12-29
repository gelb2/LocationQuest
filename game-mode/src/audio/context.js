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
  watchDevice(device);
  return device;
}

// 출력 장치가 바뀌거나 다른 앱·기기가 소리를 가져간 뒤에는 장치가 running 이 아닌 채 남거나, running 인데 시계가 서 있을 수 있다.
// 다음 사용자 동작에서 resume, suspend 뒤 resume, 장치 새로 만들기 순서로 되살린다. 음악 장치는 재생 단추가 따로 깨운다.
const STALL = 500, GIVE_UP = 1000;
let clock = -1, since = 0, waiting = -1, kicked = false, suspect = false, listening = false;
/** 장치를 새로 만들면 `replaced` 를 보낸다. 듣는 쪽이 그 자리에서 앞 장치의 소리를 거두고 새 장치에 다시 잇는다. */
export const deviceChanges = new EventTarget();
const quietly = promise => promise?.catch?.(() => { /* 다음 사용자 동작에서 다시 한다. */ });

function watchDevice(made) {
  made.addEventListener?.('statechange', () => {
    if (made !== device) return;
    clock = -1;
    if (made.state === 'running') waiting = -1;
    else if (made.state === 'interrupted') suspect = true;
  });
  if (listening) return;
  listening = true;
  globalThis.document?.addEventListener?.('visibilitychange', () => { clock = waiting = -1; });
  // 권한을 묻지 않고 듣기만 한다. 알려 주지 않는 브라우저는 위의 상태와 시계로 판단한다.
  globalThis.navigator?.mediaDevices?.addEventListener?.('devicechange', () => { suspect = true; });
}

/** 시계가 마지막으로 나아간 때를 적는다. 이미 도는 화면 갱신과 효과음 요청에서 부른다. */
export function watchAudioClock() {
  if (!device) return;
  if (device.state !== 'running') { clock = -1; return; }
  waiting = -1;
  const time = device.currentTime;
  if (time === clock) return;
  if (clock !== -1) kicked = false;
  clock = time;
  since = performance.now();
}

// 멈췄다 다시 켜면 WebKit 이 출력 장치를 다시 연다.
function kick(context) {
  kicked = true;
  suspect = false;
  clock = waiting = -1;
  const wake = () => { if (!globalThis.document?.hidden) quietly(context.resume?.()); };
  const rested = context.suspend?.();
  if (rested?.then) rested.then(wake, wake);
  else wake();
}

function replace() {
  const old = device;
  device = undefined;
  try { gameAudioContext(); } catch { device = old; return; }
  clock = waiting = -1;
  kicked = suspect = false;
  deviceChanges.dispatchEvent(new Event('replaced'));
  quietly(old.close?.());
  quietly(device.resume?.());
}

/** 터치·클릭·키 안에서 부른다. 한 번도 흐른 적 없는 장치는 새로 만들지 않는다. */
export function reviveAudio(context = device) {
  if (!context || globalThis.document?.hidden) return;
  const own = context === device;
  if (context.state === 'closed') { if (own) replace(); return; }
  const now = performance.now();
  if (context.state !== 'running') {
    clock = -1;
    if (own && waiting >= 0 && now - waiting >= GIVE_UP && context.currentTime > 0) return replace();
    if (waiting < 0) waiting = now;
    quietly(context.resume?.());
    return;
  }
  if (!own) return;
  const stalled = context.currentTime === clock && now - since >= STALL;
  watchAudioClock();
  if (stalled && kicked && context.currentTime > 0) replace();
  else if (stalled || suspect) kick(context);
}
/** 파일 곡만 쓰는 장치. 효과음 장치에 섞지 않아 음악이 효과음의 크기와 파형을 바꾸지 않는다(2026-12-24 결정). 한 번 만들어 계속 쓴다. */
export function musicAudioContext() {
  if (music) return music;
  const Context = available();
  if (!Context) return null;
  music = new Context({ latencyHint: 'playback' });
  return music;
}

/** 문서를 떠날 때 오디오 장치를 닫아 다음 화면에 남기지 않는다. */
export function closeAudioContexts() {
  const oldDevice = device, oldMusic = music;
  device = music = undefined;
  clock = waiting = -1;
  kicked = suspect = false;
  quietly(oldDevice?.close?.());
  quietly(oldMusic?.close?.());
}
