// Quiet sounds of the place on the map: wind, the river, birds, crickets and the evening street.
// Everything is made from noise and oscillators here; no sound file is loaded.

/** How much of each sound the time of day has. */
const scenes = {
  dawn: { wind: 0.5, birds: 1, crickets: 0, street: 0.15 },
  day: { wind: 0.7, birds: 0.45, crickets: 0, street: 0.35 },
  dusk: { wind: 0.4, birds: 0.15, crickets: 0.4, street: 0.7 },
  night: { wind: 0.3, birds: 0, crickets: 1, street: 0.15 },
};
export const times = Object.keys(scenes);

const level = 0.2;

function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = state + 0x6d2b79f5 >>> 0;
    let value = Math.imul(state ^ state >>> 15, 1 | state);
    value ^= value + Math.imul(value ^ value >>> 7, 61 | value);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

// 지도에서 시간대가 바뀌어도 바람과 물의 재료는 공유한다. 재생 장치는 첫 입력 때만 연다.
let preparedNoise;
function fillNoise(noise, rand) {
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = rand() * 2 - 1;
  return noise;
}
export function prepareAmbience() {
  if (typeof AudioBuffer === 'undefined') return;
  return preparedNoise ??= fillNoise(new AudioBuffer({ numberOfChannels: 1, length: 254400, sampleRate: 48000 }), random(Date.now()));
}

/**
 * Starts the sounds of one place at one time of day. `schedule(until)` lays out the birds, crickets and cars up to that time
 * on the context's clock, and `stop()` fades everything out. `region` is the map region: the fortress has no street.
 * `water` is the water near the view (`river` for the Han, `stream` for smaller water); without it `gyeongan` keeps its stream. `sky` 'rain' adds rain.
 */
