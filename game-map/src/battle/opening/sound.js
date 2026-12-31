// 정본: [오프닝](../../../../design/BATTLE-CANON.md#오프닝)
// 음악과 방송은 받은 파일을 그대로 튼다. 원본의 비율(음악 0.75, 방송 1)에 사용자가 정한 음악 크기만 곱하고, 크기를 서서히 바꾸지 않는다.
import { gameAudioContext, musicAudioContext, reviveAudio } from '../../../../game-mode/src/audio/context.js';
import { mix } from '../../../../game-mode/src/audio/mix.js';

const MUSIC = 0.75;
const quiet = error => { console.warn('오프닝 소리', error?.name ?? error); };

/** `files` 는 받아 둔 음원이다: 음악은 Blob, 방송은 이름마다 ArrayBuffer. 음악은 긴 곡이라 오디오 요소로, 짧은 방송은 풀어서 튼다. */
export function openingSound(files) {
  const element = new Audio(), level = { music: 0, voice: 0 }, src = URL.createObjectURL(files.music);
  element.preload = 'auto';
  element.src = src;
  // 방송마다 { source, at(튼 때), from(파일의 어디서부터) }. 화면을 숨기면 튼 데까지 적어 두고 거기서 잇는다.
  let gain, device, outlet, buffers = {}, decodedFor, decoding, playing, on = false, released = false;

  function connect() {
    if (gain) return;
    const context = musicAudioContext();
    if (!context) return;
    gain = context.createGain();
    context.createMediaElementSource(element).connect(gain).connect(context.destination);
  }
  /** 방송 음원은 시간 순서대로 하나씩 풀고 같은 AudioContext에서 재투입할 때 재사용한다. */
  function decodeVoices(context) {
    if (!context) return;
    if (decodedFor !== context) {
      decodedFor = context;
      buffers = {};
      decoding = undefined;
    }
    const names = Object.keys(files.voices);
    if (decoding || names.every(name => buffers[name])) return;
    decoding = (async () => {
      for (const name of names) {
        if (decodedFor !== context) return;
        if (buffers[name]) continue;
        try {
          const made = await context.decodeAudioData(files.voices[name].slice(0));
          if (decodedFor === context) buffers[name] = made;
        } catch (error) { quiet(error); }
      }
    })().finally(() => { if (decodedFor === context) decoding = undefined; });
  }
  function start(buffer, from) {
    const source = device.createBufferSource();
    source.buffer = buffer;
    source.connect(outlet);
    source.start(0, from);
    playing = { buffer, source, from, at: device.currentTime };
  }
  function hush() { try { playing?.source.stop(); } catch { /* 이미 끝난 방송이다. */ } }
  function end() {
    on = false;
    element.pause();
    hush();
    outlet?.disconnect();
    playing = outlet = undefined;
  }
  return {
    /** 누른 김에 요소와 장치를 깨운다. iOS는 누른 때 깨우지 않은 소리를 막는다. */
    wake() {
      if (released) return;
      connect();
      if (!on && element.readyState === 0) element.load();
      reviveAudio(gain?.context);
      reviveAudio(device = gameAudioContext() ?? undefined);
      decodeVoices(device);
    },
    /** 처음부터 튼다. 방송은 첫 방송이 나오기 5.6초 앞서 푼다. */
    begin() {
      if (released) return;
      on = true;
      level.music = mix.musicMute ? 0 : MUSIC * mix.music;
      level.voice = mix.sfxMute ? 0 : mix.music;
      connect();
      reviveAudio(gain?.context);
      device = gameAudioContext() ?? undefined;
      reviveAudio(device);
      if (gain) gain.gain.value = level.music;
      else element.volume = level.music;
      element.currentTime = 0;
      element.play().catch(quiet);
      if (!device) return;
      outlet = device.createGain();
      outlet.gain.value = level.voice;
      outlet.connect(device.destination);
      decodeVoices(device);
    },
    speak(name) { if (outlet && buffers[name]) start(buffers[name], 0); },
    beep(frequency = 1280, seconds = 0.055, volume = 0.11) {
      if (!outlet || !level.voice) return;
      const tone = device.createOscillator(), fall = device.createGain(), now = device.currentTime;
      tone.type = 'sine';
      tone.frequency.value = frequency;
      fall.gain.setValueAtTime(volume, now);
      fall.gain.exponentialRampToValueAtTime(0.001, now + seconds);
      tone.connect(fall).connect(outlet);
      tone.start();
      tone.stop(now + seconds);
    },
    /** 화면을 숨긴 동안 멈춘다. */
    hold() {
      if (!on) return;
      element.pause();
      if (!playing) return;
      const from = playing.from + device.currentTime - playing.at;
      hush();
      playing = from < playing.buffer.duration ? { buffer: playing.buffer, from } : undefined;
    },
    resume() {
      if (!on) return;
      reviveAudio(gain?.context);
      reviveAudio(device);
      element.play().catch(quiet);
      if (playing) start(playing.buffer, playing.from);
    },
    end,
    dispose() {
      if (released) return;
      released = true;
      end();
      // 같은 문서의 다음 출격까지는 보관한다. 이탈 뒤에 도착한 해독 결과는 받지 않는다.
      buffers = {};
      decodedFor = decoding = device = undefined;
      gain?.disconnect();
      gain = undefined;
      element.removeAttribute('src');
      try { element.load(); } catch { /* 이미 내려간 요소다. */ }
      URL.revokeObjectURL(src);
    },
  };
}
