// 정본: [3D 지도 프레임](../../../FIELD-CHECK-GUIDE.md#3d-지도-프레임)
import type { Spot } from '@/entities/quest/distance'
import { browserName } from '@/shared/browser-name'
import type { Finding } from './ui/checks'

type Measured = { p50: number; p95: number; size: string; ratio: number }

const pause = (seconds: number) => new Promise(resolve => setTimeout(resolve, seconds * 1000))
// Frame times follow the screen. At 60Hz a frame drawn in time comes 16.7ms after the last one and a missed one 33.3ms after.
const late = 1000 / 60 * 1.5
// The field test starts at the terminal, and Gwangju-daero around it is the busiest 3D scene.
const sample = '광주종합터미널'
const slow = '저전력 모드와 다른 앱을 끄고 다시 점검하세요. 계속 같으면 결과를 복사해 운영자에게 보내세요.'

/** Frame start times inside the map for `length` ms. With `nudge` a hair of wheel moves the camera each frame, so the map draws every frame as it does under a finger. */
function frames(view: Window, length: number, nudge: boolean) {
  const canvas = view.document.querySelector<HTMLCanvasElement>('#scene canvas')!
  return new Promise<Measured>(resolve => {
    const times: number[] = []
    const tick = (now: number) => {
      times.push(now)
      if (now - times[0] < length) {
        if (nudge) canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: times.length % 2 ? 10 : -10, bubbles: true, cancelable: true }))
        view.requestAnimationFrame(tick)
        return
      }
      const gaps = times.slice(1).map((time, index) => time - times[index]).sort((a, b) => a - b)
      const at = (share: number) => Math.round(gaps[Math.ceil(gaps.length * share) - 1] * 10) / 10
      resolve({ p50: at(0.5), p95: at(0.95), size: canvas.width + '×' + canvas.height, ratio: Math.round(canvas.width / canvas.clientWidth * 100) / 100 })
    }
    view.requestAnimationFrame(tick)
  })
}

function judged(name: string, { p50, p95, size, ratio }: Measured): Finding {
  const found = `p50 ${p50}ms · p95 ${p95}ms · ${size} 배율 ${ratio}`
  return p95 <= late ? { name, result: '정상', found } : { name, result: '문제', found, next: slow }
}

/** Opens the real map on a photo point, then times its frames while it comes down, at the ground view and from above. */
export async function checkMap(frame: HTMLIFrameElement, spots: (Spot & { name: string })[]): Promise<Finding[]> {
  const began = performance.now(), problem = (found: string, next: string): Finding[] => [{ name: '3D 지도', result: '문제', found, next }]
  if (!document.createElement('canvas').getContext('webgl2')) return problem('브라우저가 지원하지 않음', '지도 화면에서 2D를 고르세요.')
  const spot = spots.find(({ name }) => name === sample) ?? spots[0]
  frame.src = '/game-map/index.html?view=3d' + (spot ? `&spot=${spot.latitude},${spot.longitude}&name=${encodeURIComponent(spot.name)}` : '')
  while (!frame.contentDocument?.querySelector('#scene[data-mode="3d"]')) {
    if (performance.now() - began > 60_000 || frame.contentDocument?.querySelector('#overlay:not([hidden]) > button')) {
      return problem(((performance.now() - began) / 1000).toFixed(1) + '초 동안 열리지 않음', '인터넷 연결을 확인하고 다른 앱을 닫은 뒤 다시 점검하세요.')
    }
    await pause(0.05)
  }
  const view = frame.contentWindow!, skipped = (name: string, found: string): Finding => ({ name, result: '참고', found })
  const found: Finding[] = [{ name: '3D 지도', result: '정상', found: ((performance.now() - began) / 1000).toFixed(1) + '초에 열림' }]
  // With a photo point the map comes down to it for 3.4 seconds, unless the phone asks for less motion.
  if (!spot) found.push(skipped('3D 내려오는 장면', '촬영 지점이 없어 건너뜀'), skipped('3D 지면 시점', '촬영 지점이 없어 건너뜀'))
  else {
    if (view.matchMedia('(prefers-reduced-motion: reduce)').matches) found.push(skipped('3D 내려오는 장면', '움직임 줄이기가 켜져 있어 건너뜀'))
    else {
      found.push(judged('3D 내려오는 장면', await frames(view, 2800, false)))
      await pause(1)
    }
    found.push(judged('3D 지면 시점', await frames(view, 2500, true)))
  }
  view.document.getElementById('reset')?.click()
  await pause(0.5)
  found.push(judged('3D 위에서 본 시점', await frames(view, 2500, true)))
  return found
}

type HighEntropy = { userAgentData?: { getHighEntropyValues(hints: string[]): Promise<{ model?: string }> } }

/** What the browser tells about the phone: the model where Chrome on Android gives it, the GPU, the screen size and scale. */
export async function deviceLine() {
  const system = browserName(navigator.userAgent).name.split(' ')[0]
  const { model = '' } = await (navigator as Navigator & HighEntropy).userAgentData?.getHighEntropyValues(['model']).catch(() => ({ model: '' })) ?? {}
  const gl = document.createElement('canvas').getContext('webgl2'), info = gl?.getExtension('WEBGL_debug_renderer_info')
  const gpu = gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : '없음'
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return `기기 ${[system, model].filter(Boolean).join(' ')} · GPU ${gpu} · 화면 ${screen.width}×${screen.height} · 배율 ${devicePixelRatio}`
}