export function ambience(context, out, { time, region, water, sky, seed = Date.now(), fade = 2.5 }) {
  const mix = { ...scenes[time] ?? scenes.day }, rand = random(seed), start = context.currentTime, voices = [];
  if (region === 'namhansanseong') Object.assign(mix, { street: 0, wind: mix.wind + 0.3, birds: Math.min(1, mix.birds * 1.5 + 0.1) });
  const flowing = water || (region === 'gyeongan' ? 'stream' : '');
  const master = context.createGain();
  master.gain.setValueAtTime(0, start);
  master.gain.linearRampToValueAtTime(level, start + fade);
  master.connect(out);

  // Five seconds and a bit, so the loop of the wind does not line up with its slow swells.
  const noise = preparedNoise ?? fillNoise(context.createBuffer(1, Math.round(context.sampleRate * 5.3), context.sampleRate), rand);
  const node = (make, settings) => Object.assign(make.call(context), settings);
  function filter(type, frequency, q = 0.7) {
    const made = context.createBiquadFilter();
    made.type = type; made.frequency.value = frequency; made.Q.value = q;
    return made;
  }
  function gain(value) {
    const made = context.createGain();
    made.gain.value = value;
    return made;
  }
  function hiss() {
    const source = node(context.createBufferSource, { buffer: noise, loop: true });
    source.start(start, rand() * 5);
    voices.push(source);
    return source;
  }
  /** A slow wave that moves a setting up and down. */
  function sway(hz, depth, param) {
    const wave = node(context.createOscillator, {});
    wave.frequency.value = hz;
    wave.connect(gain(depth)).connect(param);
    wave.start(start + rand() * 3);
    voices.push(wave);
  }
  function placed(pan) {
    const panner = context.createStereoPanner();
    panner.pan.value = pan;
    panner.connect(master);
    return panner;
  }

  if (mix.wind) {
    const low = filter('lowpass', 420, 0.5), loud = gain(mix.wind * 0.5);
    hiss().connect(low).connect(loud).connect(master);
    sway(0.06, 200, low.frequency);
    sway(0.11, mix.wind * 0.25, loud.gain);
  }
  // The river babbles: its loudness and pitch move to a new random point every tenth of a second or so.
  const river = flowing === 'stream' && { band: filter('bandpass', 1000, 1.4), loud: gain(0.08), sparkle: filter('bandpass', 2400, 3) };
  if (river) {
    hiss().connect(river.band).connect(filter('lowpass', 2200)).connect(river.loud).connect(master);
    hiss().connect(river.sparkle).connect(gain(0.15)).connect(river.loud);
  }
  // 한강은 넓고 느리다. 낮은 물소리가 여덟 초쯤의 결로 차오르고, 반짝이는 소리는 거의 없다.
  if (flowing === 'river') {
    const loud = gain(0.22);
    hiss().connect(filter('bandpass', 420, 0.7)).connect(filter('lowpass', 900)).connect(loud).connect(master);
    hiss().connect(filter('bandpass', 2000, 2)).connect(gain(0.02)).connect(loud);
    sway(0.12, 0.08, loud.gain);
  }
  if (sky === 'rain') hiss().connect(filter('highpass', 900, 0.4)).connect(filter('lowpass', 5200, 0.4)).connect(gain(0.2)).connect(master);
  if (mix.street) {
    const loud = gain(mix.street * 0.9);
    hiss().connect(filter('lowpass', 160)).connect(filter('lowpass', 160)).connect(loud).connect(master);
    sway(0.05, mix.street * 0.3, loud.gain);
  }

  /** A bird sings a few chirps from one side. */
  function bird(at) {
    const pan = placed(rand() * 1.4 - 0.7), pitch = 2400 + rand() * 1800, chirps = 2 + Math.floor(rand() * 4);
    for (let i = 0, t = at; i < chirps; i++) {
      const length = 0.04 + rand() * 0.07, tone = context.createOscillator(), loud = context.createGain();
      tone.frequency.setValueAtTime(pitch * 0.9, t);
      tone.frequency.linearRampToValueAtTime(pitch * (1.15 + rand() * 0.2), t + length * 0.4);
      tone.frequency.linearRampToValueAtTime(pitch * (0.95 + rand() * 0.1), t + length);
      loud.gain.setValueAtTime(0, t);
      loud.gain.linearRampToValueAtTime(mix.birds * 0.09, t + 0.006);
      loud.gain.exponentialRampToValueAtTime(0.0001, t + length);
      tone.connect(loud).connect(pan);
      tone.start(t); tone.stop(t + length + 0.01);
      t += length + 0.05 + rand() * 0.1;
    }
    return (0.6 + rand() * 2.4) / mix.birds;
  }
  /** Two crickets, each with its own pitch, side and pace. */
  const crickets = [[4300, -0.4, 0.62], [4750, 0.35, 0.77]].map(([hz, side, pace]) => {
    const tone = node(context.createOscillator, {}), loud = gain(0);
    tone.frequency.value = hz;
    tone.connect(loud).connect(placed(side));
    tone.start(start);
    voices.push(tone);
    return at => {
      for (let pulse = 0; pulse < 3; pulse++) {
        const t = at + pulse * 0.028;
        loud.gain.setValueAtTime(0, t);
        loud.gain.linearRampToValueAtTime(mix.crickets * 0.02, t + 0.004);
        loud.gain.linearRampToValueAtTime(0, t + 0.016);
      }
      return pace + rand() * 0.08;
    };
  });
  /** A car passes in the distance, from one side to the other. */
  function car(at) {
    const length = 3 + rand() * 2, source = node(context.createBufferSource, { buffer: noise, loop: true }), band = filter('bandpass', 220, 1.2), loud = context.createGain();
    const side = rand() < 0.5 ? -1 : 1, pan = placed(-0.8 * side);
    pan.pan.linearRampToValueAtTime(0.8 * side, at + length);
    band.frequency.setValueAtTime(220, at);
    band.frequency.linearRampToValueAtTime(520, at + length / 2);
    band.frequency.linearRampToValueAtTime(220, at + length);
    loud.gain.setValueAtTime(0, at);
    loud.gain.linearRampToValueAtTime(mix.street * 0.35, at + length / 2);
    loud.gain.linearRampToValueAtTime(0, at + length);
    source.connect(band).connect(loud).connect(pan);
    source.start(at, rand() * 2); source.stop(at + length);
    return 7 + rand() * 11 / mix.street;
  }

  function babble(at) {
    river.loud.gain.setTargetAtTime(0.03 + rand() * 0.09, at, 0.04);
    river.band.frequency.setTargetAtTime(700 + rand() * 800, at, 0.06);
    river.sparkle.frequency.setTargetAtTime(1800 + rand() * 1400, at, 0.03);
    return 0.06 + rand() * 0.12;
  }

  const events = [river && babble, mix.birds && bird, ...mix.crickets ? crickets : [], mix.street && car].filter(Boolean).map(make => ({ make, next: start + rand() * 2 }));
  return {
    schedule(until) {
      for (const event of events) while (event.next < until) event.next += event.make(event.next);
    },
    stop(after = 0.6) {
      const now = context.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(0, now + after);
      for (const voice of voices) voice.stop(now + after + 0.05);
      events.length = 0;
    },
  };
}

/** The short tick of a map button, the same as the one in the rest of the game. */
export function tap(context, outlet) {
  const now = context.currentTime, tone = context.createOscillator(), loud = context.createGain(), soft = context.createBiquadFilter();
  const drift = 0.97 + Math.random() * 0.06;
  tone.type = 'triangle';
  tone.frequency.setValueAtTime(1400 * drift, now);
  tone.frequency.exponentialRampToValueAtTime(900 * drift, now + 0.0315);
  loud.gain.setValueAtTime(0, now);
  loud.gain.linearRampToValueAtTime(0.05, now + 0.004);
  loud.gain.exponentialRampToValueAtTime(0.00004, now + 0.035);
  soft.frequency.value = 5000;
  tone.connect(loud).connect(soft).connect(outlet);
  tone.start(now); tone.stop(now + 0.055);
}
