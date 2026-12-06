// The sounds of the game, made from oscillators and noise. No sound file is loaded.
// This module has no imports so the sound check can render it on its own.

export type Cue = 'tap' | 'accept' | 'arrive' | 'shutter' | 'receipt' | 'stamp' | 'success' | 'score' | 'grade' | 'course' | 'fail' | 'timeout'

/** A tone: start, pitch, length in seconds, wave, loudness, and the pitch it slides to. */
type Tone = [at: number, hz: number, length: number, wave: OscillatorType, gain: number, to?: number]
/** A noise burst: start, length, centre of the band, its width, loudness. */
type Hiss = [at: number, length: number, band: number, q: number, gain: number]

const [C4, E4, G4, A4, C5, E5, G5, A5, B5, C6, D6, E6, G6] = [261.63, 329.63, 392, 440, 523.25, 659.25, 783.99, 880, 987.77, 1046.5, 1174.66, 1318.51, 1567.98]

/** Square and triangle together: the bright edge of a chip tune with a softer body. */
const chip = (at: number, hz: number, length: number, gain = 1): Tone[] => [[at, hz, length, 'square', 0.35 * gain], [at, hz, length, 'triangle', 0.65 * gain]]
const bell = (at: number, hz: number, length: number): Tone[] => [[at, hz, length, 'sine', 1], [at, hz * 2, length * 0.6, 'sine', 0.25]]

const sounds: Record<Cue, { level: number; tones?: Tone[]; hiss?: Hiss[] }> = {
  tap: { level: 0.06, tones: [[0, 1400, 0.035, 'triangle', 1, 900]] },
  accept: { level: 0.26, tones: [...chip(0, E5, 0.09), ...chip(0.085, A5, 0.17)] },
  arrive: { level: 0.24, tones: [...bell(0, G5, 0.24), ...bell(0.09, B5, 0.24), ...bell(0.18, D6, 0.5)] },
  shutter: { level: 0.3, hiss: [[0, 0.018, 3500, 0.7, 1], [0.05, 0.04, 1800, 1, 0.8]], tones: [[0.05, 140, 0.05, 'sine', 0.5, 80]] },
  receipt: { level: 0.28, tones: [[0, 520, 0.12, 'sine', 0.7, 1040], [0.13, C6, 0.32, 'triangle', 0.8], [0.13, G6, 0.3, 'sine', 0.25]] },
  // The low thump is for headphones; phone speakers play the knock and the slap of paper.
  stamp: { level: 0.25, tones: [[0, 190, 0.18, 'sine', 1, 52], [0, 520, 0.06, 'triangle', 0.6, 260]], hiss: [[0, 0.07, 900, 0.8, 0.8], [0, 0.015, 2500, 0.5, 0.5]] },
  success: { level: 0.3, tones: [...chip(0, C5, 0.09), ...chip(0.07, E5, 0.09), ...chip(0.14, G5, 0.09), ...chip(0.21, C6, 0.34)] },
  score: { level: 0.22, tones: [...chip(0, B5, 0.07), ...chip(0.07, E6, 0.26)] },
  grade: { level: 0.2, tones: [...chip(0, G5, 0.09), ...chip(0.09, C6, 0.09), ...chip(0.18, E6, 0.09), ...chip(0.27, G6, 0.5),
    [0.27, C5, 0.55, 'triangle', 0.5], [0.27, E5, 0.55, 'triangle', 0.4]] },
  course: { level: 0.18, tones: [...chip(0, C5, 0.08), ...chip(0.08, E5, 0.08), ...chip(0.16, G5, 0.08), ...chip(0.24, C6, 0.12),
    ...chip(0.4, G5, 0.08), ...chip(0.48, C6, 0.1), ...chip(0.6, E6, 0.75), [0.6, C4, 0.8, 'triangle', 0.5], [0.6, G4, 0.8, 'triangle', 0.4], [0.6, C5, 0.8, 'triangle', 0.35]] },
  fail: { level: 0.3, tones: [[0, E4, 0.2, 'triangle', 1, 311], [0.21, C4, 0.34, 'triangle', 1, 233]] },
  timeout: { level: 0.3, tones: [[0, 1600, 0.03, 'sine', 0.8], [0.16, 1200, 0.03, 'sine', 0.8], [0.34, A4, 0.4, 'triangle', 1, 220]] },
}

export const cues = Object.keys(sounds) as Cue[]

/** Seconds from the start of a sound to the end of its last tone or burst. */
export function length(cue: Cue) {
  const { tones = [], hiss = [] } = sounds[cue]
  return Math.max(...tones.map(([at, , span]) => at + span), ...hiss.map(([at, span]) => at + span)) + 0.02
}

const noises = new WeakMap<BaseAudioContext, AudioBuffer>()
function noise(context: BaseAudioContext) {
  let buffer = noises.get(context)
  if (!buffer) {
    buffer = context.createBuffer(1, context.sampleRate / 2, context.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    noises.set(context, buffer)
  }
  return buffer
}

/** A fast rise and a falling tail, so no tone starts or stops with a click. */
function envelope(context: BaseAudioContext, at: number, length: number, gain: number, out: AudioNode) {
  const node = context.createGain()
  node.gain.setValueAtTime(0, at)
  node.gain.linearRampToValueAtTime(gain, at + 0.004)
  node.gain.exponentialRampToValueAtTime(0.0008, at + length)
  node.connect(out)
  return node
}

/** Schedules one sound at `when` on the context's clock. */
export function play(context: BaseAudioContext, cue: Cue, when = context.currentTime) {
  const { level, tones = [], hiss = [] } = sounds[cue]
  const soft = context.createBiquadFilter()
  soft.frequency.value = 5000
  soft.connect(context.destination)
  const master = context.createGain()
  master.gain.value = level
  master.connect(soft)
  // A tap repeats often, so its pitch moves a little each time.
  const drift = cue === 'tap' ? 0.97 + Math.random() * 0.06 : 1
  for (const [at, hz, length, wave, gain, to] of tones) {
    const start = when + at, tone = context.createOscillator()
    tone.type = wave
    tone.frequency.setValueAtTime(hz * drift, start)
    if (to) tone.frequency.exponentialRampToValueAtTime(to * drift, start + length * 0.9)
    tone.connect(envelope(context, start, length, gain, master))
    tone.start(start)
    tone.stop(start + length + 0.02)
  }
  for (const [at, length, band, q, gain] of hiss) {
    const start = when + at, source = context.createBufferSource(), filter = context.createBiquadFilter()
    source.buffer = noise(context)
    filter.type = 'bandpass'
    filter.frequency.value = band
    filter.Q.value = q
    source.connect(filter).connect(envelope(context, start, length, gain, master))
    source.start(start, Math.random() * 0.3)
    source.stop(start + length + 0.02)
  }
}
