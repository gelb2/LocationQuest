const key = 'lq-game-mode-sound';
const defaults = { music: 0.8, sfx: 1, musicMute: false, sfxMute: false };
const clamp = value => Math.max(0, Math.min(1, value));
export const mix = { ...defaults };
export const mixChanges = new EventTarget();

let pending = false;
function read(raw) {
  pending = false;
  let saved;
  try { saved = JSON.parse(raw); } catch { /* 저장값이 깨지면 기본값을 쓴다. */ }
  for (const kind of ['music', 'sfx']) {
    const mute = kind + 'Mute';
    mix[kind] = Number.isFinite(saved?.[kind]) ? clamp(saved[kind]) : defaults[kind];
    mix[mute] = saved?.[mute] === true;
  }
}
try { read(localStorage.getItem(key)); } catch { /* 저장소를 열 수 없어도 값을 조절한다. */ }
globalThis.addEventListener?.('storage', event => {
  if (event.key !== key && event.key !== null) return;
  read(event.newValue);
  mixChanges.dispatchEvent(new Event('change'));
});

function set(keyName, value, commit = true) {
  const changed = mix[keyName] !== value;
  if (changed) {
    mix[keyName] = value;
    pending = true;
  }
  if (commit && pending) {
    pending = false;
    try { localStorage.setItem(key, JSON.stringify(mix)); } catch { /* 현재 화면에는 적용한다. */ }
  }
  if (changed) mixChanges.dispatchEvent(new Event('change'));
}
// 막대를 끄는 동안에는 소리만 바꾸고, 브라우저가 change를 보낼 때 한 번 저장한다.
export const setVolume = (kind, value, commit = true) => set(kind, clamp(value), commit);
export const setMute = (kind, on) => set(kind + 'Mute', Boolean(on));
export const soundLevel = kind => mix[kind + 'Mute'] ? 0 : mix[kind];

// 사이트의 스피커 단추와 게임 지도의 탐색 소리가 함께 쓰는 켬·끔이다. 전투와 음악은 따르지 않는다.
const explore = 'lq-sound';
export function exploreSound() {
  try { return localStorage.getItem(explore) !== 'off'; } catch { return true; }
}
export function setExploreSound(on) {
  try { localStorage.setItem(explore, on ? 'on' : 'off'); } catch { /* 저장하지 못하면 바꾸지 않는다. */ }
  mixChanges.dispatchEvent(new Event('explore'));
}
