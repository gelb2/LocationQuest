const key = 'lq-game-mode-sound';
const defaults = { music: 0.8, sfx: 1, musicMute: false, sfxMute: false };
const clamp = value => Math.max(0, Math.min(1, value));
export const mix = { ...defaults };
export const mixChanges = new EventTarget();

function read(raw) {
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

function set(keyName, value) {
  if (mix[keyName] === value) return;
  mix[keyName] = value;
  try { localStorage.setItem(key, JSON.stringify(mix)); } catch { /* 현재 화면에는 적용한다. */ }
  mixChanges.dispatchEvent(new Event('change'));
}
export const setVolume = (kind, value) => set(kind, clamp(value));
export const setMute = (kind, on) => set(kind + 'Mute', Boolean(on));
export const soundLevel = kind => mix[kind + 'Mute'] ? 0 : mix[kind];
