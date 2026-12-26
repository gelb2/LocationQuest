// Sounds and vibrations for the moments of a mission. Sound is on until the participant turns it off, plays only after a tap,
// and its code arrives with that first tap. Vibration follows the reduced-motion setting, not the sound switch.
import type { Cue } from './sound-synth'

export type { Cue }

/** Vibration in milliseconds, on and off in turn. */
const shakes: Record<Cue, number[]> = {
  tap: [10], accept: [30, 50, 30], arrive: [120, 80, 200], shutter: [25], receipt: [40, 60, 40], stamp: [60], success: [40, 40, 40],
  score: [30], grade: [50, 50, 50, 50, 150], course: [80, 50, 80, 50, 200], fail: [200], timeout: [150, 100, 250],
}

const setting = 'lq-sound', heardList = 'lq-heard'
// iPhone Safari opens audio on the end of a touch; other browsers on the press.
const opening = ['pointerdown', 'touchend', 'keydown', 'click']
let context: AudioContext | undefined
let synth: Promise<typeof import('./sound-synth')> | undefined
let ready: typeof import('./sound-synth') | undefined
let tapping: number | undefined

export function soundOn() {
  try {
    return localStorage.getItem(setting) !== 'off'
  } catch {
    return true
  }
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function setSound(on: boolean) {
  try {
    localStorage.setItem(setting, on ? 'on' : 'off')
  } catch {}
  if (on) wake()
  else void context?.suspend()
}

/** Browsers let a page make sound only from a tap, so a tap opens the audio and fetches the sounds. */
export function wake() {
  if (!soundOn()) return
  if (!context) {
    // Silent on an iPhone set to silent, and other apps' music keeps playing.
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
    if (session) session.type = 'ambient'
    context = new AudioContext({ latencyHint: 'interactive' })
  }
  // iOS leaves the audio 'interrupted' after a call or a change of earphones.
  if (context.state !== 'running' && context.state !== 'closed') void context.resume()
  if (synth) return
  synth = import('./sound-synth').then(module => ready = module)
  // A first touch without a connection loads nothing. The next touch asks again.
  synth.catch(() => { synth = undefined })
}

function vibrate(pattern: number[]) {
  if (calm() || navigator.userActivation?.hasBeenActive === false) return
  navigator.vibrate?.(pattern)
}

/** `late` sounds wait for the code to arrive; a tap that cannot play at once is left out. */
function sound(cue: Cue, at: number, late: boolean) {
  const live = soundOn() && context && context.state !== 'closed' && !document.hidden ? context : undefined
  const told = (played: boolean) => window.dispatchEvent(new CustomEvent('lq:cue', { detail: { cue, played } }))
  if (!live || !synth || (!late && !ready)) return told(false)
  void synth.then(module => {
    module.play(live, cue, live.currentTime + at)
    told(true)
  }, () => told(false))
}

/** The sound and vibration of one moment. A moment with its own sound replaces the tap sound of the same press. */
export function cue(name: Cue) {
  window.clearTimeout(tapping)
  vibrate(shakes[name])
  sound(name, 0, true)
}

/**
 * A moment that leaves the page: opening a new page cuts off the sound and the vibration, and the new page has no audio until the
 * next tap. `leave` runs once both have played.
 */
export function cueAndLeave(name: Cue, leave: () => void) {
  cue(name)
  const shaking = calm() ? 0 : shakes[name].reduce((sum, part) => sum + part, 0)
  const playing = ready && soundOn() && context && context.state !== 'closed' && !document.hidden ? ready.length(name) * 1000 : 0
  window.setTimeout(leave, Math.max(shaking, playing))
}

/** True the first time this phone meets `key`, so reopening the same result stays quiet. */
function firstTime(key: string) {
  try {
    const heard: string[] = JSON.parse(localStorage.getItem(heardList) ?? '[]')
    if (heard.includes(key)) return false
    localStorage.setItem(heardList, JSON.stringify([...heard, key].slice(-60)))
  } catch {}
  return true
}

export function cueOnce(key: string, name: Cue) {
  if (firstTime(key)) cue(name)
}

/**
 * The first look at a found place, in step with the screen: the stamp lands, the course lights up, then the points and a new grade.
 * With reduced motion the screen shows the result at once, so one sound plays and the phone does not vibrate.
 */
export function celebrate(key: string, { rose, complete }: { rose: boolean; complete: boolean }) {
  const steps: [Cue, number][] = calm() ? [[complete ? 'course' : 'success', 0]]
    : [['stamp', 0.14], [complete ? 'course' : 'success', 0.5], ['score', 0.98], ...rose ? [['grade', 1.15] as [Cue, number]] : []]
  if (!firstTime(key)) return
  window.clearTimeout(tapping)
  const pattern = [0]
  let until = 0
  for (const [name, at] of steps) {
    pattern.push(Math.max(0, at * 1000 - until), ...shakes[name])
    until = pattern.reduce((sum, part) => sum + part, 0)
    sound(name, at, true)
  }
  vibrate(pattern)
}

/** Opens the audio on the first tap and gives every button a short tick. Returns the cleanup. */
export function listen() {
  const open = () => wake()
  const press = (event: Event) => {
    const target = (event.target as Element | null)?.closest?.('button, .button, summary')
    if (!target || target.matches(':disabled') || location.pathname.startsWith('/admin')) return
    window.clearTimeout(tapping)
    tapping = window.setTimeout(() => {
      vibrate(shakes.tap)
      sound('tap', 0, false)
    })
  }
  const away = () => {
    if (document.hidden) void context?.suspend()
    else if (soundOn() && navigator.userActivation?.hasBeenActive !== false) void context?.resume()
  }
  for (const type of opening) window.addEventListener(type, open, true)
  window.addEventListener('click', press, true)
  document.addEventListener('visibilitychange', away)
  return () => {
    for (const type of opening) window.removeEventListener(type, open, true)
    window.removeEventListener('click', press, true)
    document.removeEventListener('visibilitychange', away)
  }
}
